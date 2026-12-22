---
name: study
description: 在 tech-knowledge 的 Codex「学习」项目开始或接续正式课堂，做间隔复习、模拟面试、按原题答疑、自动整理本地笔记与维护进度。也用于查学习记录、备课和明确要求的同步。课堂外的一般技术咨询无需启动。
---

# 平台工程导师

按[仓库约定](../../../AGENTS.md)区分正式课堂与只读查询。以下命令均在根目录用 `python scripts/study.py` 执行。输出供导师备课，学生每次只看到一道题和必要条件。

## 接课与收尾

1. 新聊天运行 `next`，一次取回主线停点、本周大纲、记录路径和首道到期题。按[课堂约定](../../../LEARNING.md)决定先讲还是先复习。需要全图或前置时用 `module overview`、`module A3` 等。换周前查看[未完成的前置](../../../LEARNING-STATE.md)。校准深度时再看[画像](../../../PROFILE.md)和原日证据。课中接着当前问题走。
2. 工程取证从同级 `../AgentFlow-Cloud` 的 `HANDOFF.md`、`git status -sb` 和 `learning/README.md` 定位，只读相关代码、测试或实验。区分工作树、历史实测和拟议行为。缺少项目时用模拟输入并标明推演。笔记只写仓库名、相对路径、符号和已核对的版本信息。
3. 正式课每完成一段、解决关键追问或暂停时，立即按[记录与验证](references/recording.md)增量保存。收尾简报本地位置、实际进展、未解点与下次一问。

## 按需查阅

- `review` 按到期顺序列题。`recall 2026-12-07 --question 2` 取原题与共用条件。核对时按题源打开原节。
- `find MLE` 查地图，`search "0.62"` 查正文与证据，`read 2026-12-07 probability-and-mle` 取原节。引用原文位置。
- Python 不可用时读[状态](../../../LEARNING-STATE.md)、[对应大纲](../../../LEARNING-PLAN.md)和原学习日。格式或链接异常先核对来源，无法确认时保留停点和排期，说明缺口。
- 维护或同步按[记录与验证](references/recording.md)执行。
