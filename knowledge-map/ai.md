# AI｜从问题找原始推导

从一枚硬币出发，可沿表中第 2–4 项依次重建目标、损失与更新。后续范围见[课程路线](../LEARNING-PLAN.md#a1)。

| 想弄清的问题 | 关键词 | 原章节 |
| --- | --- | --- |
| 参数不变，为什么输出仍会变？ | Model、Parameters、Training、Inference、线性回归 | [2026-12-07 · 模型与参数](../learning/2026/W50/2026-12-07/README.md#model-training-and-inference) |
| 已经看到 8 正 2 反，究竟在估计什么？ | Probability、Likelihood、硬币、伯努利、最大似然估计 MLE、对数似然 | [2026-12-07 · 似然与极值推导](../learning/2026/W50/2026-12-07/README.md#probability-and-mle) |
| 为什么真实结果的预测概率越低，损失越大？ | Negative Log-Likelihood、NLL、平均负对数似然、Loss | [2026-12-07 · 从似然到损失](../learning/2026/W50/2026-12-07/README.md#negative-log-likelihood) |
| 知道损失后，怎样决定参数往哪边调、调多少？ | Gradient Descent、梯度下降、Learning Rate、学习率 | [2026-12-07 · 手算一次更新](../learning/2026/W50/2026-12-07/README.md#gradient-descent-and-parameter-update) |
| 分词器怎样学合并规则，又怎样处理新文本？ | 分词器、Tokenizer、Vocabulary、Token ID、Subword、BPE、子词 | [2026-12-07 · 分词与编码](../learning/2026/W50/2026-12-07/README.md#tokenizer-and-bpe) |
| 最优点相同，为什么一次更新会得到 1.7 和 0.62？ | 总 NLL、平均 NLL、梯度缩放、学习率 | [2026-12-14 · 总损失与平均损失](../learning/2026/W51/2026-12-14/README.md#loss-scaling) |
| 三次全正能断言下一次也全正吗？怎样判断过拟合？ | 小样本、泛化、Overfitting、噪声 | [2026-12-14 · 小样本与泛化](../learning/2026/W51/2026-12-14/README.md#sample-size-and-generalization) |
| 词表大小和序列长度分别影响哪些成本？ | 分词粒度、参数量、全自注意力、矩阵规模 | [2026-12-14 · 分词的计算代价](../learning/2026/W51/2026-12-14/README.md#tokenization-cost) |

[知识地图](README.md) · [按日期复习](../learning/README.md)
