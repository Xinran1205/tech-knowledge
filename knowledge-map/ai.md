# AI｜模型理解、应用工程与研究探索

**核心问题：AI 模型如何工作？如何把模型能力变成可理解、可评估、可靠运行的实际系统？**

## 知识方向（不代表已学）

### 主线：AI 应用与 Agent 工程

- **LLM 应用基础**：Token、上下文、模型调用、结构化输出、工具调用及模型的行为边界。
- **检索增强与知识系统**：Embedding、检索、RAG、Reranking、数据质量和效果评估。
- **Agent 与执行系统**：工作流、工具权限、状态/上下文管理、规划执行、异常恢复与多步骤任务。
- **生产工程化**：Eval、Tracing、可观测性、延迟、成本、安全、可靠性和业务集成。

与 [Software & Systems](software.md) 中的后端、数据、并发、分布式和架构设计共同组成**同一条职业学习主线**。

### 辅线：模型基础与研究

- 需要时恢复机器学习、深度学习、数学与 Transformer 基础。
- 根据兴趣探索多模态、VLM、World Models 等模型与研究思想；可以阅读论文、理解数学、讨论实验，而不强制落到业务框架。

## 实际学习索引

### 模型基础

- 2026-12-07：[模型、训练与推理](../learning/2026/W50/2026-12-07/model-training-and-inference.md) — 传统编程与 ML 的区别，AI/ML/DL/LLM 的关系，模型结构与参数（线性回归示例），训练与常规推理的区别。具体理解证据见 [当日记录](../learning/2026/W50/2026-12-07/README.md)。

- 2026-12-07：[概率、似然与极大似然估计](../learning/2026/W50/2026-12-07/probability-and-mle.md) — Probability/Likelihood、MLE 与 argmax、伯努利似然、对数似然、一阶/二阶导数与 k/n 推导、小样本局限。

- 2026-12-07：[Negative Log-Likelihood](../learning/2026/W50/2026-12-07/negative-log-likelihood.md) — MLE → Log-Likelihood → NLL 的等价优化目标、8 正 2 反硬币例子的平均 NLL、低概率惩罚机制。明确不包含 Cross-Entropy、MSE 推导及 KL Divergence。

- 2026-12-07：[梯度下降与参数更新](../learning/2026/W50/2026-12-07/gradient-descent-and-parameter-update.md) — Loss 为什么不足以指导参数修改、梯度提供局部变化方向、学习率与更新公式、硬币模型的一次手算更新。反向传播仅少量涉及，优化器未学习。

- 2026-12-07：[Tokenizer 与 BPE](../learning/2026/W50/2026-12-07/tokenizer-and-bpe.md) — Token/Vocabulary/Token ID/序列、Word/Character/Subword 粒度取舍、BPE 高频相邻符号合并及训练/使用阶段区分；Byte-level BPE 等细节未确认。

12-07 历史范围已按日目录中的实际笔记完成校准。日笔记未记录的参考资料内容均不计入当天成果。

[返回知识地图](README.md) · [日期索引](../learning/README.md)
