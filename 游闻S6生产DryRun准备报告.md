# 游闻 S6 生产 Dry Run 准备报告

> 执行日期：2026-12-24（香港时间）
> 状态：隔离链已实现并通过测试；真实模型 Dry Run 尚未执行
> 生产数据：未修改
> 发布状态：未提交、未推送、未发布 Pages、未发送邮件

## 一、已完成内容

新增生产 Dry Run 隔离入口：

- `scripts/run-production-dry-run.mjs`
- `.github/workflows/translation-dry-run.yml`
- `test/production-dry-run.test.mjs`

Dry Run 在仓库外的独立目录中工作：

```text
生产基线副本
  ↓
现有 collect.mjs
  ↓
现有 translate_news.py
  ↓
候选 news.json / rss.xml
  ↓
五语、RSS、冻结前缀和结构校验
  ↓
审核页与 dry-run-report.json
```

## 二、隔离边界

1. 输出目录必须位于仓库外，拒绝覆盖已存在目录。
2. 每次运行都强制 `SEND_EMAIL=false`。
3. 工作流只有 `workflow_dispatch`，没有定时触发。
4. 不包含 `git add`、`git commit`、`git push`、Pages 部署或邮件步骤。
5. 真实 LLM 必须显式传入 `--allow-real-llm`，并由 `youwen-dry-run` 环境人工审批。
6. 单次成本硬上限保持 ¥20，硬截止保持 60 分钟。
7. 没有新增文章时判定为失败，不能把空操作冒充为有效生产候选。
8. 任意阶段失败时不保留候选目录，只写入失败报告。
9. 执行前后比较生产 `news.json`、`rss.xml` 和冻结 manifest 的 SHA256，任一变化即失败。

## 三、通过条件

候选必须同时满足：

- 原冻结前缀未被修改、删除或重排；
- 五语标题、摘要和正文完整；
- RSS 条目数与候选文章数一致；
- schema v2/v3 合法；
- 至少存在一篇冻结清单之外的新增文章；
- 生产文件哈希前后不变；
- 审核页和结构化报告成功生成。

## 四、测试结果

```text
node --test test/production-dry-run.test.mjs
5/5 通过

npm run check
通过

npm run baseline:check
unchanged_exact，75/75

npm run workflow:audit
passed，未发现定时生产写入路径
```

当前仅使用测试夹具和隔离路径验证，没有调用真实模型，也没有产生真实生产候选。

## 五、真实运行所需前置条件

1. 用户完成 S4-B 五语内容签收。
2. 确认 API Key 已轮换并更新 GitHub Secret。
3. 至少采集到一篇冻结清单之外的新文章。
4. 用户批准执行真实 LLM Dry Run。
5. 工作流运行后只下载并审核 artifact，不自动进入提交或发布。

因此，S6-A 的工程准备已完成，但真实 Dry Run 验收尚未完成。
