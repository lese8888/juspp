#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const languages = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko'];

function parseArgs(argv) {
  const options = {
    outputDir: '',
    translationEngine: '',
    baselineNews: path.join(root, 'news.json'),
    baselineRss: path.join(root, 'rss.xml'),
    manifest: path.join(root, '.agent-baselines', 'manifest.json'),
    python: process.env.PYTHON_EXECUTABLE || (process.platform === 'win32' ? 'python' : 'python3'),
    scraplingInput: '',
    allowRealLlm: false,
    allowNoNewArticles: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--allow-real-llm') {
      options.allowRealLlm = true;
      continue;
    }
    if (arg === '--allow-no-new-articles') {
      options.allowNoNewArticles = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }
    const value = argv[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`参数 ${arg} 缺少值`);
    index += 1;
    const mapping = {
      '--output-dir': 'outputDir',
      '--translation-engine': 'translationEngine',
      '--baseline-news': 'baselineNews',
      '--baseline-rss': 'baselineRss',
      '--manifest': 'manifest',
      '--python': 'python',
      '--scrapling-input': 'scraplingInput'
    };
    const key = mapping[arg];
    if (!key) throw new Error(`未知参数：${arg}`);
    options[key] = value;
  }
  return options;
}

function usage() {
  return [
    '用法：node scripts/run-production-dry-run.mjs',
    '  --output-dir <仓库外目录>',
    '  --translation-engine <argos|llm>',
    '  [--baseline-news <文件>] [--baseline-rss <文件>]',
    '  [--manifest <文件>] [--scrapling-input <文件>]',
    '  [--python <解释器>]',
    '  --allow-real-llm  仅在明确批准真实模型调用时使用',
    '  --allow-no-new-articles  仅用于验证隔离包装，不视为有效生产 Dry Run'
  ].join('\n');
}

function isInside(parent, candidate) {
  const relative = path.relative(path.resolve(parent), path.resolve(candidate));
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

async function sha256File(filePath) {
  const data = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(data).digest('hex');
}

async function fileSnapshot(files) {
  const result = {};
  for (const [name, filePath] of Object.entries(files)) {
    result[name] = { path: filePath, sha256: await sha256File(filePath) };
  }
  return result;
}

function runCommand(command, args, { cwd = root, env = process.env, label = command } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error || result.status !== 0) {
    throw new Error(
      `${label}失败：${result.error?.message || `退出码 ${result.status}`}`
    );
  }
  return { stdout: result.stdout || '', stderr: result.stderr || '' };
}

export function validateCandidateDocument(document, rss, protectedCount) {
  if (![2, 3].includes(document?.schemaVersion)) {
    throw new Error(`候选 schemaVersion 不受支持：${document?.schemaVersion}`);
  }
  if (!Array.isArray(document.articles) || document.articles.length < protectedCount) {
    throw new Error(
      `候选文章数量不足：期望至少 ${protectedCount}，实际 ${document.articles?.length || 0}`
    );
  }
  if (JSON.stringify(document.supportedLanguages) !== JSON.stringify(languages)) {
    throw new Error('候选 supportedLanguages 与固定五语顺序不一致');
  }

  const urls = new Set();
  for (const [index, article] of document.articles.entries()) {
    for (const field of ['originalTitle', 'originalSummary', 'originalContent', 'sourceLanguage', 'url', 'publishedAt']) {
      if (!String(article?.[field] || '').trim()) {
        throw new Error(`第 ${index + 1} 篇缺少字段 ${field}`);
      }
    }
    if (!/^https?:\/\//.test(article.url)) {
      throw new Error(`第 ${index + 1} 篇 URL 无效：${article.url}`);
    }
    if (urls.has(article.url)) throw new Error(`候选存在重复 URL：${article.url}`);
    urls.add(article.url);
    if (!Number(article.timestamp) || !Number(article.heatScore)) {
      throw new Error(`第 ${index + 1} 篇时间戳或热度无效`);
    }
    if (JSON.stringify(Object.keys(article.translations || {})) !== JSON.stringify(languages)) {
      throw new Error(`第 ${index + 1} 篇五语字段顺序或数量不一致`);
    }
    for (const language of languages) {
      const localized = article.translations[language];
      for (const field of ['title', 'summary', 'content']) {
        if (!String(localized?.[field] || '').trim()) {
          throw new Error(`第 ${index + 1} 篇 ${language}.${field} 为空`);
        }
      }
    }
  }

  const rssItemCount = (String(rss).match(/<item>/g) || []).length;
  if (rssItemCount !== document.articles.length) {
    throw new Error(
      `RSS 条目数与候选文章数不一致：RSS ${rssItemCount}，候选 ${document.articles.length}`
    );
  }
  if (!/<language>zh-CN<\/language>/.test(rss)) {
    throw new Error('RSS 缺少 zh-CN 语言声明');
  }
  return {
    articleCount: document.articles.length,
    fullL10nCount: document.articles.filter(
      article => (article.contentPolicy || article.translationInfo?.contentPolicy || 'full_l10n') === 'full_l10n'
    ).length,
    digestCount: document.articles.filter(
      article => (article.contentPolicy || article.translationInfo?.contentPolicy) === 'digest'
    ).length
  };
}

function buildEffectiveEnvironment(options, workspace) {
  const env = {
    ...process.env,
    NEWS_FILE: path.join(workspace, 'news.json'),
    RSS_FILE: path.join(workspace, 'rss.xml'),
    TRANSLATION_ENGINE: options.translationEngine,
    SEND_EMAIL: 'false',
    PYTHON_EXECUTABLE: options.python
  };
  if (options.scraplingInput) {
    env.SCRAPLING_INPUT_FILE = path.resolve(options.scraplingInput);
  }
  if (options.translationEngine === 'llm') {
    const maxCost = Number(env.LLM_MAX_COST_CNY_PER_RUN || 20);
    const deadline = Number(env.LLM_HARD_DEADLINE_MINUTES || 60);
    if (!Number.isFinite(maxCost) || maxCost <= 0 || maxCost > 20) {
      throw new Error(`LLM 单次预算必须大于 0 且不超过 ¥20，当前为 ${env.LLM_MAX_COST_CNY_PER_RUN}`);
    }
    if (!Number.isFinite(deadline) || deadline <= 0 || deadline > 60) {
      throw new Error(`LLM 硬截止必须大于 0 且不超过 60 分钟，当前为 ${env.LLM_HARD_DEADLINE_MINUTES}`);
    }
    env.LLM_MAX_COST_CNY_PER_RUN = String(maxCost);
    env.LLM_HARD_DEADLINE_MINUTES = String(deadline);
  }
  return env;
}

async function defaultPipeline({ options, workspace, env }) {
  runCommand(process.execPath, ['collect.mjs'], {
    env,
    label: '隔离采集与五语翻译'
  });
  if (!await fs.stat(path.join(workspace, 'news.json')).catch(() => null)) {
    throw new Error('隔离采集未生成候选 news.json');
  }
}

function readProtectedCount(manifest) {
  const count = manifest?.policy?.protectedArticleCount;
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error('冻结清单缺少有效的 protectedArticleCount');
  }
  return count;
}

async function writeFailureReport(
  outputDir,
  options,
  error,
  productionFilesModified
) {
  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(
    path.join(outputDir, 'dry-run-report.json'),
    `${JSON.stringify({
      status: 'failed',
      mode: 'isolated-artifact-only',
      failedAt: new Date().toISOString(),
      translationEngineRequested: options.translationEngine,
      error: error.message,
      productionFilesModified
    }, null, 2)}\n`,
    'utf8'
  );
}

export async function executeDryRun(rawOptions, dependencies = {}) {
  const options = {
    ...rawOptions,
    outputDir: path.resolve(rawOptions.outputDir || ''),
    baselineNews: path.resolve(rawOptions.baselineNews || path.join(root, 'news.json')),
    baselineRss: path.resolve(rawOptions.baselineRss || path.join(root, 'rss.xml')),
    manifest: path.resolve(rawOptions.manifest || path.join(root, '.agent-baselines', 'manifest.json')),
    translationEngine: String(rawOptions.translationEngine || '').toLowerCase()
  };

  if (!rawOptions.outputDir) throw new Error('必须显式提供 --output-dir');
  if (isInside(root, options.outputDir)) {
    throw new Error('Dry Run 输出目录必须位于仓库之外，防止误写入受版本控制文件');
  }
  if (!['argos', 'llm'].includes(options.translationEngine)) {
    throw new Error('--translation-engine 必须是 argos 或 llm');
  }
  if (options.translationEngine === 'llm' && !rawOptions.allowRealLlm) {
    throw new Error('真实 LLM Dry Run 必须显式传入 --allow-real-llm');
  }

  const outputExists = await fs.stat(options.outputDir).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (outputExists) throw new Error(`输出目录已存在，拒绝覆盖：${options.outputDir}`);

  const protectedSnapshot = await fileSnapshot({
    news: options.baselineNews,
    rss: options.baselineRss,
    manifest: options.manifest
  });
  const manifest = JSON.parse(await fs.readFile(options.manifest, 'utf8'));
  const protectedCount = readProtectedCount(manifest);
  const baselineDocument = JSON.parse(await fs.readFile(options.baselineNews, 'utf8'));
  if (baselineDocument.articles?.length !== protectedCount) {
    throw new Error(
      `基线文章数与冻结清单不一致：基线 ${baselineDocument.articles?.length || 0}，清单 ${protectedCount}`
    );
  }

  const workspace = path.join(options.outputDir, '.work');
  await fs.mkdir(workspace, { recursive: true });
  await fs.copyFile(options.baselineNews, path.join(workspace, 'news.json'));
  await fs.copyFile(options.baselineRss, path.join(workspace, 'rss.xml'));

  try {
    const env = buildEffectiveEnvironment(options, workspace);
    const pipeline = dependencies.runPipeline || defaultPipeline;
    await pipeline({ options, workspace, env });

    const currentSnapshot = await fileSnapshot({
      news: options.baselineNews,
      rss: options.baselineRss,
      manifest: options.manifest
    });
    for (const [name, before] of Object.entries(protectedSnapshot)) {
      if (currentSnapshot[name].sha256 !== before.sha256) {
        throw new Error(`Dry Run 意外修改了生产受保护文件：${name}`);
      }
    }

    const candidateNewsPath = path.join(workspace, 'news.json');
    const candidateRssPath = path.join(workspace, 'rss.xml');
    const candidateDocument = JSON.parse(await fs.readFile(candidateNewsPath, 'utf8'));
    const candidateRss = await fs.readFile(candidateRssPath, 'utf8');
    const structural = validateCandidateDocument(
      candidateDocument,
      candidateRss,
      protectedCount
    );
    const appendedArticleCount =
      candidateDocument.articles.length - protectedCount;
    if (appendedArticleCount === 0 && !rawOptions.allowNoNewArticles) {
      throw new Error(
        '本次采集没有新增文章，未形成可验收的 LLM 生产候选'
      );
    }

    const checker = dependencies.runBaselineCheck || runCommand;
    await checker(options.python, [
      path.join(root, 'scripts', 'check-news-baseline.py'),
      'check',
      '--current',
      candidateNewsPath,
      '--manifest',
      options.manifest,
      '--allow-appended-articles'
    ], {
      env: process.env,
      label: '候选冻结基线校验'
    });

    const candidateDir = path.join(options.outputDir, 'candidate');
    await fs.mkdir(candidateDir, { recursive: true });
    await fs.copyFile(candidateNewsPath, path.join(candidateDir, 'news.json'));
    await fs.copyFile(candidateRssPath, path.join(candidateDir, 'rss.xml'));

    const reviewDir = path.join(options.outputDir, 'review');
    await fs.mkdir(reviewDir, { recursive: true });
    await fs.copyFile(candidateNewsPath, path.join(reviewDir, 'news.shadow.json'));
    await fs.writeFile(
      path.join(reviewDir, 'translation-report.json'),
      `${JSON.stringify(candidateDocument.translation || {
        engine: options.translationEngine,
        actualPolicyCounts: {
          full_l10n: structural.fullL10nCount,
          digest: structural.digestCount
        }
      }, null, 2)}\n`,
      'utf8'
    );
    const reviewRunner = dependencies.runReview || runCommand;
    await reviewRunner(process.execPath, [
      path.join(root, 'scripts', 'build-shadow-review.mjs'),
      reviewDir
    ], {
      env: process.env,
      label: 'Dry Run 审核页生成'
    });

    const candidateNewsSha256 = await sha256File(path.join(candidateDir, 'news.json'));
    const candidateRssSha256 = await sha256File(path.join(candidateDir, 'rss.xml'));
    const report = {
      status: 'passed',
      mode: 'isolated-artifact-only',
      generatedAt: new Date().toISOString(),
      translationEngineRequested: options.translationEngine,
      candidateTranslationEngine: candidateDocument.translationEngine || null,
      baseline: {
        newsSha256: protectedSnapshot.news.sha256,
        rssSha256: protectedSnapshot.rss.sha256,
        manifestSha256: protectedSnapshot.manifest.sha256,
        articleCount: protectedCount
      },
      candidate: {
        newsSha256: candidateNewsSha256,
        rssSha256: candidateRssSha256,
        articleCount: candidateDocument.articles.length,
        appendedArticleCount,
        fullL10nCount: structural.fullL10nCount,
        digestCount: structural.digestCount
      },
      translation: candidateDocument.translation || null,
      checks: {
        productionFilesUnchanged: true,
        frozenPrefixPreserved: true,
        fiveLanguagesComplete: true,
        rssConsistent: true,
        artifactReviewBuilt: true
      },
      productionFilesModified: false,
      committed: false,
      pagesTriggered: false,
      emailSent: false
    };
    await fs.writeFile(
      path.join(options.outputDir, 'dry-run-report.json'),
      `${JSON.stringify(report, null, 2)}\n`,
      'utf8'
    );
    await fs.rm(workspace, { recursive: true, force: true });
    return report;
  } catch (error) {
    await fs.rm(workspace, { recursive: true, force: true }).catch(() => {});
    let productionFilesModified = false;
    try {
      const afterFailure = await fileSnapshot({
        news: options.baselineNews,
        rss: options.baselineRss,
        manifest: options.manifest
      });
      productionFilesModified = Object.keys(protectedSnapshot).some(
        name =>
          afterFailure[name].sha256 !== protectedSnapshot[name].sha256
      );
    } catch {
      productionFilesModified = true;
    }
    await writeFailureReport(
      options.outputDir,
      options,
      error,
      productionFilesModified
    ).catch(() => {});
    throw error;
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }
  const report = await executeDryRun(options);
  console.log(
    `生产 Dry Run 完成：候选 ${report.candidate.articleCount} 篇，新增 ${report.candidate.appendedArticleCount} 篇，生产文件未修改。`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(`生产 Dry Run 失败：${error.message}`);
    process.exitCode = 1;
  });
}
