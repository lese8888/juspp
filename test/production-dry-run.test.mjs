import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  executeDryRun,
  validateCandidateDocument
} from '../scripts/run-production-dry-run.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const baselineNews = path.join(root, 'news.json');
const baselineRss = path.join(root, 'rss.xml');
const manifest = path.join(root, '.agent-baselines', 'manifest.json');

async function sha256(filePath) {
  return crypto.createHash('sha256').update(await fs.readFile(filePath)).digest('hex');
}

test('Dry Run 结构校验会拒绝缺失五语正文的候选', async () => {
  const document = JSON.parse(await fs.readFile(baselineNews, 'utf8'));
  const rss = await fs.readFile(baselineRss, 'utf8');
  const protectedCount = JSON.parse(await fs.readFile(manifest, 'utf8'))
    .policy.protectedArticleCount;

  assert.doesNotThrow(() => validateCandidateDocument(document, rss, protectedCount));
  document.articles[0].translations.ko.content = '';
  assert.throws(
    () => validateCandidateDocument(document, rss, protectedCount),
    /ko\.content 为空/
  );
});

test('Dry Run 只写仓库外产物且不改动生产文件', async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'youwen-dry-run-test-'));
  const outputDir = path.join(tempRoot, 'isolated-output');
  const before = {
    news: await sha256(baselineNews),
    rss: await sha256(baselineRss),
    manifest: await sha256(manifest)
  };

  try {
    const report = await executeDryRun({
      outputDir,
      translationEngine: 'argos',
      baselineNews,
      baselineRss,
      manifest,
      python: process.env.PYTHON_EXECUTABLE || 'python',
      allowNoNewArticles: true
    }, {
      runPipeline: async () => {}
    });

    assert.equal(report.status, 'passed');
    assert.equal(report.productionFilesModified, false);
    assert.equal(report.candidate.appendedArticleCount, 0);
    assert.equal(await fs.stat(path.join(outputDir, 'candidate', 'news.json')).then(() => true), true);
    assert.equal(await fs.stat(path.join(outputDir, 'candidate', 'rss.xml')).then(() => true), true);
    assert.equal(await fs.stat(path.join(outputDir, 'review', 'shadow-review.html')).then(() => true), true);

    assert.equal(await sha256(baselineNews), before.news);
    assert.equal(await sha256(baselineRss), before.rss);
    assert.equal(await sha256(manifest), before.manifest);
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test('Dry Run 失败时不生成候选目录并写入失败报告', async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'youwen-dry-run-fail-'));
  const outputDir = path.join(tempRoot, 'isolated-output');

  try {
    await assert.rejects(
      executeDryRun({
        outputDir,
        translationEngine: 'argos',
        baselineNews,
        baselineRss,
        manifest,
        python: process.env.PYTHON_EXECUTABLE || 'python'
      }, {
        runPipeline: async () => {
          throw new Error('模拟隔离流程失败');
        }
      }),
      /模拟隔离流程失败/
    );
    const report = JSON.parse(
      await fs.readFile(path.join(outputDir, 'dry-run-report.json'), 'utf8')
    );
    assert.equal(report.status, 'failed');
    assert.equal(report.productionFilesModified, false);
    await assert.rejects(
      fs.stat(path.join(outputDir, 'candidate')),
      error => error.code === 'ENOENT'
    );
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test('Dry Run 没有新增文章时不能冒充有效生产候选', async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'youwen-dry-run-empty-'));
  const outputDir = path.join(tempRoot, 'isolated-output');

  try {
    await assert.rejects(
      executeDryRun({
        outputDir,
        translationEngine: 'argos',
        baselineNews,
        baselineRss,
        manifest,
        python: process.env.PYTHON_EXECUTABLE || 'python'
      }, {
        runPipeline: async () => {}
      }),
      /没有新增文章/
    );
    const report = JSON.parse(
      await fs.readFile(path.join(outputDir, 'dry-run-report.json'), 'utf8')
    );
    assert.equal(report.status, 'failed');
    assert.match(report.error, /没有新增文章/);
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test('Dry Run 拒绝把输出目录设在仓库内部', async () => {
  await assert.rejects(
    executeDryRun({
      outputDir: path.join(root, '.dry-run-output-test'),
      translationEngine: 'argos',
      baselineNews,
      baselineRss,
      manifest
    }, {
      runPipeline: async () => {}
    }),
    /必须位于仓库之外/
  );
});
