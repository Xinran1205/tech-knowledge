# 学完两本书，能独立设计哪两套系统

只学调查应用，按[六段主线](README.md#paths)顺读。只学平台，按[《跟着一份报告学架构》](https://xinran1205.github.io/tech-knowledge/agentflow/)的七组目录顺读。两本书各自提供需要的技术基础。两本都读，推荐先把一份报告做对，再让它在服务重启、多个执行者竞争和外部收费的条件下可靠交付。

<a id="together"></a>
## 两书合读，跟着同一项决定走

同事想知道能不能删旧库。拿到正确的判断，需要的是调查能力。假如他关掉网页再回来，发现任务重复执行、费用记了两次，那就要换一张架构图。两组问题可以用同一业务委托来推演。工程里的独立调查应用与平台问答样例分别运行，下面的连线表示学习顺序。

```mermaid
flowchart TB
    accTitle: 从一条升级建议走到一次可靠的服务交付
    accDescr: 先学习模型和工具，再到应用做证据与检索。掌握调查以后转到平台理解请求、事务和交接。两边分别推演中断，最后用陌生题目验收设计。
    A["一　模型怎么提出动作"] --> B["二　Java 调用为何受影响"]
    B --> C["三　调查如何取证并交出工作单"]
    C --> D["四　请求怎样变成持久任务"]
    D --> E["五　多个进程争用和交接时谁有权写"]
    E --> F["六　模型调用失联，业务如何恢复"]
    E --> G["六　模型调用失联，平台怎样计量和限额"]
    F --> H["七　扩展、取舍与独立设计"]
    G --> H
```

| 阶段 | 先学原理，随后看项目 | 读完独立完成 |
| --- | --- | --- |
| 一 · 模型 | 本书[生成原理](MODEL.md) → [工具调用](LOOP.md) | 画出请求、提议、执行和观察，圈出哪步能拒绝越权 |
| 二 · 证据 | 本书[任务与快照](01-task.md) → [依赖](03-dependencies.md) → [调用路径](04-calls.md) → [版本](05-versions.md) | 对同一份订单设计一例默认选择和一例显式选择，说明为何不能混评 |
| 三 · 应用 | 本书[规划](06-planning.md)顺读到[真实预评估](DIRECT.md) | 独立解释为什么先查四次存在性判断，且不能给两次取值自动开替换单 |
| 四 · 服务 | 架构书[请求与线程](https://xinran1205.github.io/tech-knowledge/agentflow/#01-report.md) → [持久化](https://xinran1205.github.io/tech-knowledge/agentflow/#03-durable.md) → [整体架构](https://xinran1205.github.io/tech-knowledge/agentflow/#SYSTEM.md) | 画浏览器、Java 服务、数据库与执行进程，逐个关掉说明丢什么 |
| 五 · 一致性 | 架构书[提交与事务](https://xinran1205.github.io/tech-knowledge/agentflow/#04-submission.md)顺读到[停止](https://xinran1205.github.io/tech-knowledge/agentflow/#09-stop.md) | 同一次异常，分别给提交者、领取者、迟到的交付者写重试规则 |
| 六 · 外部调用 | 架构书[执行进程](https://xinran1205.github.io/tech-knowledge/agentflow/#WORKER.md)读到[流式回应](https://xinran1205.github.io/tech-knowledge/agentflow/#12-stream.md) → 本书[恢复](07-recovery.md) → 架构书[并发预算](https://xinran1205.github.io/tech-knowledge/agentflow/#13-budget.md)读到[共享池](https://xinran1205.github.io/tech-knowledge/agentflow/#POOL.md) | 还原一次丢回复的付费调用，分别写下业务、授权和余额能确认什么 |
| 七 · 独立设计 | 架构书[容量](https://xinran1205.github.io/tech-knowledge/agentflow/#14-capacity.md)读到[独立评审](https://xinran1205.github.io/tech-knowledge/agentflow/#DECISION.md) → 本书[架构选择](NEXT.md)与[仓储终题](REVIEW.md) | 给 AI 一份可实施任务，附一张边界图、一个失败时序、一组反例和撤回条件 |

<a id="s1"></a>
## 每段怎样读到能自己设计

第一遍跟着数据走，图里每条箭头旁写上具体交出的东西。第二遍撤掉一个条件。例如删掉运行清单，再保留全部清单只删加载记录。两次都缺依据，但下一步找的人不同。第三遍给 AI 一条能被拒收的要求。

> 只改变部署批次，保留两份内容相同的清单。先交代哪一项判断依赖同批记录。换批后，撤回那一项，保留不依赖批次的语法发现。交回两份原稿、实际查询和仍未解决的问题。

最有效的自测是亲手想出一份“看起来都对”的错交件。只要旧版也能通过你的验收，就继续缩小缺的那个条件。

<a id="s2"></a>
## 学到哪一步再去做实验

| 想亲自验证的判断 | 纸上推导 | 选做实验 |
| --- | --- | --- |
| 同一份快照真的没换件 | [原件与授权](02-evidence.md) | [改动一个字节](LAB.md#reject) |
| 版本条件如何约束一条建议 | [行为和重载](05-versions.md) | [换错一处相同名字的依据](LAB.md#reader-audit) |
| 看不到一段原文，究竟丢在哪里 | [检索与上下文](RETRIEVAL.md) | [缩小窗口](LAB.md#window) |
| 目标入选后仍可能没有查到 | [定位漏查](CHOICE.md) | [减一次工具额度](LAB.md#entry-check) |
| 谁能发现共同漏查 | [比较两份交付](01-task.md#paired) | [独立复核](LAB.md#feedback) |
| 一位维护者怎样拿到能评审的结果 | [真实项目流程](DIRECT.md) | [离线合成项目全程](LAB.md#local-review) |

<a id="s3"></a>
## 两本书怎样避免重复学

在本书里，模型响应能不能用于下一步，取决于动作是否获准、原件是否适用。架构书接过同一次响应，研究连接断了如何判断完整性、用量归哪次尝试、哪个结果可采纳。遇到同一个词，先看正在验收哪个承诺。理解这一层以后，可以按需查阅另一侧的推导。

<a id="s4"></a>
## 合上书以后，交一张能推翻设计的评审单

业务组只提供一份过期清单，执行者在收取付费结果前失联。先分开写两句，“我依据什么允许安排升级”和“我依据什么允许继续执行”。把其中一份凭据换成昨天的版本。若两项承诺仍然同时自动通过，找出是谁给过期材料赋予了今天的权力。

从这里开始读[模型如何生成一个回答](MODEL.md)。
