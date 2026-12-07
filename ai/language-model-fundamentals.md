# Language Model Fundamentals｜语言模型的训练、推理与应用基础

> 以 2026-12-07 主对话与用户提供的《LLM 底层原理：从极大似然估计到智能的形成》学习总结为依据重新整理。该总结不是原始问答全文，不能据此认定全部内容已掌握。本文关注典型自回归文本模型的数学训练目标、计算链和应用职责；智能形成及解释边界见 [模型能力与机制可解释性](model-capabilities-and-interpretability.md)。学习进度见 [Learning State](../LEARNING-STATE.md)。

## 检索摘要（Search Summary）

**核心问题：** 自回归语言模型如何从概率建模得到训练目标、通过梯度优化形成参数，并在推理时根据上下文生成输出？模型与应用 Runtime 的职责如何划分？

**范围：** 典型自回归文本语言模型（Autoregressive / Causal Language Model）的训练数学、输入输出计算链、训练与推理边界。Transformer 内部 Attention、Tokenizer 算法和解码策略的细节不在本文展开。

**章节定位（中英文检索词）：**

- §1：模型参数、训练与推理（Model Parameters, Training, Inference, Generalization）。
- §2–3：概率与似然（Probability vs Likelihood）、极大似然估计（Maximum Likelihood Estimation, MLE）、负对数似然（Negative Log-Likelihood, NLL）、损失函数（Loss Function）、交叉熵（Cross-Entropy, CE）、BCE、MSE、MAE、KL Divergence。
- §4：导数、梯度下降（Gradient Descent, GD）、反向传播（Backpropagation）、优化器（Optimizer）、学习率（Learning Rate）、SGD、AdamW。
- §5：概率链式法则（Probability Chain Rule）、Next Token Prediction、Self-supervised Learning、Tokenizer、Embedding、Logits、Softmax、Label Shifting、Causal Mask、Perplexity（PPL）。
- §6–7：Pre-training、SFT、RL、参数化知识（Parametric Knowledge）、上下文（Context）、RAG、Tool Calling、Agent Loop、Runtime。
- §8：主动回忆、机制与边界验证。

**关联知识：** [模型能力与机制可解释性](model-capabilities-and-interpretability.md)（智能形成与研究证据）；[开放权重模型](open-weight-models.md)（模型权重与部署）；[Software & Systems](../software/README.md)（应用状态与可靠性）。

## 0. 复习入口：先恢复整条逻辑

```mermaid
flowchart TD
    A[数据与概率模型] --> B[MLE：选择参数]
    B --> C[NLL / 交叉熵：定义损失]
    C --> D[反向传播：计算梯度]
    D --> E[优化器：更新参数]
    E --> F[训练后的模型]
    E -. 下一轮训练 .-> C
    F --> G[推理：参数加上下文]
    G --> H[输出概率与解码]
    H --> I[应用：回答或工具调用]
```

模型架构规定计算形式；训练目标规定希望优化什么；反向传播负责计算梯度；优化器负责改变参数。它们不是互相替代的技术。

## 1. 从编写规则到学习计算机制

传统程序主要由开发者显式编写规则，例如转账余额检查和事务控制；机器学习由人设计模型结构、数据、目标和优化过程，让部分任务所需的计算机制由训练形成。神经网络仍然有明确的计算规则，并非没有算法。

现代 LLM 属于 AI → ML → DL 中的一类模型。深度学习利用多层非线性函数学习复杂映射及表示，不会抛弃概率、统计、线性代数与微积分。

以线性回归为例，$`\hat{y}=wx+b`$ 是模型族，$`w,b`$ 是参数。训练样本 $`(1,3),(2,5),(3,7),(4,9)`$ 的均方误差最小解为 $`w=2,b=1`$。训练完后可以用 $`x=100`$ 计算 $`\hat{y}=201`$，不必重新读取训练样本；但这只是模型的外推结果，不保证现实规律也成立。

- Training：从数据与目标出发优化参数。
- Inference：使用已训练的参数处理新输入，常规推理不更新权重。
- Generalization：对未见数据仍具有有效预测能力；低训练损失不能单独证明泛化。

## 2. 极大似然估计（MLE）：怎样的参数更符合数据？

给定模型 $`p_\theta`$ 和已观测数据 $`D`$：

```math
L(\theta;D)=p_\theta(D),\qquad
\hat{\theta}_{\mathrm{MLE}}=\arg\max_\theta L(\theta;D).
```

$`\arg\max`$ 表示达到目标最大值的参数（有多个最优解时可视为集合），$`\max`$ 表示目标最大值；这里假定最大值可达到。概率与似然可以来自同一表达式，但观察角度不同：

|  | 概率 Probability | 似然 Likelihood |
| --- | --- | --- |
| 固定 | 参数 | 已观测数据 |
| 变化 | 可能的数据 | 候选参数 |
| 用途 | 预测数据 | 比较数据对参数的支持 |

似然不是参数后验 $`p(\theta\mid D)`$，通常不构成参数上的概率分布；连续观测使用概率密度。MLE 规定估计目标，不指定求解算法。

### 2.1 核心例子：10 次抛硬币，8 正 2 反

假设抛掷独立同分布，正面概率为 $`\theta`$。对于一条具体观测序列，似然为 $`L(\theta)=\theta^8(1-\theta)^2`$。

| $`\theta`$ | 似然（约） |
| ---: | ---: |
| 0.3 | 0.00003215 |
| 0.5 | 0.00097656 |
| 0.6 | 0.00268739 |
| 0.7 | 0.00518832 |
| 0.8 | 0.00671089 |
| 0.9 | 0.00430467 |
| 1.0 | 0 |

$`0.9`$ 能较好解释正面，却难解释反面；MLE 兼顾全部观测。如果只观测正面总数而不关心顺序，似然乘以与参数无关的组合数 $`\binom{10}{8}`$，最优解不变。

### 2.2 为什么取对数，如何求出解析解？

直接连乘可能产生数值下溢（如 $`0.1^{1000}`$）。对数严格递增，保持最优参数，并把乘法变成求和。令 $`\ell=\log L`$，使用自然对数：

```math
\ell(\theta)=8\log\theta+2\log(1-\theta),
\qquad
\ell'(\theta)=\frac{8}{\theta}-\frac{2}{1-\theta}.
```

令导数为零得到 $`8(1-\theta)=2\theta`$，即 $`\hat{\theta}=0.8`$。

```math
\ell''(\theta)=-\frac8{\theta^2}-\frac{2}{(1-\theta)^2}\lt 0,\quad 0\lt \theta\lt 1.
```

内部严格凹，两个边界似然为零，因此 $`0.8`$ 是唯一全局最大点。推广至 $`n\gt 0`$ 次、$`k`$ 次正面，MLE 为 $`k/n`$（全正或全反取边界解）。

局限：公平硬币仅抛三次恰好全正，MLE 仍会给出 $`1`$。它没有算错，但估计可能不可靠。样本量、代表性、模型设定、可辨识性与优化质量均影响估计；一致性需要相应统计条件。

## 3. 损失函数：把统计目标转化为可优化目标

### 3.1 MLE → Log-Likelihood → NLL

```math
\arg\max_\theta L(\theta)
=\arg\max_\theta\log L(\theta)
=\arg\min_\theta[-\log L(\theta)].
```

在似然为正的范围内，上述等价成立；零似然可视为无限负对数似然。定义负对数似然（Negative Log-Likelihood, NLL）。这里 $`L`$ 表示似然，$`\ell`$ 表示对数似然，$`\mathcal{L}`$ 表示损失。固定样本的平均 NLL 为：

```math
\mathcal{L}(\theta)=-0.8\log\theta-0.2\log(1-\theta).
```

固定正样本数下，总损失与平均损失具有相同最优解，但梯度尺度不同；若样本权重、正则项或其他目标改变，应重新判断等价性。

对真实类别概率 $`p`$，离散分类 NLL 为 $`-\log p`$：

| 真实类别概率 | NLL（自然对数） |
| ---: | ---: |
| 1 | 0 |
| 0.9 | 0.105 |
| 0.5 | 0.693 |
| 0.1 | 2.303 |
| 0.01 | 4.605 |

对真实类别赋予极低概率会受到强惩罚；$`p=0`$ 对应无限损失。连续密度的 NLL 不一定非负。

### 3.2 不同概率假设为何产生不同损失？

| 模型假设 | 对应目标（忽略固定常数与正系数） |
| --- | --- |
| 伯努利观测 | BCE（二元交叉熵） |
| 类别分布 | CE（多类别交叉熵） |
| 独立同方差高斯误差 | MSE |
| 独立固定尺度拉普拉斯误差 | MAE |

例如 $`x_i\sim\mathcal{N}(\mu,\sigma^2)`$，独立且 $`\sigma`$ 固定：

```math
-\log L(\mu)=\text{constant}+\frac{1}{2\sigma^2}\sum_i(x_i-\mu)^2.
```

于是 MLE 等价于最小化平方误差，最优 $`\mu`$ 为样本平均值。回归中把 $`\mu`$ 替换为预测函数即可得到对应最小二乘目标。并非所有损失都来自 MLE，也不能任意互换。

### 3.3 CE 与 NLL 的联系

目标分布 $`q`$、预测分布 $`p`$：

```math
H(q,p)=-\sum_i q_i\log p_i.
```

硬标签 $`y`$ 的 one-hot 分布使其他项为零，因此 $`H(q,p)=-\log p_y`$，即单样本 NLL。在固定 $`q`$ 时，$`H(q,p)=H(q)+D_{\mathrm{KL}}(q\Vert p)`$，最小化 CE 等价于最小化 KL；软标签或额外目标不必等价于普通硬标签 MLE。熵与 KL 的深入推导留待后续。

## 4. 导数、梯度、反向传播与优化器

### 4.1 为什么知道 Loss 还不够？

$`\mathcal{L}(\theta)=(\theta-3)^2`$ 在 $`\theta=1,5`$ 时损失均为 4，但导数分别为 $`-4,+4`$，需要相反的更新方向。

```math
f'(x)=\lim_{h\to0}\frac{f(x+h)-f(x)}{h},\qquad
\Delta y\approx f'(x)\Delta x.
```

若 $`f'(x)=-2`$、$`\Delta x=0.1`$，则局部 $`\Delta y\approx-0.2`$；改变方向则约为 $`+0.2`$。导数描述局部变化；导数为零不代表必然最小。

多参数梯度是所有偏导组成的向量。在欧氏度量下非零梯度指向局部上升最快的方向。

```math
\theta_{k+1}=\theta_k-\eta\nabla_\theta\mathcal{L},\qquad
\Delta\mathcal{L}\approx-\eta\lVert\nabla_{\theta}\mathcal{L}\rVert^2.
```

对非零梯度，足够小的正学习率可局部降低损失。过大步长可能震荡或发散；非凸问题不保证全局最优。上式是无约束局部分析，参数有约束时须保证更新可行。

### 4.2 手算硬币模型的一轮训练

```math
\mathcal{L}'(\theta)=-\frac{0.8}{\theta}+\frac{0.2}{1-\theta}.
```

初始 $`\theta=0.5`$，学习率 $`0.1`$。损失约 $`0.693147`$，梯度 $`-1.2`$，更新到 $`0.62`$，新损失约 $`0.575945`$。继续以合适步长优化可以趋近 $`0.8`$。本问题已有解析解，训练循环只是展示一般优化思想。

```python
import math

k, n = 8, 10
theta, lr = 0.5, 0.1

def loss(p):
    return -(k * math.log(p) + (n-k) * math.log1p(-p)) / n

def gradient(p):
    return (-k/p + (n-k)/(1-p)) / n

for step in range(100):
    theta -= lr * gradient(theta)
    # 教学用投影：保持概率在可计算的有效区间
    theta = max(1e-6, min(1-1e-6, theta))
    if step in (0, 1, 9, 99):
        print(step+1, theta, loss(theta))
```

代码是可复现实验入口，不代表学习者实际执行过。裁剪是教学上的约束处理，不是普适的参数更新规则；可改为 $`\theta=\sigma(z)`$ 的无约束参数化。代码中不需要名为 MLE 的函数：MLE 已经体现在 loss 的构造中。

### 4.3 反向传播不是优化器

若标量计算图中只有一条依赖路径 $`w\to h\to p\to\mathcal{L}`$，链式法则给出：

```math
\frac{\partial\mathcal{L}}{\partial w}
=\frac{\partial\mathcal{L}}{\partial p}
\frac{\partial p}{\partial h}
\frac{\partial h}{\partial w}.
```

多路径时应累加梯度贡献。Backpropagation 利用计算图高效计算梯度；SGD、Adam、AdamW 等利用梯度及可能的其他状态更新参数。全量 GD 使用整个数据集，mini-batch SGD 使用小批数据估计梯度。

作为与本课线性回归的连接，$`e_i=wx_i+b-y_i`$、$`J=N^{-1}\sum e_i^2`$ 时，$`\partial_wJ=2N^{-1}\sum e_ix_i`$、$`\partial_bJ=2N^{-1}\sum e_i`$。四组样本在 $`(w,b)=(0.5,0)`$ 时损失 $`25.375`$，梯度 $`(-27.5,-9.5)`$；学习率 $`0.06`$ 同步更新至 $`(2.15,0.57)`$，损失 $`0.03115`$。这也说明优化过程和概率模型是不同层次的概念。

## 5. 从简单概率模型到语言模型

| 模型 | 参数化方式 |
| --- | --- |
| 硬币模型 | $`p(y=1)=\theta`$ |
| 逻辑回归 | $`p(y=1\mid x)=\sigma(w^\top x+b)`$ |
| 深度网络 | 多层非线性计算 |
| 自回归语言模型 | 条件概率模型，现代常用 decoder-only Transformer 与输出头 |

N-gram 只使用固定长度历史；RNN 通过递归隐藏状态携带历史；Transformer 利用 Attention 等机制建立上下文表示。它们都可用于自回归建模。Transformer 是架构，不是 MLE 的替代方案。

### 5.1 从概率链式法则推导 Next Token Prediction

Tokenizer 把文本变成离散 Token 序列 $`X=(x_1,\dots,x_T)`$。设 $`x_{\lt t}`$ 是之前的前缀：

```math
p_\theta(X)=\prod_{t=1}^T p_\theta(x_t\mid x_{\lt t}).
```

链式法则不要求 Token 独立。对完整序列的自回归概率，根据 MLE：

```math
\hat{\theta}=\arg\max_\theta\prod_t p_\theta(x_t\mid x_{\lt t})
=\arg\min_\theta\left[-\sum_t\log p_\theta(x_t\mid x_{\lt t})\right].
```

实际固定训练语料常对有效目标 Token 的 NLL 取平均：

```math
J(\theta)=-\frac{1}{M}\sum_n\sum_{t\in\mathcal{I}_n}\log p_\theta(x_t^{(n)}\mid x_{\lt t}^{(n)}),
\qquad M=\sum_n\lvert\mathcal{I}_n\rvert.
```

其中 $`\mathcal{I}_n`$ 为第 n 个序列参与损失的位置，M 是全体有效目标 Token 数且 M > 0。首位置可借 BOS 或其他序列构造处理。若所有位置均参与且将各序列作为独立样本建模，上式与完整语料的联合似然最大化等价；若使用损失掩码，则实际优化所选位置的条件对数似然之和，不应无条件称为完整序列联合似然。训练文本自身提供后续 Token 作为监督信号，因此属于自监督学习。

同一前缀「我今天想喝」若后续有 5 次水、3 次咖啡、2 次茶，在可自由拟合该条件分布的简化模型下，MLE 对应 $`0.5,0.3,0.2`$，而非每个真实目标都应有 100% 概率。真实模型的共享参数还需兼顾许多其他上下文。

### 5.2 一个位置的真实计算链（架构示意）

```mermaid
flowchart TD
    A[文本前缀] --> B[Tokenizer: IDs]
    B --> C[Embedding]
    C --> D[Transformer: Attention / MLP / Norm]
    D --> E[LM Head: logits]
    E --> F[Softmax 概率]
    F --> G[真实目标: CE / NLL]
    G --> H[Backpropagation]
    H --> I[Optimizer]
```

假设词表只有猫、狗、吃、学习、汽车，对应 logits $`z=[2,1.5,0,0.5,-1]`$。Softmax：

```math
p_i=\frac{e^{z_i}}{\sum_j e^{z_j}}.
```

令 cat 表示词表中的「猫」，其概率约 $`0.496331`$，若真实目标为猫，该位置损失 $`-\log p_{\mathrm{cat}}\approx0.700512`$。概率若提高到 90%，损失约为 $`0.105361`$。训练不是直接赋值给概率，而是改变产生概率的共享参数。稳定实现通常使用 log-softmax / log-sum-exp，避免直接指数运算溢出。

### 5.3 标签移位与并行训练

```python
import torch.nn.functional as F

# 示意：模型输出 logits [B, T, V]，input_ids [B, T]
optimizer.zero_grad(set_to_none=True)
logits = model(input_ids)
pred = logits[:, :-1, :]
target = input_ids[:, 1:]
loss = F.cross_entropy(
    pred.reshape(-1, pred.size(-1)),
    target.reshape(-1),
)
loss.backward()
optimizer.step()
```

概念示例，未运行实际模型。假设输入长度至少为 2、无 padding、模型使用因果掩码并直接返回 logits；真实框架可能返回对象或内置标签移位，不可重复 shift。CrossEntropyLoss 接收 logits 和类别目标，内部结合 log-softmax 与 NLL，不要提前做 Softmax。实际系统还处理 mask、混合精度、梯度累积及分布式通信。

训练时真实前缀已知，在因果掩码约束下可并行计算多个位置的损失。普通自回归生成则根据当前前缀产生下一个 Token，将其加入前缀，再继续，直至停止条件。生成错误可能影响后续结果。

### 5.4 Perplexity（困惑度）

若 $`J`$ 是在指定评估语料上以自然对数计算的有效 Token 平均 NLL，则 $`\mathrm{PPL}=e^J`$。它反映模型预测留出文本的能力，不是智能、事实真实性或应用质量的综合分数；Tokenizer、语料与评估方式不同，不宜直接比较。

## 6. 训练、后训练、推理是不同阶段

| 阶段 | 典型目的与方式 | 是否更新参数 |
| --- | --- | --- |
| Pre-training | 自监督语言建模 | 是 |
| SFT | 学习指令遵循和示范行为，常用目标回答的 CE | 是（可只更新部分参数或适配器） |
| Preference Optimization / RL | 改善偏好、任务表现或安全性，例如 DPO、可验证奖励 | 通常是 |
| Inference | 根据上下文解码、推理时计算 | 常规推理否 |

流程不是统一配方，阶段可交叉或反复。模型调用之外的检索、工具执行与任务编排属于应用系统能力，不等于模型权重中的能力。

为什么简单的预测任务可能形成复杂能力，以及为什么仍然难以解释，详见 [模型能力与机制可解释性](model-capabilities-and-interpretability.md)。

## 7. AI 应用工程接口：参数、上下文、Runtime

常规推理的输出取决于训练后的参数与本次可用上下文，概念上为 $`p_\theta(\text{output}\mid\text{context})`$。

| 方法 | 主要作用 |
| --- | --- |
| Pre-training / Fine-tuning | 优化模型或适配器参数 |
| Prompt / Context Engineering | 组织指令、历史、数据等输入 |
| RAG | 检索外部知识并提供给模型 |
| Tool Calling | 生成结构化行动请求，外部运行环境执行并反馈结果 |
| Agent | 动态组织模型决策、工具执行及任务状态 |

Android 日志分析的例子：只向模型传文件路径，不能证明它读到文件。应用提供工具定义；模型产生调用请求；Runtime 校验权限与参数并执行；实际结果进入后续模型上下文，模型可继续请求 grep 等操作。Workflow 通常以程序控制执行路径，Agent Loop 允许模型动态选择行动，两者可组合。此为通用示意，不代表核验过 Codex 内部源码。

参数化知识不是逐条可查询的数据库；上下文是推理时信息，不代表权重改变。聊天会话和持久化任务状态也不能与模型权重混淆。

后续核心任务：Tokenizer、Embedding、Logits、Softmax、Decoding 的推理链深化；Tool Calling 协议、Agent Loop 终止与错误处理；Context、Statelessness 与 State。本文已提供输入输出接口，但未把这些主题认定为完整掌握。

## 8. 主动回忆（先独立恢复，再看推导）

1. 硬币 8 正 2 反，为什么似然在 0.8 最大？取对数、负号、平均各自改变什么？
2. 为什么同样的 Loss 可以对应相反更新方向？反向传播和优化器分别做了什么？
3. 为什么高斯误差能引出 MSE，而类别分布能引出 CE？什么时候单 Token CE 等于 NLL？
4. Token 不独立，为什么仍能把序列概率写成连乘？同一前缀出现不同合理后续时模型应该学到什么？
5. 从 logits 到损失如何计算？训练时为何可以并行，生成时为何存在前缀依赖？
6. 模型读到新日志是否改变权重？如果请求工具却执行失败，能否声称读到日志？

## 参考与关联

- [Attention Is All You Need (2017)](https://arxiv.org/abs/1706.03762)
- [PyTorch CrossEntropyLoss 官方文档](https://docs.pytorch.org/docs/stable/generated/torch.nn.CrossEntropyLoss.html)（2026-12-07 核对 logits 输入语义）
- [模型能力与机制可解释性](model-capabilities-and-interpretability.md)
- [开放权重模型、推理服务与商业竞争](open-weight-models.md)
- [Software 知识地图](../software/README.md)
