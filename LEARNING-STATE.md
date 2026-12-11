# Learning State｜滚动学习状态

> 2026-12-11：用户确认正式学习仅发生于 12-07。此前关于每日具体知识范围、理解程度和复习主题的记录存在偏差，已撤下。以下事实均按模块逐项重新确认；不得用旧笔记、旧记录或计划补全实际成果。

## 当前阶段与预算

继续执行 [Phase 01：LLM 应用与执行系统基础](LEARNING-PLAN.md)，课程主线不变。12-11 至 12-13 为过渡，不要求补齐旧目标；12-14 至 12-27 试行每周 14 h、双周 28 h，AI/后端约 60/40 为弹性参考。12-20 周度检查，12-27 双周复盘。详见 [LEARNING.md](LEARNING.md)。

## 已确认学习事实

- 正式学习仅 2026-12-07（Day 01），此前用户报告有效学习约 90 min。
- 模块 01：传统编程与机器学习的区别、AI/ML/DL/LLM 的关系、模型结构与参数（线性回归示例）、Training 与 Inference。用户确认实际学过；独立理解未重新验证。Generalization 暂不纳入当天成果。
- 模块 02：Probability 与 Likelihood、MLE 定义及 argmax/max 区别、伯努利硬币似然、对数似然、一阶/二阶导数与 k/n 推导、小样本估计局限。用户确认实际学过；独立推导未重新验证。
- 模块 03：MLE → Log-Likelihood → NLL 的等价转换、8 正 2 反硬币例子的平均 NLL、NLL 对真实结果低概率的惩罚机制。Cross-Entropy、MSE 推导、KL Divergence 等不计入已学。
- 模块 04：Loss 为什么不足以直接指导参数修改、Gradient Descent 基本原理（梯度、学习率、更新公式）、硬币模型的一次梯度计算与参数更新。Backpropagation 仅少量涉及，核心机制未学习；Optimizer 完全未学习。
- 模块 05A：Tokenizer 基础概念（Token、Vocabulary、Token ID、Token Sequence 及文本到 ID 序列的转换）、Word/Character/Subword 分词粒度与取舍、BPE 高频相邻符号合并机制，以及 Tokenizer 训练和使用的区别。用户于 12-11 确认上述三个层次均在 12-07 学习过；本轮未重新验证独立手算 BPE。Byte-level BPE、预切分和特殊 Token 等细节未确认。
- 模块 05B：Embedding 的基本概念与向量表示、Embedding Matrix / Lookup、Embedding 的训练机制、上下文表示，以及 Embedding Layer 与 Text Embedding Model 的区别。用户于 12-11 明确确认以上全部内容均未在 12-07 学习；不计入当天成果，不安排为当天已学知识的复习项。
- 模块 05C：从独立硬币模型过渡到条件概率语言模型、N-gram/RNN/Transformer 基本差异、Probability Chain Rule、Next Token Prediction、自监督学习、Logits/Softmax、语言模型中的 Cross-Entropy/NLL、Label Shifting/并行训练及 Perplexity。用户于 12-11 明确确认这些内容均未在 12-07 学习；不计入当天成果。
- 历史记录入口：[2026-12-07 日总览](learning/2026/W50/2026-12-07/README.md)。以上已学模块的独立解释、推导和迁移能力仍待复习验证。

## 下一步

P0：继续校准 12-07 参考资料第 6 节：Pre-training、SFT、Preference Optimization / RL 的区别及参数更新范围。普通 Training / Inference 的基本区别已在模块 01 确认学习过，不重复记录；需确认更具体的预训练、监督微调和偏好优化机制是否接触过。随后再校准第 7 节 AI 应用工程接口：Parametric Knowledge、Context、RAG、Tool Calling、Agent、Runtime 的职责与边界。Embedding 和第 5 节自回归语言模型概率/训练机制均已明确确认未在 12-07 学习；不要将它们误列为当天复习或已学成果。每确认一个完整模块，经用户授权增量更新当日 README、技术笔记和相关索引。全部历史范围校准后再开展系统复习，恢复具体教学起点。旧资料在 [reference/](reference/README.md) 单独保留，未核实前不作为学习成果。

## 复习队列

暂不设置具体到期日。待 12-07 所有实际知识范围校准完成，再依据理解验证结果建立复习队列；不将未学内容列为复习。
