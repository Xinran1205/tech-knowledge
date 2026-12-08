# Learning State｜滚动学习状态

> 学习证据截至 2026-12-07；2026-12-08 同步已确认的双周规划入口（不新增学习时长或掌握证据）。记录最小必要的可恢复状态，不代表已经完成课程。

## 当前阶段

AI 应用开发基础优先，与后端/系统工程逐步关联；当前执行 [Phase 01：LLM 应用与执行系统基础](LEARNING-PLAN.md)（2026-12-07 至 12-20，40 h 目标），后续 Phase 02 为 RAG/信息检索与数据系统候选计划，双周复盘校准。课程范围、依赖、预算统一见 [LEARNING-PLAN.md](LEARNING-PLAN.md)；依据 [AI 知识地图](ai/README.md)、[Software 知识地图](software/README.md) 和 [学习执行约定](LEARNING.md) 动态推进。

Week 01（2026-12-07 至 12-13）：LLM 基础、工具调用、Agent Loop、Context/State；关联无状态与有状态系统、并发/异步和可靠性。20 小时有效学习目标，AI/后端约 60/40 为弹性参考。本周累计约 90 分钟（用户报告），剩余目标约 1110 分钟。

## 最近学习与理解证据

- 2026-12-07（Day 01）：用户确认有效学习约 90 分钟，达到当天目标；已回顾此前聊天的 LLM、Tool Calling 与 Agent Loop 概念。
- 已验证 Training 与 Inference 的基本区分（用户能判断普通模型调用属于推理）；参数是否改变及其边界仍可进一步校准。用户自述具有一定 ML 基础，不需默认从零重复线性回归。
- 已讨论模型参数、泛化、自监督、Next Token Prediction、N-gram/RNN/Transformer 初步区别、参数化知识与上下文信息；尚无完整理解验证。
- 用户补充了数学对话的完整学习总结（Markdown，非原始问答），确认该材料覆盖 MLE 与伯努利例题、概率/似然、NLL/CE、MSE/MAE 的概率假设、导数/梯度/反向传播、硬币训练与 next-token 损失推导、Softmax/标签移位/PPL、训练阶段、表示学习/记忆与泛化、黑盒、Grokking、押韵规划、Scaling Laws 与涌现指标。已依据材料修订 [语言模型基础笔记](ai/language-model-fundamentals.md)，独立沉淀 [模型能力与机制可解释性](ai/model-capabilities-and-interpretability.md)。材料覆盖范围已明确，但非独立作答或实验记录，仍待验证理解；不新增学习时长。
- 2026-11-30 用户能初步描述 Codex 类 Agent 选择 Linux 工具、外部执行、反馈及多轮调用；完整协议、职责边界、循环和失败模式尚待验证。
- 遗留：Token/Tokenizer/Embedding、Logits/Softmax/Decoding；Tool Calling 与 Agent Loop 深入；Context、Statelessness、State 与理解验证。Message Structure/Context Window 为延伸。未完成不等于失败，不将 Day 01 任务算作全部完成。

## 下一次学习

以下保留 12-07 收尾时形成的候选任务，不表示 12-08 尚未进行或已经完成；正式开始时依据最新用户反馈及双周大纲调整，必要的 Message Structure/Context Window 基础先于深入 Tool Calling，避免跳过依赖。

2026-12-08（星期二，Day 02）：90 分钟目标，110 分钟预备任务。优先承接 Day 01 未完成的核心内容，不再另开完整数学课程。

| 优先级 | 任务 | 预计分钟 |
| --- | --- | ---: |
| P0 | 主动回忆：训练/推理、参数/上下文、损失、梯度、MLE | 15 |
| P0 | 串联 MLE → NLL → Token 交叉熵，纠偏后收束数学探索 | 10 |
| P0 | Token、Tokenizer、Embedding、Logits、Softmax、Decoding 的核心输入输出链 | 15 |
| P0 | Tool Calling 与 Agent Loop：定义、请求、执行、反馈、终止及职责边界 | 20 |
| P0 | Context、Statelessness 与 State：多轮调用和会话状态 | 20 |
| P1 | 结合日志分析场景检验理解 | 5 |
| P0 | 收尾、有效时长及复习状态 | 5 |
| P2 | 可顺延：解码策略细节（10 min）、Message Structure/Context Window（10 min） | 20 |

以上是滚动候选任务，不是必须全部完成的截止线。若关键知识需要更久，优先保证理解，继续顺延，不熬夜补进度。实际教学以当日反馈为准。

## 复习队列

- 12-08：D+1 首次主动回忆与理解校准（Training/Inference、模型参数与上下文、自监督/next-token 训练、Loss/GD/MLE）。重点通过硬币例题主动恢复 MLE → NLL → 梯度 → 更新与 next-token CE 的联系。智能形成、机制可解释性与缩放定律作为已接触的研究性延伸，之后按实际理解安排复习，不挤占明日核心遗留任务。
- 暂定 D+3 12-10、D+7 12-14、D+14 12-21、D+30 2027-01-06；依据 12-08 实际表现确认具体主题及日期，未掌握的作为补学任务而非已掌握复习项。
- Tool Calling/Agent Loop 等尚未完成的深度教学在学习后再按实际理解建立复习节点。
