# 游闻 S4-B 五语内容质量机器预审报告

> 预审对象：GitHub Actions `45549719200`
> 输入：冻结的 75 篇英文新闻副本
> 产物：`.shadow-output/llm-45549719200/`
> 结论：自动结构与工程闸门通过；内容事实、可读性和日韩自然度仍待人工签收。
> 生产状态：本次预审只读，未修改生产数据，未触发提交、发布或邮件。

## 一、预审结论

```text
engineering_gate: passed
structural_integrity: passed
production_files_modified: false
manual_content_review: pending
s4_b_signoff: pending
```

本次检查未发现标题、摘要、正文缺失，未发现硬失败、内容模式不一致或部分影子文章。244 条质量警告均属于非阻断项，但其中“短全文”和“原文边界不完整”需要在正式人工签收时重点查看，不能仅凭自动闸门通过就认定内容质量已经签收。

## 二、检查证据

| 文件 | SHA256 |
|---|---|
| `news.shadow.json` | `0D83373D5724680341B7C432D8E26999DDF13061EC7F35FBCA406D3D2EB6391A` |
| `translation-report.json` | `889438E29BF0ECF6914FB818564469683A385183C0F90E8FC606BCB8C8BA0360` |
| `shadow-review.html` | `A53373A2BDA7C1CBE97DABF8EA74F5598417E3D7D0D0DC62DE9A6EF3B46B021C` |

离线审核页约 1.98 MB，包含五种语言切换入口，可用于人工逐篇检查。

## 三、结构化检查

| 检查项 | 结果 | 判断 |
|---|---:|---|
| 候选文章数 | 75 | 通过 |
| 目标语言数 | 5 | 通过 |
| 五语条目数 | 375 | 通过 |
| 标题、摘要、正文检查数 | 1125 | 通过 |
| 空标题、空摘要或空正文 | 0 | 通过 |
| 唯一文章 ID | 75 | 通过 |
| 唯一文章 URL | 75 | 通过 |
| 内容模式 | `full_l10n` 75，`digest` 0 | 通过 |
| 内容模式不一致 | 0 | 通过 |
| 硬失败 | 0 | 通过 |
| 部分影子文章 | 0 | 通过 |
| 来源语言 | 英文 75/75 | 通过 |
| 英文原文词数范围 | 40–4438 | 通过 |
| 超过 5000 英文词的文章 | 0 | 通过 |

### 3.1 语言来源与完整性

| 语言 | 生成来源 | 条目数 | 硬闸门结果 |
|---|---|---:|---|
| `zh-CN` | LLM | 75 | 全部通过 |
| `zh-TW` | LLM 结果经 OpenCC 转换 | 75 | 跟随简体中文，单独闸门为空 |
| `en` | LLM | 75 | 全部通过 |
| `ja` | LLM | 75 | 全部通过 |
| `ko` | LLM | 75 | 全部通过 |

### 3.2 与冻结副本的关系

- 75 篇候选 URL 与 75 篇冻结文章的 URL 集合完全一致。
- 75 篇 `originalTitle` 和 `originalSummary` 均与冻结副本一致。
- 影子候选数组顺序与冻结清单不同；这是影子阶段按热度排序的结果。该产物不会直接进入生产，但后续生产合并必须恢复并保持冻结清单的原始顺序。
- 影子候选没有重复嵌入 `originalContent`，因此本报告用冻结副本中的 `originalContent` 计算长度比例。

### 3.3 英文目标语言检查

- 75 篇英文译文中有 66 篇与冻结原文正文完全一致。
- 其余 9 篇存在标点空格或段落换行差异；去除空白和标点后，9 篇的英文词序列均与原文完全一致。
- 机器对比未发现这 9 篇有英文实词替换、增词或删词。

## 四、244 条质量警告

| 警告 | 数量 | 涉及文章 | 语言分布 | 机器解释 |
|---|---:|---:|---|---|
| `content_without_terminal_punctuation` | 116 | 30 | 日 30、英 29、韩 29、简中 28 | 正文末尾没有明确句末标点 |
| `short_full_translation` | 112 | 54 | 简中 50、日 48、韩 14 | 译文长度低于该语言的警告阈值 |
| `extra_small_numbers` | 12 | 7 | 日 5、简中 4、韩 3 | 出现原文未出现的非关键小数字 |
| `source_content_incomplete` | 4 | 1 | 简中、英、日、韩各 1 | 原文本身以冒号等未完成边界结束 |
| **合计** | **244** | **60 篇存在至少一条警告** | — | 非阻断警告 |

75 篇中有 15 篇没有质量警告；单篇最多 9 条，属于文章 `8fa6b36fb29a72d1`。

### 4.1 结尾标点警告

116 条警告对应的源文全部没有明确句末标点；不存在“源文有句末标点，而候选译文丢失句末标点”的案例。

典型结尾包括：

- `...e Holy Night movie`
- `...limited-time only`
- `...purchase-terms/`
- `...keep a strong bond`

因此，这组警告主要暴露的是来源正文提取边界问题，而不是译文截断。来源文本可能包含链接、导航文字或未清理的段落尾部；正式生产前仍应确认来源清洗不会把这类内容带入发布正文。

### 4.2 短全文警告

闸门当前阈值：

- 简体中文：低于原文长度的 45% 警告，低于 25% 硬失败；
- 日文、韩文：低于原文长度的 55% 警告，低于 35% 硬失败。

| 语言 | 警告数 | 最短比例 | 中位比例 | 最长比例 |
|---|---:|---:|---:|---:|
| 简体中文 | 50 | 32.3% | 40.7% | 45.0% |
| 日文 | 48 | 41.7% | 50.7% | 54.9% |
| 韩文 | 14 | 50.6% | 52.5% | 53.5% |

没有文章触发“疑似摘要冒充全文”的硬失败。简体中文有 23 条低于 40%、6 条低于 35%，属于人工抽查的重点集合。

抽查警告比例最低的文章 `37e6a58414b9d714`《EU opens consultation on Digital Fairness Act》：

- 原文 7 个段落，简体中文也是 7 个段落；
- 主要事实、日期、机构、引语和结尾均保留；
- 简体中文长度为原文的 32.3%，体现中文相对英文更紧凑，而非明显摘要。

这一抽样只能说明该项警告不能直接等同于缺段，不能替代 54 篇文章的完整人工核对。

#### 简体中文低于 40% 的 23 篇人工优先清单

| 文章 ID | 比例 | 原文标题 |
|---|---:|---|
| `37e6a58414b9d714` | 32.3% | EU opens consultation on Digital Fairness Act |
| `ddf033e715f76365` | 32.8% | Escape the Baby Alarm review - “A honest take on parenthood” |
| `e5b7992abab795d8` | 33.4% | Fantasy RPG “Sovereign Tower” Brings Some Round Table Management To Switch Next Year |
| `ca9ad854fd977dc4` | 33.9% | Jensen Huang reinstated as Nvidia CEO and president following affair allegations |
| `e0082eb780df70a1` | 34.5% | Trump claims credit for Jensen Huang's return to Nvidia, posts meme depicting Huang holding up a bra victoriously |
| `5d2b502ded39c991` | 34.7% | Ember Outpost offers the Rimworld experience on mobile, now out for iOS and Android |
| `6ca667ea05df2af1` | 36.9% | GTA 6 players swore the weather system was broken and the latest patch has confirmed those suspicions |
| `cc4b6933517a0d2e` | 37.1% | This GTA 6 infinite money “glitch” got me $50,000 in 15 minutes |
| `a21dac023d58ce66` | 37.4% | Suits & Stallions is a classy little party game that lets you race horses, now on iOS and Android |
| `c3d9201f9334ba7c` | 37.9% | 2026 Steam Awards pit the GOTY winners of the past 10 years against each other in an all-out battle for supremacy |
| `13326e3b2c17ef08` | 38.3% | Heartopia kicks off its second collaboration, introducing you to the world of My Little Pony |
| `1b133aa5535b7c0e` | 38.6% | “Woke Up To A S**t Show” - Binding Of Isaac Dev Shocked To Find GenAI Music In “Repentance+” |
| `7d0d40ca7d7775a6` | 38.6% | There's a free silenced pistol in GTA 6 that you can grab in Chapter 1 |
| `3f9c7d93bc582738` | 38.7% | The Grand Theft Auto 6 hacker who was hospitalized in 2023 has been released on parole with a warning not to do it again |
| `37e4044ef4935283` | 38.9% | Cyberleek releases executable for GTA 6 Xbox build leaked last week |
| `c4d5b854f7648601` | 39.0% | Activision files patent for neural network to train NPCs from in-game voice chat |
| `b6c38d29d7252b7d` | 39.0% | Gunboat God offers blazingly fast, inky black bullet hell action for you on iOS and Android |
| `d46c3897ee42026e` | 39.1% | PS5's Ultimate Cosy Game Infinity Nikki Is Adding a Cute Little Car |
| `a7dd4aa873230bf5` | 39.1% | GTA 6 Is “Probably the Greatest Artistic Achievement in History”, Says Cyberpunk 2 Director |
| `ad25cdd0c7acee20` | 39.3% | Showa American Story seemingly delayed as Steam store page release date gets updated to 2027 |
| `584d77cd15014664` | 39.6% | Sea of Remnants: Set Sail for the Dawnbreaker Closed Beta on XBOX Series X |
| `8a3eec71ce05b375` | 39.6% | PSA: You Can Now Turn Off The Border Graphic In Switch Online's GameCube App |
| `97893ff4c0ab6831` | 39.9% | GTA 6 players found a “60 fps glitch”, but it’s too unstable to stop me from wishing it was on PC already |

### 4.3 原文不完整警告

4 条警告均来自同一篇文章：

- 文章 ID：`22fd472f8259e093`
- 标题：`INDIE Live Expo: December 1, 2026 to feature more than 100 games - Gematsu`
- 涉及语言：简体中文、英文、日文、韩文；
- 原因：来源正文在 `including:` 处结束，后文未抓取。

四种语言的候选译文都保留了这个冒号边界，没有自行补写缺失内容。该行为符合“不编造原文”的要求，但来源正文本身需要采集层人工确认或重新抓取完整正文。

### 4.4 非关键小数字警告

12 条警告分布在 7 篇文章：

| 文章 ID | 语言 |
|---|---|
| `5fd173898b4a48a8` | 简中、日文 |
| `ddf033e715f76365` | 简中 |
| `37e6a58414b9d714` | 日文 |
| `8fa6b36fb29a72d1` | 简中、日文、韩文 |
| `22fd472f8259e093` | 日文、韩文 |
| `a5e86fa7a20d8eb2` | 日文、韩文 |
| `e0082eb780df70a1` | 简中 |

闸门将这些数字归为没有货币、百分比或技术单位的小数字，因此没有作为关键数字错误阻断。正式签收前应抽看这些条目是否只是章节号、列表编号或正常量词。

## 五、运行成本与边界

| 指标 | 结果 |
|---|---:|
| 模型 | `deepseek-flash` |
| 请求数 | 283 |
| 输入 token | 311,383 |
| 输出 token | 1,207,714 |
| 估算费用 | ¥10.284478 |
| 预算上限 | ¥20 |
| 耗时 | 2,115.944 秒，约 35 分 16 秒 |
| 缓存命中 | 113 |
| 硬截止 | 60 分钟，未触发 |
| 预算熔断 | 未触发 |

供应商实际账单仍需在 S6 前后与估算金额核对。

## 六、预审结论与人工签收范围

### 6.1 已通过机器预审

- 五语字段完整；
- 内容模式与计划一致；
- 硬闸门 0 失败；
- 关键数字、语言、段落和截断自动检查未出现硬失败；
- 影子产物与生产文件隔离；
- 英文目标语言未发现实词改写；
- 未发现候选路径会直接覆盖冻结数据。

### 6.2 仍待人工签收

以下内容不能由脚本代替批准：

1. 事实一致性；
2. 标题是否准确概括正文；
3. 数字、日期、价格、单位在语义上下文中是否正确；
4. 游戏名、厂商名、平台名的自然表达；
5. 简体中文、英文、日文、韩文可读性与自然度；
6. 繁体中文术语和地区表达；
7. 短全文是否只是语言压缩，还是遗漏了段落或事实；
8. `extra_small_numbers` 是否为无意义新增数字；
9. 来源正文在冒号处截断时是否应退回采集层修复。

### 6.3 当前 Gate 判定

```text
S4-A：自动验收已通过
S4-B：机器预审已完成，人工签收待完成
S4-C：故障注入已完成
S4-D：75/75 自动验收已通过
结论：不得把本报告当作人工内容质量签收
```

本报告只完成 S4-B 的机器预审准备，不改变生产默认引擎，也不解除原 75 篇冻结状态。
