# Learning State｜当前学习状态

> 更新日期：2026-12-12

## 当前阶段

**Phase 01｜LLM 应用与执行系统基础**

正式学习预算自 2026-12-14 起试行每周 14 h、双周 28 h。下一次正式学习为 12 月 12 日（周六），按周六的 120 min 目标安排。

## 已确认学习记录

**2026-12-07｜Day 01｜约 90 min**

1. **模型、训练与推理**：传统编程与机器学习的区别；AI、ML、DL、LLM 的关系；模型结构与参数（线性回归示例）；Training 与普通 Inference 的区别。
2. **Probability、Likelihood 与 MLE**：概率与似然的观察角度；MLE 数学定义；argmax/max 区别；伯努利硬币似然；Log-Likelihood；一阶、二阶导数与 k/n 推导；小样本估计局限。
3. **Negative Log-Likelihood**：MLE、Log-Likelihood 与 NLL 的等价优化目标；8 正 2 反硬币例子的平均 NLL；低概率结果受到更大损失惩罚的机制。
4. **Gradient Descent 与参数更新**：梯度、负梯度方向、学习率、参数更新公式；硬币模型的一次梯度计算与更新。
5. **Tokenizer 与 BPE**：Token、Vocabulary、Token ID、Token Sequence；Word/Character/Subword 粒度取舍；BPE 高频符号对合并；Tokenizer 训练与使用阶段。

对应知识正文均位于 [2026-12-07 日目录](learning/2026/W50/2026-12-07/README.md)，知识地图已建立对应索引。

## 下一次学习｜2026-12-12（周六）

目标有效学习时长：**120 min**，按精力分段完成。

| 顺序 | 任务 | 预计时间 | 优先级 |
| --- | --- | ---: | --- |
| 1 | 回顾 Day 01 五个模块：主动回忆核心概念与推导 | 20 min | P0 |
| 2 | Embedding：Token ID → 向量、Embedding Matrix、Lookup、向量维度与可训练参数 | 40 min | P0 |
| 3 | 自回归语言模型：条件概率、Probability Chain Rule、Next Token Prediction | 35 min | P0 |
| 4 | 自监督训练目标：输入与目标 Token 的关系、Label Shifting | 20 min | P0 |
| 5 | 串联文本 → Token ID → 向量表示 → 下一 Token 预测，回顾与答疑 | 5 min | P0 |
| | **合计** | **120 min** | |

当日核心目标：从已学的 Tokenizer 与概率基础出发，建立离散 Token 如何进入模型、模型如何预测下一个 Token、训练如何利用真实后续 Token 学习的连贯心智模型。根据理解动态调整，内容自然顺延。

## 当前复习安排

12 月 12 日回顾 Day 01 的五个模块，先主动回忆，再查看对应笔记纠偏；依据真实表现确定后续 D+7、D+14 等复习日期。

## 双周安排

- **12-14 至 12-20：** 推进 A1 语言模型核心机制，完成输入表示与自回归预测链路；适时开始 A2；并行学习 B1 并发与 I/O 基础。
- **12-21 至 12-27：** 推进 A2 应用基本机制与 A3 Tool Calling，继续 B1 的 HTTP、异步任务和可靠性基础；根据前置依赖调整实际覆盖范围。
- **12-27：** 复盘理解证据、有效投入、复习情况与学习节奏，确认下一双周计划。

## 状态维护原则

当前状态只保留下一次任务、复习队列和已确认学习事实。课程范围维护在 [LEARNING-PLAN.md](LEARNING-PLAN.md)，长期执行制度维护在 [LEARNING.md](LEARNING.md)；完成实际学习后再更新日期笔记与相关索引。
