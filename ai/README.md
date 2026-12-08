# AI｜模型理解、应用工程与研究探索

**核心问题：AI 模型如何工作？如何把模型能力变成可理解、可评估、可靠运行的实际系统？**

## 知识地图（会逐渐生长）

### 主线：AI 应用与 Agent 工程

- **LLM 应用基础**：Token、上下文、模型调用、结构化输出、工具调用及模型的行为边界。
- **检索增强与知识系统**：Embedding、检索、RAG、Reranking、数据质量和效果评估。
- **Agent 与执行系统**：工作流、工具权限、状态/上下文管理、规划执行、异常恢复与多步骤任务。
- **生产工程化**：Eval、Tracing、可观测性、延迟、成本、安全、可靠性和业务集成。

与 [Software & Systems](../software/README.md) 中的后端、数据、并发、分布式和架构设计共同组成**同一条职业学习主线**。

### 辅线：模型基础与研究

- 需要时恢复机器学习、深度学习、数学与 Transformer 基础。
- 根据兴趣探索多模态、VLM、World Models 等模型与研究思想；可以阅读论文、理解数学、讨论实验，而不强制落到业务框架。

## 已沉淀笔记

- [语言模型的训练、推理与应用基础](language-model-fundamentals.md)：以硬币 MLE 为贯穿例题，推导 NLL、交叉熵、梯度优化与自回归训练，连接标签移位、推理与应用职责边界。
- [Tokenizer、Embedding 与上下文向量](tokenization-and-embeddings.md)：从文本到 Token ID、BPE、V/T/d、Embedding 查表及联合训练，区分模型参数和中间表示，并理解 Self-Attention 的设计动机与因果边界。
- [模型能力与机制可解释性](model-capabilities-and-interpretability.md)：从预测目标、表示学习、记忆与泛化到黑盒、缩放定律、Grokking、内部规划与涌现研究的证据及边界。
- [开放权重模型、推理服务与商业竞争](open-weight-models.md)：以 DeepSeek-R1 为例，理解模型权重与完整开源的区别、商业许可、推理成本、API 竞争及部署取舍。

## 当前起点

正从 **AI 应用开发基础** 开始建立体系；已接触 LangChain，但不把某个框架的 API 作为学习路线主轴。当前短期课程范围和依赖见 [双周学习计划](../LEARNING-PLAN.md)，具体教学深度与节奏在学习中共同调整。每日任务和复习按 [学习执行约定](../LEARNING.md) 与 [滚动学习状态](../LEARNING-STATE.md) 安排。

> 以上是概念地图，不表示知识已经掌握，也不预设课程和文件夹。主题沉淀后再创建具体笔记，并将链接加入这里。
