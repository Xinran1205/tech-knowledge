# Language Model Fundamentals｜语言模型的训练、推理与应用基础

> **存量参考资料校准状态（2026-12-11）**：第 5–7 节均未出现在 2026-12-07 日期目录的实际学习笔记中，按用户明确规则视为当天未学习，不计入成果或复习队列。第 6 节的 Pre-training、SFT、Preference Optimization/RL 与第 7 节的 Parametric Knowledge、Context、RAG、Tool Calling、Agent、Runtime 等内容均属于未学习范围。模块 01 中的一般 Training/Inference 概念已另行记录，不代表学过这些机制。Tokenizer 与 BPE 的实际已学范围见[对应日期笔记](../learning/2026/W50/2026-12-07/tokenizer-and-bpe.md)。本参考资料不作为实际学习证据。

> **存量参考资料（2026-12-11）**：实际学习范围、深度和日期待校准。 保留原技术正文，可能包含 AI 补充或未学习内容；不计入正式学习成果，不用于推断掌握程度。仅在明确需要校准或查阅时使用。真实记录见 [学习目录](../learning/README.md)。

> **核心问题：** 人类没有逐条编写语言模型的知识和能力，那么它如何从文本中学到参数，又如何利用这些参数回答问题？
>
> 范围：典型自回归文本语言模型（Autoregressive / Causal Language Model）的训练数学、基本计算链和应用边界。基于第一课及其数学探索，不展开 Transformer 内部 Attention、Tokenizer 算法和解码策略的细节。

## 0. 快速复习：先把知识链串起来

**训练解决「参数怎样获得」，推理解决「怎样利用已有参数」。**

```text
数据 + 模型架构（决定能表达什么）
          ↓
MLE：什么样的参数更符合观测数据？
          ↓
NLL / Cross-Entropy：如何定义损失？
          ↓
Gradient / Backpropagation：参数往哪里调整？
          ↓
Optimizer：怎样实际更新参数？
          ↓
训练完成的模型参数
          ↓
Inference：参数 + 当前上下文 → 概率预测 → 解码
          ↓
应用 Runtime：组织上下文、执行工具、管理状态
```

| 概念 | 记忆锚点 |
| --- | --- |
| Model / Parameters | 架构规定计算形式，参数和输入共同决定行为 |
| MLE（极大似然估计） | 找到使已观测数据似然最大的参数 |
| NLL / CE（负对数似然 / 交叉熵） | 把概率预测目标变成可最小化的损失 |
| Gradient（梯度） | 损失对参数的局部变化信息 |
| Backpropagation（反向传播） | 沿计算图高效计算梯度 |
| Optimizer（优化器） | 利用梯度等信息实际更新参数 |
| Inference（推理） | 利用已有参数处理新输入，常规生成不更新权重 |

**复习路线：** 先恢复上面的因果链，再尝试文末问题。卡在概率与损失，回 §2–3；卡在参数更新，回 §4；卡在语言模型训练，回 §5；卡在模型与应用职责，回 §6–7。智能形成与黑盒问题见 [模型能力与机制可解释性](model-capabilities-and-interpretability.md)。

## 1. 从编写规则到学习计算机制（Model、Training、Inference）

传统程序主要由开发者显式编写规则，例如转账余额检查和事务控制；机器学习由人设计模型结构、数据、目标和优化过程，让部分任务所需的计算机制由训练形成。神经网络仍然有明确的计算规则，并非没有算法。

现代 LLM 属于 AI → ML → DL 中的一类模型。深度学习利用多层非线性函数学习复杂映射及表示，不会抛弃概率、统计、线性代数与微积分。

以线性回归为例，$`\hat{y}=wx+b`$ 是模型族，$`w,b`$ 是参数。训练样本 $`(1,3),(2,5),(3,7),(4,9)`$ 的均方误差最小解为 $`w=2,b=1`$。训练完后可以用 $`x=100`$ 计算 $`\hat{y}=201`$，不必重新读取训练样本；但这只是模型的外推结果，不保证现实规律也成立。

- Training：从数据与目标出发优化参数。
- Inference：使用已训练的参数处理新输入，常规推理不更新权重。
- Generalization：对未见数据仍具有有效预测能力；低训练损失不能单独证明泛化。

## 2. 极大似然估计（Maximum Likelihood Estimation, MLE）：怎样的参数更符合数据？

上节已经知道训练需要找到合适的参数，但「合适」必须有可计算的标准。对于概率模型，一个自然的标准是让实际观察到的数据在模型下具有尽可能大的似然。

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

### 2.1 核心例子：10 次抛硬币，8 正 2 反（Bernoulli Likelihood）

我们已经看到数据，现在反过来估计硬币的参数，而不是预测下一次抛掷。每次正面贡献正面概率，每次反面贡献反面概率；独立性使这些概率可以直接相乘。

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

## 3. 损失函数（Loss Function）：把统计目标转化为可优化目标

### 3.1 MLE → Log-Likelihood → NLL

MLE 规定希望找到什么参数，但复杂网络通常不能像硬币模型那样直接求解析解。需要将似然最大化写成便于优化的损失最小化问题。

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

### 3.3 交叉熵（Cross-Entropy, CE）与 NLL 的联系

回想硬币的平均 NLL：观测频率为 0.8 和 0.2，预测概率为 θ 和 1−θ。它已经具有交叉熵的形式：用观测分布给各类别的负对数概率加权。将它推广到多类别，就是语言模型每个位置使用的分类损失。

目标分布 $`q`$、预测分布 $`p`$：

```math
H(q,p)=-\sum_i q_i\log p_i.
```

硬标签 $`y`$ 的 one-hot 分布使其他项为零，因此 $`H(q,p)=-\log p_y`$，即单样本 NLL。在固定 $`q`$ 时，$`H(q,p)=H(q)+D_{\mathrm{KL}}(q\Vert p)`$，最小化 CE 等价于最小化 KL；软标签或额外目标不必等价于普通硬标签 MLE。熵与 KL 的深入推导留待后续。

## 4. 从损失到参数更新（Gradient Descent、Backpropagation、Optimizer）

### 4.1 为什么知道 Loss 还不够？

前面已经将 MLE 写成损失最小化问题，但损失只是一个分数，不会直接告诉我们应该怎样修改参数。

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

**记忆连接：** MLE 定义目标，Loss 衡量参数当前的表现，Gradient 提供局部变化方向，Optimizer 决定怎样走下一步。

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

从硬币模型到深度网络，变化的是参数数量、函数结构与求导复杂度，而不是「定义目标 → 计算梯度 → 更新参数」这条主线。在神经网络框架中，`loss.backward()` 对应反向传播，`optimizer.step()` 对应参数更新。

作为与本课线性回归的连接，$`e_i=wx_i+b-y_i`$、$`J=N^{-1}\sum e_i^2`$ 时，$`\partial_wJ=2N^{-1}\sum e_ix_i`$、$`\partial_bJ=2N^{-1}\sum e_i`$。四组样本在 $`(w,b)=(0.5,0)`$ 时损失 $`25.375`$，梯度 $`(-27.5,-9.5)`$；学习率 $`0.06`$ 同步更新至 $`(2.15,0.57)`$，损失 $`0.03115`$。这也说明优化过程和概率模型是不同层次的概念。

## 5. 从硬币概率到语言模型（Next Token Prediction）

| 模型 | 参数化方式 |
| --- | --- |
| 硬币模型 | $`p(y=1)=\theta`$ |
| 逻辑回归 | $`p(y=1\mid x)=\sigma(w^\top x+b)`$ |
| 深度网络 | 多层非线性计算 |
| 自回归语言模型 | 条件概率模型，现代常用 decoder-only Transformer 与输出头 |

N-gram 只使用固定长度历史；RNN 通过递归隐藏状态携带历史；Transformer 利用 Attention 等机制建立上下文表示。它们都可用于自回归建模。Transformer 是架构，不是 MLE 的替代方案。

### 5.1 从概率链式法则（Probability Chain Rule）推导 Next Token Prediction

硬币模型只需估计固定的正面概率；语言模型要根据不同前缀预测不同的 Token 概率分布。两者都可以使用 MLE，但概率连乘的依据不同：硬币例子假设独立，语言序列使用条件概率链式法则。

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

### 5.2 从 Token 到 Logits、Softmax 与交叉熵（计算链）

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

这里串起了前面所有数学：模型架构产生 logits，Softmax 转成概率，真实 Token 提供监督信号，交叉熵计算 NLL，反向传播求梯度，优化器更新权重。

### 5.3 标签移位（Label Shifting）与并行训练

以人为简化的 Token 序列「我 / 喜欢 / 猫」为例，位置「我」的输出预测「喜欢」，位置「喜欢」的输出预测「猫」。因此预测张量取前 T−1 个位置，目标张量取后 T−1 个 Token。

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

概念示例，未运行实际模型。假设输入长度至少为 2、无 padding、模型使用因果掩码并直接返回 logits；真实框架可能返回对象或内置标签移位，不可重复 shift。对于此处的硬标签示例，[PyTorch CrossEntropyLoss](https://docs.pytorch.org/docs/stable/generated/torch.nn.CrossEntropyLoss.html) 接收 logits 和类别目标，内部结合 log-softmax 与 NLL，不要提前做 Softmax。实际系统还处理 mask、混合精度、梯度累积及分布式通信。

训练时真实前缀已知，在因果掩码约束下可并行计算多个位置的损失。普通自回归生成则根据当前前缀产生下一个 Token，将其加入前缀，再继续，直至停止条件。生成错误可能影响后续结果。

### 5.4 Perplexity（困惑度）

若 $`J`$ 是在指定评估语料上以自然对数计算的有效 Token 平均 NLL，则 $`\mathrm{PPL}=e^J`$。它反映模型预测留出文本的能力，不是智能、事实真实性或应用质量的综合分数；Tokenizer、语料与评估方式不同，不宜直接比较。

## 6. 训练、后训练与推理（Pre-training、SFT、RL、Inference）

| 阶段 | 典型目的与方式 | 是否更新参数 |
| --- | --- | --- |
| Pre-training | 自监督语言建模 | 是 |
| SFT | 学习指令遵循和示范行为，常用目标回答的 CE | 是（可只更新部分参数或适配器） |
| Preference Optimization / RL | 改善偏好、任务表现或安全性，例如 DPO、可验证奖励 | 通常是 |
| Inference | 根据上下文解码、推理时计算 | 常规推理否 |

流程不是统一配方，阶段可交叉或反复。模型调用之外的检索、工具执行与任务编排属于应用系统能力，不等于模型权重中的能力。

为什么简单的预测任务可能形成复杂能力，以及为什么仍然难以解释，详见 [模型能力与机制可解释性](model-capabilities-and-interpretability.md)。

## 7. AI 应用工程接口：参数化知识（Parametric Knowledge）、上下文（Context）、Runtime

常规推理的输出取决于训练后的参数与本次可用上下文，概念上为 $`p_\theta(\text{output}\mid\text{context})`$。

| 方法 | 主要作用 |
| --- | --- |
| Pre-training / Fine-tuning | 优化模型或适配器参数 |
| Prompt / Context Engineering | 组织指令、历史、数据等输入 |
| RAG | 检索外部知识并提供给模型 |
| Tool Calling | 生成结构化行动请求，外部运行环境执行并反馈结果 |
| Agent | 动态组织模型决策、工具执行及任务状态 |

Android 日志分析的例子：模型的训练参数可能包含 Java、Linux 等通用知识，但不能凭此知道刚发生的设备崩溃日志。只把文件路径发给模型，不代表它读到了文件。

```text
用户任务 + 工具定义 + 当前上下文
                 ↓
          模型生成工具请求
                 ↓
       Runtime 校验并实际读取文件
                 ↓
         日志结果加入下一次上下文
                 ↓
       模型分析，或继续请求 grep 等工具
```

**模型负责提出行动，Runtime 负责执行行动。** 读取失败时不能声称已经读到日志。Workflow 通常以程序控制执行路径，Agent Loop 允许模型动态选择行动，两者可组合。此为通用示意，不代表核验过 Codex 内部源码。

参数化知识不是逐条可查询的数据库；上下文是推理时信息，不代表权重改变。聊天会话和持久化任务状态也不能与模型权重混淆。

知识边界与后续专题：Tokenizer、Embedding、Logits、Softmax、Decoding 的推理链深化；Tool Calling 协议、Agent Loop 终止与错误处理；Context、Statelessness 与 State。本文只建立输入输出与工具调用的基础心智模型，不展开这些主题的完整机制。

## 8. 主动回忆：能否从问题重建原理？

先不看答案，自行解释或推导；想不起来再回对应章节。

1. 为什么 8 正 2 反的硬币似然在 0.8 最大？取 log、负号、平均分别起什么作用？（§2–3）
2. 两组参数的 Loss 相同，更新方向为何可能不同？手算 θ 从 0.5 更新到 0.62；反向传播和优化器各做什么？（§4）
3. 为什么高斯误差可以引出 MSE，类别分布可以引出 CE？何时 CE 等于单样本 NLL？（§3）
4. Token 不独立，为何序列概率仍可写成连乘？为什么相同前缀可以对应多个合理后续？（§5.1）
5. 给定 logits，怎样得到概率和目标 Token 损失？训练为何可以并行，普通生成为何有前缀依赖？（§5.2–5.3）
6. 传入新 Android 日志是否修改模型参数？模型请求工具与工具成功执行有什么区别？（§6–7）

**最后用一句话串起来：** 概率模型描述数据规律，MLE 定义估计目标，NLL/CE 将目标转为损失，梯度和优化器改变参数；推理时使用参数与当前上下文生成结果，外部应用负责将结果转化为可验证的系统行为。

## 关联知识

- [模型能力与机制可解释性](model-capabilities-and-interpretability.md)：参数优化为什么可能产生复杂能力。
- [开放权重模型、推理服务与商业竞争](open-weight-models.md)：训练好的权重如何成为部署资产。
- [Software & Systems](../knowledge-map/software.md)：工具执行、会话状态与系统可靠性。
