# Negative Log-Likelihood｜从最大似然到损失函数

> 学习日期：2026-12-07。实际学习范围于 2026-12-11 经用户确认。本文仅记录已确认的三个内容，不扩展为完整损失函数课程。

## 1. 从 MLE 到 NLL

在概率模型中，Maximum Likelihood Estimation（MLE）选择使已观测数据似然最大的参数：

\[
\hat\theta_{\mathrm{MLE}}=\arg\max_\theta L(\theta;D)
\]

对数函数严格单调递增，因此最大化似然与最大化 Log-Likelihood 有相同的最优参数。将优化目标取负号，就可以改写为最小化 Negative Log-Likelihood（NLL）：

\[
\hat\theta_{\mathrm{MLE}}
=\arg\max_\theta \log L(\theta;D)
=\arg\min_\theta[-\log L(\theta;D)]
\]

所以，MLE 与 NLL 并不是互不相关的两个目标：最小化 NLL 是最大似然估计的等价优化表达。负号将“越大越好”的似然目标转换为“越小越好”的损失目标。

## 2. 8 正 2 反硬币例子：平均 NLL

沿用前一模块的独立伯努利抛硬币例子：共观测 10 次，其中 8 次正面、2 次反面。设模型预测正面的概率为 \(\theta\)，则预测反面的概率为 \(1-\theta\)。

观测序列的似然为：

\[
L(\theta)=\theta^8(1-\theta)^2
\]

对应的总 NLL：

\[
-\log L(\theta)
=-\log\left[\theta^8(1-\theta)^2\right]
\]

利用对数的乘法性质：

\[
-\log L(\theta)
=-8\log\theta-2\log(1-\theta)
\]

将总损失除以 10，得到每次观测的平均 NLL：

\[
\mathcal L(\theta)
=-\frac{1}{10}\log L(\theta)
=-0.8\log\theta-0.2\log(1-\theta)
\]

这里的平均是对 10 次观测取平均。若以“正面次数”为统计量写二项分布似然，会出现组合系数 \(\binom{10}{8}\)；它与 \(\theta\) 无关，因此只会给 NLL 增加一个常数，不改变关于 \(\theta\) 的最优解。

## 3. NLL 的惩罚机制

对一次实际观测，如果模型给真实发生结果分配的概率为 \(p\)，该观测对应的 NLL 为：

\[
\mathcal L=-\log p
\]

- 当 \(p=1\) 时，损失为 0：模型给实际发生的结果分配了全部概率。
- 当 \(p\) 越小时，损失越大：模型认为实际发生的结果越不可能。
- 当 \(p\to0^+\) 时，损失趋向正无穷：模型几乎排除了实际发生的结果。

因此，NLL 不只是奖励模型给正确结果较高概率，也会对模型给实际结果极低概率施加很大的惩罚。

## 本次学习边界

用户确认 2026-12-07 实际学习了：
1. 从 MLE、Log-Likelihood 到最小化 NLL 的等价转换。
2. 8 正 2 反硬币例子的平均 NLL 构造。
3. NLL 对真实结果低概率分配的惩罚机制。

本次未确认独立推导或应用能力，后续复习时再验证。

以下内容明确不计入 2026-12-07 已学范围：不同概率分布与损失函数的对应关系、MSE 的概率推导、Cross-Entropy、One-Hot Encoding、Entropy 与 KL Divergence。它们可能曾被简略提及，但用户目前无法回忆，不作为已学习成果。

[返回当日总览](README.md)
