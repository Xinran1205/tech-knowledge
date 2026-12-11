# Learning State｜滚动学习状态

> 2026-12-11：用户确认正式学习仅发生于 12-07。此前关于每日具体知识范围、理解程度和复习主题的记录存在偏差，已撤下。以下事实以日期目录中的实际学习笔记和用户确认的范围为准。

## 当前阶段与预算

继续执行 [Phase 01：LLM 应用与执行系统基础](LEARNING-PLAN.md)，课程主线不变。12-11 至 12-13 为过渡，不要求补齐旧目标；12-14 至 12-27 试行每周 14 h、双周 28 h，AI/后端约 60/40 为弹性参考。12-20 周度检查，12-27 双周复盘。详见 [LEARNING.md](LEARNING.md)。

## 已确认学习事实

- 正式学习仅 2026-12-07（Day 01），此前用户报告有效学习约 90 min。
- 模块 01：传统编程与机器学习的区别、AI/ML/DL/LLM 的关系、模型结构与参数（线性回归示例）、Training 与普通 Inference 的区别。用户确认实际学过；独立理解未重新验证。Generalization 不在当日笔记中，不计入已学。
- 模块 02：Probability 与 Likelihood、MLE 定义及 argmax/max 区别、伯努利硬币似然、对数似然、一阶/二阶导数与 k/n 推导、小样本估计局限。用户确认实际学过；独立推导未重新验证。
- 模块 03：MLE → Log-Likelihood → NLL 的等价转换、8 正 2 反硬币例子的平均 NLL、NLL 对真实结果低概率的惩罚机制。概率分布与损失函数的映射、MSE 推导、Cross-Entropy、One-Hot、Entropy 与 KL Divergence 不计入已学。
- 模块 04：Loss 为什么不足以直接指导参数修改、Gradient Descent 基本原理（梯度、学习率、更新公式）、硬币模型的一次梯度计算与参数更新。Backpropagation 仅少量涉及，核心机制未学习；Optimizer 未学习。
- 模块 05A：Tokenizer 基础概念（Token、Vocabulary、Token ID、Token Sequence 及文本到 ID 序列的转换）、Word/Character/Subword 分词粒度与取舍、BPE 高频相邻符号合并机制，以及 Tokenizer 训练和使用的区别。用户确认上述三个层次均在 12-07 学习过；独立手算 BPE 能力未重新验证。Byte-level BPE、预切分和特殊 Token 等细节不在日笔记中，不计入已学。
- 模块 05B：Embedding 的基本概念、向量表示、Embedding Matrix/Lookup、Embedding 训练机制与上下文表示不在日笔记中，且用户明确确认未学。
- 模块 05C：条件概率语言模型、N-gram/RNN/Transformer、Probability Chain Rule、Next Token Prediction、自监督学习、Logits/Softmax、语言模型 Cross-Entropy/NLL、Label Shifting、并行训练及 Perplexity 均不在日笔记中，且用户明确确认未学。
- 模块 06：Pre-training、SFT、Preference Optimization/RL、DPO 及训练阶段关系不在 12-07 日笔记中，按用户规则视为当天未学习。
- 模块 07：Parametric Knowledge、Context Engineering、RAG、Tool Calling、Agent、Runtime、Workflow/Agent Loop 及状态管理不在 12-07 日笔记中，按用户规则视为当天未学习。
- 历史记录入口：[2026-12-07 日总览](learning/2026/W50/2026-12-07/README.md)。以上已学模块的独立解释、推导和迁移能力仍待复习验证。

## 历史范围校准规则

先检查对应日期目录中的实际笔记和日 README。笔记中有记录的内容构成当天已学范围；笔记和日 README 都没有记录的知识点，默认视为当天未学习。reference/、课程计划和 AI 扩展内容只能辅助解释已记录主题，不能反向扩大学习范围。只有实际笔记已有内容但存在歧义、冲突或错误时，才向用户澄清。

## 下一步

12-07 历史范围校准已完成：已检查当日 README 与全部五篇实际知识笔记。下一次正式学习时，先基于这五个已确认模块安排主动回忆与理解验证，再根据真实表现建立复习队列。未学习内容只按后续课程计划作为新知识，不列入历史复习。不要继续按 reference/ 章节逐项核对或追问。

## 复习队列

暂不设置具体到期日。待下一次正式复习时，根据五个已确认模块的主动回忆、独立解释与推导表现建立队列；不将未学内容列为复习。
