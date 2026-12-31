# 2026-12-24｜小店促销，从容量规划到下单超时与连接池排障

Day 01 · 第一阶段 · 云计算与云原生 · [C01 云计算卖的是什么](../../../../LEARNING-PLAN.md#c01) · [C02 案例引入](../../../../LEARNING-PLAN.md#c02) · 有效学习时长未知

## 内容索引

**连接池专项**　[先自测第 6–9 题](#recall) · [串起连接数、持有时间与调优](#pool-review) · [查看两份实验源码](#pool-spring)

- [促销要用十台机器，为什么只需临时加九台？怎样确认扩容生效？](#order-capacity)
- [应用实例加倍，为什么完成的订单数没变？](#order-write-limit)
- [算价服务从 4 核升到 8 核，为什么最后一笔仍要等 320 毫秒？](#pricing-workers)
- [申请第二台机器失败，为什么顾客还能下单？](#control-data-planes)
- [订单系统上线，IaaS、PaaS 和 SaaS 各管到哪一步？](#cloud-service-models)
- [小店什么时候需要混合云？](#cloud-deployment)
- [浏览器能加载商品图，为什么下单却超时？](#order-timeout)
- [连接池的 20 个连接连到哪里，第 21 个请求会怎样？](#jdbc-pool)
- [500 单每秒，连接池到底开多大？](#pool-budget)
- [SQL 都很快，第五个请求为什么超时？](#pool-incidents)
- [4 个线程、4 条连接，为什么会一起等第二条？附两个 Java 实验](#pool-spring)
- [多个实例都有本地池，为什么还用数据库代理？](#pool-proxies)

<a name="recall"></a>
## 主动回忆

1. 一个月按 30 天算。订单服务平时每秒收到 50 次请求，促销的 3 天每秒收到 500 次。单台在延迟达标时能处理 50 次/秒。假设分流均匀、下游充足、切换瞬时且不留冗余。全月保持峰值与按需增减各用多少台时？差额来自哪段时间？要判断自购和租用谁更划算，还缺什么信息？[核对](#order-capacity)
2. 每秒到达 500 笔下单请求，单台应用能处理 50 笔/秒，每笔必须成功写库一次。共享数据库每秒稳定完成 300 次写入。应用从 10 台增至 20 台，每秒最多能完成多少笔订单？从零积压开始，忽略超时、拒绝和重试，30 秒后积压多少笔？增加两台只读副本能否直接分担写入？[核对](#order-write-limit)
3. 16 个算价请求同时到达，每个独占一核计算 80 毫秒，无其他开销。原机器 4 核，算价线程池固定 4 个线程。只把机器升级到 8 核，或改用两台原规格机器均分请求，各自最后一笔何时完成？哪项观测能帮你判断新增的核有没有用上？[核对](#pricing-workers)
4. 小店已有一台健康的订单服务 A。创建 B 的管理接口报错，负载均衡器保有指向 A 的有效配置。为什么顾客可能继续下单？如果 B 已经开机但始终接不到请求，应检查哪两处？[核对](#control-data-planes)
5. 商品图命中 CDN 缓存，35 ms 返回 200。另一笔下单请求在第 16 ms 开始借数据库连接，浏览器在第 1,500 ms 超时，应用在第 2,016 ms 报借连接超时。能确认哪一步在等待？图片成功、浏览器超时各自不能证明什么？[核对](#order-timeout)
6. 一台 Java 应用的连接池上限为 20，已建 20 条连接且都已借出。此时只有 3 条 SQL 在执行。新的请求来借连接能立即拿到吗？之前借走的连接怎样才能再次被使用？[核对](#jdbc-pool)
7. 每秒完成 500 次借用，99% 持有 20 ms，1% 持有 2,020 ms。平均有多少条连接被借出？服务分到 120 条直连额度，平日 10 个实例，发布时最多 12 个，每实例一个等大的池。单池能配多大？怎样验证？[核对](#pool-budget)
8. 4 个外层事务各持有同一池中的 1 条连接，池上限 4。内层调用从 REQUIRED 改成 REQUIRES_NEW，为什么可能全部等待？多开 1 条在哪些条件下能推进，直接改回去又有什么风险？[核对](#pool-spring)
9. 连接池已满、借连接超时，但数据库 CPU 低。如何用应用和数据库两边的证据区分远程调用、锁等待和连接泄漏？如果接入代理，还应看什么？[核对排障](#pool-incidents) · [核对代理](#pool-proxies)

<a name="order-capacity"></a>
## 订单服务的常驻容量和临时容量

小店的 Spring Boot 订单服务已能在开发机运行。两周后有一场三天促销。按[课堂案例](../../../../lessons/cloud-shop.md#capacity)的假设，先只考虑应用层，忽略冗余和共享瓶颈。

| 时段 | 下单请求量 | 单台满足延迟要求的处理能力 | 最少就绪台数 |
| --- | ---: | ---: | ---: |
| 平时 | 50 次/秒 | 50 次/秒 | 1 |
| 促销 | 500 次/秒 | 50 次/秒 | 10 |

**交付时间也影响选型。** 自购要等设备到货，安排机柜、电力和网络，装系统、JDK 并部署应用。托管到 IDC 可以把场地、供电和制冷交给机房，团队仍需安排服务器采购和应用交付。若两周内能拿到所需配额，可考虑从云平台的资源池按需租用虚拟机，选择规格、系统镜像和网络，再部署同一个应用。

**从开机到接单。** 负载均衡器把请求分给已就绪的应用。假设 9:59 有 10 台机器运行，其中 3 台还在启动 Spring Boot，只有 7 台通过就绪检查，此时应用层每秒只能稳定处理约 350 次。应提前启动，核对入口实际可用的副本数并压测。活动后，等流量回落，先停止给临时副本分配新请求，等在途请求完成，再释放 9 台实例。

**把台数乘以占用时间。** 一台同规格实例使用一小时计一台时。为单独看弹性的影响，先忽略启动和收尾时间。

| 策略 | 计算 | 全月用量 |
| --- | --- | ---: |
| 全月维持峰值 | 10 × 30 × 24 | 7,200 台时 |
| 按需增减 | 1 × 30 × 24 + 9 × 3 × 24 | 1,368 台时 |

促销期间两种方案都要 10 台。差额全部来自平时的 27 天，合计 9 × 27 × 24 = **5,832 台时**。即使全在云上，整月保留十台也用不到这部分弹性收益。若每台时计 1 个成本单位，两种策略的应用计算费用相差 5,832 个单位。真实选型还要比较设备折旧与复用、机房和维护人力、云上单价、磁盘与网络等费用。

平台把物理设备组织为资源池，按申请分配隔离的计算资源，计量使用量，并在实例释放后回收资源。小店利用这种弹性缩短了额外九台机器的占用时间。

<a name="order-write-limit"></a>
## 应用实例加倍，为什么完成的订单数没变？

现在撤掉“数据库性能充足”的假设。入口能把请求分给不同的 Spring Boot 实例，但每笔订单都要等同一个数据库写入成功才算完成。用每秒能完成的订单数统一各环节的单位。

| 应用实例 | 应用处理能力 | 共享数据库写入能力 | 每秒最多完成 |
| --- | ---: | ---: | ---: |
| 10 台 | 500 笔/秒 | 300 笔/秒 | 300 笔 |
| 20 台 | 1,000 笔/秒 | 300 笔/秒 | 300 笔 |

假设从零积压开始，数据库持续以每秒 300 笔写入，忽略超时、拒绝和重试。30 秒内到达 15,000 笔，完成 9,000 笔，约 **6,000 笔未完成**。这个差额反映整条链路的积压，单凭算式无法确定请求等在哪里。

“数据库没有横向扩展”是对部署方式的猜测。判断瓶颈要看承接订单写入的总能力。假如单库能写 600 笔/秒，就能覆盖当前写入量。反过来，主库写入能力仍为 300 笔/秒时，加两台只读副本也无法直接分担订单写入。评估横向扩展时，先追踪哪些请求实际能分给新增节点。

<a name="pricing-workers"></a>
## 算价服务从 4 核升到 8 核，为什么最后一笔仍要等 320 毫秒？

单独观察订单提交前的优惠算价。16 个独立请求同时到达，每笔由一个线程独占一核计算 80 毫秒。每个实例有独立的固定线程池和先到先服务队列，忽略网络、调度和其他开销。以下是本地 Python 排队模拟的结果，未对真实 Java 服务压测。

| 方案 | 每台算价线程数 | 各台收到的请求数 | 最后一笔完成时间 |
| --- | ---: | ---: | ---: |
| 1 台 4 核 | 4 | 16 | 320 ms |
| 纵向升到 1 台 8 核 | 4 | 16 | 320 ms |
| 1 台 8 核并调整线程池 | 8 | 16 | 160 ms |
| 横向扩到 2 台 4 核，均分 | 4 | 8 + 8 | 160 ms |
| 同样两台，分流不均 | 4 | 12 + 4 | 240 ms |

前两行每轮都只有 4 个线程能接活，最后一批先等 3 × 80 = 240 毫秒，再算 80 毫秒。第三、四行每轮能完成 8 笔。第五行较忙的机器独自处理 12 笔，要跑 3 轮。整个过程中每笔实际计算始终是 80 毫秒，变化来自排队时间。

选型前先分开测排队时间和执行时间。纵向扩展（Scale Up）时对照活跃线程、排队任务数与 CPU 利用率。横向扩展（Scale Out）时还要看每台实例收到的请求量。若单笔独占一核计算就要 80 毫秒，目标却是 50 毫秒，需重新检查算价逻辑、单核性能或单笔任务能否并行。

<a name="control-data-planes"></a>
## 申请第二台机器失败，为什么顾客还能下单？

沿用小店订单服务。假设启动脚本会在新虚拟机上部署应用，团队另有流程负责把就绪的实例接入负载均衡。图中虚线表示管理和配置动作，实线表示当前一笔订单的请求路径。B 尚未接入。

```mermaid
flowchart TD
    O["运维人员"] -.->|"申请 B"| C["云平台管理 API 与调度器"]
    C -.->|"选择宿主机并启动虚拟机"| B["候选实例 B"]
    B -.->|"应用就绪后由部署流程申请接入"| M["负载均衡配置服务"]
    M -.->|"下发后端列表"| L["负载均衡器 · 当前只有 A"]
    U["顾客"] -->|"提交订单"| L
    L -->|"按已生效的规则转发"| A["订单服务 A"]
    A -->|"保存订单"| D[("订单库")]
```

- **控制面（Control Plane）** 管理资源和配置。创建 B 涉及检查权限与配额、选择宿主机、配置网络和磁盘。把 B 注册到入口并下发新规则也是管理动作。
- **数据面（Data Plane）** 使用已生效的配置提供服务。入口收到订单后用本地后端列表选出 A，现有网络负责传输，A 运行应用并写入订单。每笔订单都无需重新申请机器。

判断某次故障会不会立即影响顾客，可以沿一次请求检查它必须同步等哪些响应。只要当前配置仍然有效，入口、A 和订单库健康，管理接口暂时失效时仍可下单。若入口每次都必须实时查询故障中的管理接口才转发，这条依赖就会把故障带到顾客面前。

**课堂推演。** A 每秒能处理 50 笔，现在每秒到达 30 笔。若 B 未能接入，到达量升至每秒 80 笔，假设从零积压开始、持续满载且忽略超时、拒绝和重试，30 秒就会多出 (80 − 50) × 30 = 900 笔未完成的请求。排查时先查 B 上的应用是否就绪，再查入口实际生效的健康后端列表和发给 B 的请求量。已知大促时间时可提前扩容，用实际分流验证。

**真实案例。** 2021-12-07，AWS 北弗吉尼亚区域的部分 EC2 管理 API 错误率和延迟升高，已有 EC2 实例与负载均衡器保持运行，向现有负载均衡器注册新实例出现延误。依赖其他受影响服务的应用仍可能出错。见 [AWS 事件复盘（2021-12-10）](https://aws.amazon.com/message/12721/)。将维持现有服务所需的配置保留在本地，是实现静态稳定性（Static Stability）的一种方法，见 [AWS 架构说明（2019-12-05）](https://aws.amazon.com/builders-library/static-stability-using-availability-zones/)。两份材料均于 2026-12-24 核对。

<a name="cloud-service-models"></a>
## 订单系统上线，IaaS、PaaS 和 SaaS 各管到哪一步？

| 模式 | 厂商提供 | 小店负责 |
| --- | --- | --- |
| IaaS 基础设施即服务 | 云主机、存储和网络 | 管操作系统、安装 JDK、部署和维护订单服务 |
| PaaS 平台即服务 | 托管应用运行环境 | 开发订单逻辑，提交平台支持的应用包和配置 |
| SaaS 软件即服务 | 可直接使用的订单系统 | 配置商品、店员权限和业务规则，管理数据 |

<a name="cloud-deployment"></a>
## 小店什么时候需要混合云？

服务模式描述谁负责维护哪一层。部署模式看云资源供谁使用、怎样组合。公有云面向不同客户提供服务，私有云专供一个组织使用。公有云上的数据库也可以只允许内网访问。

两周后促销，若现有 Spring Boot 程序兼容托管平台、配额和压测都过关，可优先用公有云 PaaS。平台管运行环境，小店管代码、数据和扩容策略。若库存系统必须留在公司私有云，而订单服务继续部署在公有云，两边互联协作，就形成了混合云。此时要把跨云调用的延迟和断线纳入下单测试。

<a name="order-timeout"></a>
## 浏览器能加载商品图，为什么下单却超时？

同一页面会发出多次独立请求。浏览器需要时向 DNS 查询域名对应的地址，再与相应入口建立连接。下图省略握手、响应和其他依赖。虚线表示解析结果。

```mermaid
flowchart LR
    B["浏览器"] -->|"查地址"| D["DNS"]
    D -.->|"返回地址"| B
    B -->|"GET 商品图"| E["CDN 边缘节点"]
    E -->|"缓存未命中时回源"| O["对象存储"]
    B -->|"POST /orders"| L["订单入口"]
    L -->|"转发"| J["Java 订单服务"]
    J -->|"拿到连接后才执行 SQL"| DB[("订单库")]
```

[课堂模拟记录](../../../../lessons/cloud-shop.md#request)中 P1、O1 是两个请求编号，时间从各自发起时算起。P1 在 35 ms 返回 HTTP 200，CDN 缓存命中，直接返回图片。这次没有回源，也没有访问订单服务。

| O1 相对时间 | 观察到的事件 |
| ---: | --- |
| 12 ms | 入口将订单转给 orders-2 |
| 16 ms | orders-2 开始从应用内的连接池借连接 |
| 1,500 ms | 浏览器端停止等待 |
| 2,016 ms | orders-2 报获取连接超时 |

连接池保存一批可复用的数据库连接。这次借连接等了 2,000 ms，浏览器比服务端报错早 516 ms 放弃等待。该次借用未成功，不能把这两秒算成订单 SQL 的执行时间。仅凭浏览器超时也无法判定订单是否已提交，须按业务订单号查提交记录。

下一步按同一时间窗对照池中已借出的连接数、等候线程数和连接占用时长，再看数据库活跃查询。别的请求长期占用连接、借出后未归还或并发突增都可能出现类似现象。

<a name="jdbc-pool"></a>
## 连接池的 20 个连接连到哪里，第 21 个请求会怎样？

订单服务通过 JDBC 和数据库通信。一条物理连接对应应用和数据库之间建立好的一次会话，可以先后执行多条 SQL。应用进程里的连接池负责管理这些连接，让不同请求轮流复用，减少反复建立连接、认证和断开的开销。浏览器连接到网站，数据库连接则由后端应用借用。

以 HikariCP 为例，`maximumPoolSize = 20` 限制这个池的连接总量，包含已借出和空闲的连接。这个配置本身不能证明此刻已建 20 条，更不能推出每秒只能处理 20 单。

假设已经建好 20 条，每个下单请求借一条，只有第 21 个请求在等。

| 事件 | 已借出 | 空闲 | 等待 |
| --- | ---: | ---: | ---: |
| 前 20 个请求都借到了连接 | 20 | 0 | 0 |
| 第 21 个请求开始借连接 | 20 | 0 | 1 |
| 40 ms 后第 7 个请求归还，连接交给第 21 个请求 | 20 | 0 | 0 |

手动使用池化 JDBC 时可以用以下 Java 示意代码。退出 try 块时会调用 `close()`，结束本次借用。可复用的底层连接会回到池里。

```java
try (Connection conn = dataSource.getConnection()) {
    saveOrder(conn, order);
}
```

已借出的连接即使暂时没有执行 SQL，也可能仍由原请求持有。若借用超时前始终没有连接可用，线程会在 `getConnection()` 处收到异常。前一节 O1 的 2 秒发生在这里。日志定位了等待位置，20 是解释机制用的假设值。

核对于 2026-12-24。参见 [Java SE 21 池化连接说明](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/javax/sql/PooledConnection.html) 和 [HikariCP 配置说明](https://github.com/brettwooldridge/HikariCP#configuration-knobs-baby)。

<a name="pool-budget"></a>
## 500 单每秒，连接池到底开多大？

### 先给并发和吞吐量标单位

按普通阻塞 JDBC、一次借用独占一条连接讨论。一个连接可以给很多请求**先后**复用。平均持有 20 ms，连续工作且没有额外开销时，一条连接每秒约能完成 50 次借还。同一时刻仍然只有一位借用者。一个请求也可能先后借多次，或者用同一条连接执行多条 SQL。

应用线程负责跑代码，数据库连接提供访问数据库的会话，数据库还有自己的执行资源。三者各有上限。常规 MySQL 连接处理模型会为每条已连接的客户端会话安排线程，线程池插件可改变这一模型。Java 虚拟线程能降低大量任务等待的成本，数据库容量仍需单独核算。参见 [MySQL 8.4 连接处理](https://dev.mysql.com/doc/refman/8.4/en/connection-interfaces.html)、[Java 21 虚拟线程与并发限制](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html) 和 [pgJDBC 多线程说明](https://jdbc.postgresql.org/documentation/thread/)。

### 需求从业务算，预算从目标数据库算

稳定时间窗内用 [Little 定律](https://web.mit.edu/2.810/www/files/lectures/lec12-time-analysis-2019.pdf#page=24) 估算平均占用。以成功借到连接为起点，归还为终点。池外等待单列。若每笔订单多次借用，按实际借用率统计，或把一单中每次的持有时间相加。

```text
平均已借出连接数 ≈ 每秒成功借用次数 × 平均持有秒数
```

课堂假设为 500 单/秒，每单借一次，10 个应用实例均分，连接同一个主库。假设数据库能支撑相应吞吐，先用目标流量估算所需的并发。持续过载时不能拿未完成的入口流量当成功借用率。

| 每次持有 | 全服务平均占用 | 单实例平均占用 |
| --- | ---: | ---: |
| 20 ms | 10 | 1 |
| 40 ms | 20 | 2 |
| 200 ms | 100 | 10 |

如果 99% 的请求持有 20 ms，另 1% 持有 2,020 ms，均值为 40 ms。这 1% 的慢请求贡献了约一半的占用。持有期间可能包含 SQL、锁等待、结果读取、提交和应用等待远程响应的时间。优化索引能否缓解池耗尽，要看它能缩短其中哪一段。

**从数据库反推上限。** 假设同一数据库经压测和运维评估可分配 180 条直连，其他服务占 40 条，再留 20 条余量。这个数是案例输入，不等于数据库的硬上限。订单服务可分配 120 条，滚动发布期间最多同时存在 12 个实例，每实例一个池，单池上限为 (180 − 40 − 20) ÷ 12 = 10。每池 20 的配置会允许 240 条，实际连接数取决于建连和流量。

**把范围变成压测计划。** 可在 4、6、8、10 之间做对照，保持请求分布、数据集和目标速率一致，再加突发、分流倾斜、滚动发布和故障切换。比较成功吞吐、借连接等待、端到端 P99、超时率及数据库锁与 CPU，选满足延迟和故障余量要求的较小值。若需求已经撞到上限，先减持有时间、隔离慢任务或重新分配容量。不能按每台应用的线程数重复分配整库预算。[HikariCP 容量指导](https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing)里的核数公式仅供选择起测点。

<a name="pool-incidents"></a>
## SQL 都很快，第五个请求为什么超时？

### 本地对照实验

2026-12-24，JDK 21.0.11、HikariCP 5.0.1、H2 2.4.240 内存库、SLF4J API 2.0.13。固定 4 条连接，借用超时 500 ms。前 4 个线程各执行一次 `SELECT 1`，随后用闩锁模拟等待外部服务。第 5 个请求结束之后才放行外部等待。三轮均得到相同的成功与超时分布，耗时为本地观测范围。

| 唯一改动 | 第 5 个请求进来前已借出 | 约 100 ms 后等待数 | 第 5 个请求 |
| --- | ---: | ---: | --- |
| 等外部服务，随后还连接 | 4 | 1 | 3/3 超时，约 505–507 ms |
| 先还连接，再等外部服务 | 0 | 0 | 3/3 成功，借用约 0.009–0.012 ms |

两组前 4 次 SQL 均在 0.4 ms 内完成。实验说明仅凭持有方式就能制造排队，不能据此推断生产库吞吐量。这里执行无副作用的查询，实际拆事务前必须保留业务原子性。比如先取报价，写订单时用报价版本和有效期校验，失败时重新确认。涉及外部扣款要设计幂等键、状态核对和失败恢复。

### 从报错定位到持有者

1. 看应用实例和具体数据源，区分获取连接、执行 SQL、提交、等待外部接口的耗时。不要只看集群平均数。
2. 按时间对齐池的 active、idle、pending、max、acquire、usage、timeout。active 是已借出，pending 是等待借用，acquire 是借连接耗时，usage 是持有时间。HikariCP 5.0.1 在回收时记 usage，未归还的长时间占用可能还没有进入该统计。
3. 核对数据库端活跃查询、锁等待、长事务、CPU、I/O 和新建连接错误。结合线程栈、链路追踪确定谁拿着连接、正在做什么。
4. 先约束重试和非核心流量，保留现场，按证据修复。用相同流量复测等待、业务成功率和数据库压力。

| 同一时间窗的观测 | 优先验证 | 下一步 |
| --- | --- | --- |
| active 到顶、pending 上涨，数据库忙或锁等待多 | 慢 SQL、扫描放大、热点行等待 | 对照执行计划、扫描行数、阻塞事务，先保护数据库 |
| active 到顶、数据库清闲、线程在等 HTTP | 持有连接期间等待下游 | 量出查库结束到归还之间的空档，收窄事务范围 |
| 流量已回落，已借出连接仍不降 | 未归还、卡住的调用或长事务 | 查借用栈和事务年龄，核对异常路径。泄漏告警只能说明借用过久 |
| 池内总数低于上限，借用仍超时 | 新连接建立困难 | 看数据库拒绝原因、网络、认证、连接总量和建连耗时 |
| 仅一个实例在排队 | 请求倾斜或该进程异常 | 按实例核对请求量、连接池和线程栈 |

MySQL 8.4 诊断示意，课堂未连接实际 MySQL。第一条看全库连接，第二条看长事务，第三条看当前 InnoDB 锁等待。应用池已借出量与全库连接量口径不同。

```sql
SHOW GLOBAL STATUS WHERE Variable_name IN
    ('Threads_connected', 'Threads_running', 'Max_used_connections');
SELECT trx_mysql_thread_id, trx_started, trx_state
FROM information_schema.innodb_trx ORDER BY trx_started LIMIT 10;
SELECT waiting_pid, blocking_pid, wait_age_secs
FROM sys.innodb_lock_waits ORDER BY wait_age_secs DESC LIMIT 10;
```

### 参数速查

| 参数或期限 | 控制哪一步 |
| --- | --- |
| maximumPoolSize / minimumIdle | 池总量上限与希望保留的空闲连接数 |
| connectionTimeout | 调用方愿意等多久才能从池中拿到连接 |
| 建连超时 / JDBC 查询超时 / 网络读超时 | 建立新物理连接、执行语句、等网络数据，是不同阶段，要分别核对驱动 |
| maxLifetime / idleTimeout / keepaliveTime | 生命周期、富余空闲连接回收、空闲连接探活。已借出的连接不会因达到生命周期立即被抢回 |
| leakDetectionThreshold | 连接借出超过阈值时记录疑似泄漏，仍需定位原因 |

回到 O1，浏览器等 1.5 秒，池里却允许等 2 秒。应从请求剩余期限给排队、执行与回包分配时间，防止调用方已退出而服务端还在积压。不要收到超时就无条件重放写请求。

参数和指标可查 [HikariCP 5.0.1 参数](https://github.com/brettwooldridge/HikariCP/blob/HikariCP-5.0.1/README.md)、[Micrometer 指标名](https://github.com/brettwooldridge/HikariCP/blob/HikariCP-5.0.1/src/main/java/com/zaxxer/hikari/metrics/micrometer/MicrometerMetricsTracker.java)、[HikariPool 回收逻辑](https://github.com/brettwooldridge/HikariCP/blob/HikariCP-5.0.1/src/main/java/com/zaxxer/hikari/pool/HikariPool.java)、[JDBC Statement](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Statement.html)、[MySQL 8.4 锁等待视图](https://dev.mysql.com/doc/refman/8.4/en/sys-innodb-lock-waits.html)。

<a name="pool-spring"></a>
## 4 个线程、4 条连接，为什么会一起等第二条？

例子中外层写订单，内层要单独记录审计。假设使用同一个 DataSource 和 Spring JDBC 事务管理器，调用确实经过事务拦截或 TransactionTemplate，外层已借到连接。方法上有注解也要核实事务是否真的生效。

| 传播方式 | 内层怎样执行 | 影响 |
| --- | --- | --- |
| REQUIRED | 加入当前物理事务 | 沿用同一连接，提交和回滚受共同事务约束 |
| REQUIRES_NEW | 暂停外层，独立开启事务 | 外层仍持有连接，内层需要再借一条，可以独立提交或回滚 |

**本机实测。** 上述实验环境加上 Spring JDBC 6.1.6。4 个外层事务各执行 `SELECT SESSION_ID()` 后等待统一放行，内层取会话号核对连接是否复用。每种组合运行 3 轮，下表为每轮观测。确认的是同一数据源上的事务资源争用，未模拟订单行锁。

| 内层 | 池上限 | 约 100 ms 后等连接的线程 | 每轮成功 |
| --- | ---: | ---: | ---: |
| REQUIRED | 4 | 0 | 4/4 |
| REQUIRES_NEW | 4 | 4 | 0/4 |
| REQUIRES_NEW | 5 | 0 | 4/4 |

4 条连接时，外层要等内层结束才释放，内层又拿不到连接。这里借用超时会打破等待，实际失败数受调度时序影响。第 5 条连接在此例中能让一个内层先完成并归还，其他内层随后可以推进。若内层等待外层持有的行锁，单纯多一条连接无济于事。

工程上先确认内层是否必须独立提交。需要独立提交时，校核峰值并发、限制同时进入的外层事务数，或重新设计审计落库流程。把 REQUIRES_NEW 直接改为 REQUIRED 会改变回滚语义。参见 [Spring 事务传播](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html) 与 [Spring JDBC 6.1.6 事务管理器](https://docs.spring.io/spring-framework/docs/6.1.6/javadoc-api/org/springframework/jdbc/datasource/DataSourceTransactionManager.html)。

### 两个实验的完整源码

可在本机 JDK 21 下运行。两个实验都只连接进程内的 H2。第一份用 HikariCP 5.0.1、H2 2.4.240 和 slf4j-api 2.0.13。第二份还使用 Spring JDBC、TX、Beans、Core、JCL 6.1.6。将所需 JAR 放在实验目录的 lib 下，分别执行 `java -cp "lib/*" PoolLab.java` 和 `java -cp "lib/*" TxPoolLab.java`。先前的记录来自编译后运行，日志无 SLF4J provider 时不影响标准输出。

<details>
<summary>PoolLab.java · 先还连接还是先等下游</summary>

```java
import com.zaxxer.hikari.*;
import java.sql.*;
import java.util.concurrent.*;

public class PoolLab {
    static long query(Connection c) throws SQLException {
        long start = System.nanoTime();
        try (Statement s = c.createStatement(); ResultSet r = s.executeQuery("SELECT 1")) {
            if (!r.next() || r.getInt(1) != 1) throw new SQLException("Unexpected result");
        }
        return System.nanoTime() - start;
    }

    static void test(boolean hold) throws Exception {
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl("jdbc:h2:mem:shop");
        config.setMaximumPoolSize(4);
        config.setConnectionTimeout(500);
        try (var ds = new HikariDataSource(config);
             var workers = Executors.newFixedThreadPool(5)) {
            for (int i = 0; i < 8; i++) {
                try (var c = ds.getConnection()) { query(c); }
            }
            var ready = new CountDownLatch(4);
            var downstream = new CountDownLatch(1);
            var calls = new java.util.ArrayList<Future<Long>>();
            try {
                for (int i = 0; i < 4; i++) {
                    calls.add(workers.submit(() -> {
                        long sqlNanos;
                        try (var c = ds.getConnection()) {
                            sqlNanos = query(c);
                            if (hold) {
                                ready.countDown();
                                downstream.await();
                            }
                        }
                        if (!hold) {
                            ready.countDown();
                            downstream.await();
                        }
                        return sqlNanos;
                    }));
                }
                if (!ready.await(5, TimeUnit.SECONDS)) throw new IllegalStateException();
                var mx = ds.getHikariPoolMXBean();
                int active = mx.getActiveConnections();
                var fifth = workers.submit(() -> {
                    long start = System.nanoTime();
                    try (var c = ds.getConnection()) {
                        long wait = System.nanoTime() - start;
                        query(c);
                        return "acquired in " + (wait / 1e6) + " ms, SQL OK";
                    } catch (SQLTransientConnectionException e) {
                        return "timeout after " + (System.nanoTime() - start) / 1e6 + " ms: " + e.getMessage();
                    }
                });
                Thread.sleep(100);
                System.out.printf("hold=%s activeBefore=%d waitingAt100ms=%d fifth=%s%n",
                    hold, active, mx.getThreadsAwaitingConnection(), fifth.get(3, TimeUnit.SECONDS));
            } finally { downstream.countDown(); }
            long maxSql = 0;
            for (var f : calls) maxSql = Math.max(maxSql, f.get());
            System.out.printf("max SQL over first four=%.3f ms%n", maxSql / 1e6);
        }
    }

    public static void main(String[] args) throws Exception {
        test(true);
        test(false);
    }
}
```

</details>

<details>
<summary>TxPoolLab.java · 独立事务需要的第二条连接</summary>

```java
import com.zaxxer.hikari.*;
import java.util.ArrayList;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.*;
import org.springframework.transaction.support.TransactionTemplate;

public class TxPoolLab {
    static void test(int size, boolean independent) throws Exception {
        var cfg = new HikariConfig();
        cfg.setJdbcUrl("jdbc:h2:mem:nested");
        cfg.setMaximumPoolSize(size);
        cfg.setConnectionTimeout(500);
        try (var ds = new HikariDataSource(cfg);
             var threads = Executors.newFixedThreadPool(4)) {
            var jdbc = new JdbcTemplate(ds);
            var tm = new DataSourceTransactionManager(ds);
            var outer = new TransactionTemplate(tm);
            var inner = new TransactionTemplate(tm);
            if (independent) inner.setPropagationBehavior(
                TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            var ready = new CountDownLatch(4);
            var go = new CountDownLatch(1);
            var successes = new AtomicInteger();
            var failures = new AtomicInteger();
            var jobs = new ArrayList<Future<?>>();
            for (int i = 0; i < 4; i++) {
                jobs.add(threads.submit(() -> {
                    try {
                        outer.executeWithoutResult(a -> {
                            long id1 = jdbc.queryForObject("SELECT SESSION_ID()", Long.class);
                            ready.countDown();
                            try { if (!go.await(5, TimeUnit.SECONDS)) throw new IllegalStateException(); }
                            catch (InterruptedException e) { throw new IllegalStateException(e); }
                            inner.executeWithoutResult(b -> {
                                long id2 = jdbc.queryForObject("SELECT SESSION_ID()", Long.class);
                                if (independent == (id1 == id2)) throw new AssertionError();
                            });
                        });
                        successes.incrementAndGet();
                    } catch (CannotCreateTransactionException e) {
                        if (!(e.getCause() instanceof java.sql.SQLTransientConnectionException)) throw e;
                        failures.incrementAndGet();
                    }
                }));
            }
            if (!ready.await(5, TimeUnit.SECONDS)) throw new IllegalStateException();
            go.countDown();
            Thread.sleep(100);
            int waiting = ds.getHikariPoolMXBean().getThreadsAwaitingConnection();
            for (var job : jobs) job.get(4, TimeUnit.SECONDS);
            System.out.printf("%s pool=%d waitingAt100ms=%d ok=%d acquireFailures=%d%n",
                independent ? "REQUIRES_NEW" : "REQUIRED", size, waiting, successes.get(), failures.get());
        }
    }
    public static void main(String[] args) throws Exception {
        test(4, false);
        test(4, true);
        test(5, true);
    }
}
```

</details>

<a name="pool-proxies"></a>
## 多个实例都有本地池，为什么还用数据库代理？

直连时，每个实例各自维护 HikariCP，不能把自己的空闲连接交给另一台机器。若使用支持事务级复用的代理，Java 借到的是通往代理的连接，代理可以在事务结束后把可复用的后端连接交给其他客户端。还要分别看应用池等待、代理等待和数据库实际执行。

```mermaid
flowchart LR
    A["应用 A 的本地池"] --> P["数据库代理"]
    B["应用 B 的本地池"] --> P
    P -->|"可复用的后端连接"| D[("数据库")]
```

如果所有事务都在同时持有后端连接，代理只能让额外工作排队或失败。会话包含临时表等私有状态时，还要确认切换会话是否安全。以下材料核对于 2026-12-24，各自适用的引擎和复用规则不同。

| 公开材料 | 可用于解释的工程问题 |
| --- | --- |
| [OpenAI，2026-01-22](https://openai.com/index/scaling-postgresql/) | 连接风暴曾耗尽连接。团队引入 PgBouncer 并在多层限制流量。其基准中平均建连时间从 50 ms 降到 5 ms，指标只描述建连阶段。 |
| [Cloudflare，2026-10-14](https://blog.cloudflare.com/hyperdrive-mysql/) | 在其 MySQL 环境中，重置连接会把字符集切回服务端默认值，团队在重置后重新设定 utf8mb4。复用必须确保下一次借用的会话状态正确。 |
| [AWS，2026-11-13，原因](https://aws.amazon.com/blogs/database/improve-rds-proxy-multiplexing-for-postgresql-part-1-common-causes/) 与 [监控](https://aws.amazon.com/blogs/database/improve-rds-proxy-multiplexing-for-postgresql-part-2-diagnose-and-monitor/) | RDS Proxy for PostgreSQL 的会话绑定、连接分散在互不复用的小池中、长时间未提交的事务，都会减少复用。排查时对照前后端连接、绑定量和事务占用量。 |
| [阿里云 PolarDB MySQL 版，产品文档](https://help.aliyun.com/zh/polardb/polardb-for-mysql/user-guide/connection-pools) | 事务级代理允许复用后端连接。创建临时表、修改用户变量等操作可能让连接保持绑定。具体限制按产品和版本核实。 |

### 面试时如何组织回答

先说并发限制在哪一层，再按目标流量和平均持有时间算需求，按最坏实例数算预算。给出准备用什么指标验证、如何区分等待发生在获取连接之前还是数据库执行期间，以及什么证据能让你改变方案。以上题目由课堂场景提炼，不代表任何公司的内部题库。

<a name="pool-review"></a>
## 连接池专项复习｜从一笔订单到一套调优方案

先做[主动回忆第 6–9 题](#recall)，每次只看一题。卡住时查下面的原例。第 5 题用于接回浏览器超时。

| 要讲清的问题 | 核对位置 |
| --- | --- |
| 在线人数、Tomcat 线程、数据库连接和正在执行的 SQL 分别怎么算？ | [Day 02 一分钟回顾](../2026-12-25/README.md#quick-review) |
| 线程拿到什么？第 21 个请求等在哪里？ | [连接借用和归还](#jdbc-pool) |
| 平时需要多少条？发布时最多能配多少条？ | [Little 定律和滚动发布预算](#pool-budget) |
| SQL 快，拿连接慢，先查谁？ | [故障判断表、指标和诊断 SQL](#pool-incidents) |
| 一个线程为什么要借第二条连接？ | [Spring 事务传播与两个 Java 实验](#pool-spring) |
| 加了代理为什么数据库连接数还高？ | [代理复用和公开案例](#pool-proxies) |

### 先在一笔订单上标出三段时间

| 计时范围 | 起点和终点 | 容易漏掉的事实 |
| --- | --- | --- |
| 获取连接 | 调用 `getConnection()` 到成功返回，失败单独计数 | O1 等了 2 秒就失败了，这段时间不能算成 SQL 执行时间 |
| 持有连接 | 借到连接到归还 | SQL、等锁、提交和未归还时的远程调用都可能占用连接 |
| 客户端等待 | 浏览器发起请求到收到响应或放弃 | 浏览器先超时，服务端仍可能提交，需按订单号核对 |

### 同一套系统里，连接数有好几种口径

| 观察到的数字 | 还需要区分什么 |
| --- | --- |
| 应用有 200 个工作线程 | 线程能处理请求，只有一部分在同一时刻需要数据库连接 |
| 一个池的上限是 20 | 实际建了多少、借出多少、空闲多少、多少线程在排队 |
| 20 条连接都借出，只有 3 条 SQL 在执行 | 其余持有者可能在等其他调用或处于事务间隙，需查看线程栈与事务状态 |
| 单条连接连续完成每秒 50 次借用 | 每次持有 20 ms 时的理想复用速率，同一时刻按一位借用者计算 |
| 数据库允许的会话总数 | 还要单独测数据库能满足延迟目标的执行并发量 |

这些数字来自不同课堂示例。计算前先固定数据源、实例范围和统计时间窗。直连时汇总指向同一数据库的所有池，经过代理时分别看客户端连接和后端会话。

### 用同一笔账决定先调什么

沿用每秒 500 单、每单借一次的稳定负载。假设数据库能支撑目标吞吐。

| 请求组 | 每秒完成借用 | 平均持有 | 对全服务平均占用的贡献 |
| --- | ---: | ---: | ---: |
| 快请求 99% | 495 | 0.020 秒 | 9.9 条 |
| 慢请求 1% | 5 | 2.020 秒 | 10.1 条 |
| 合计 | 500 | 加权平均 0.040 秒 | 20 条 |

- **平均需求**为全服务 20 条，平常 10 个实例均分，每个平均 2 条。
- **配置上限**由数据库预算约束。订单服务分到 120 条直连额度，发布时最多 12 个实例，每实例一个等大的池，单池最多配 10 条。
- **最终配置**通过压测选。2 条是平均占用，10 条是上限。可用 4、6、8、10 做对照，在同样的负载下比较成功吞吐、获取连接 P99、订单 P99、超时率、数据库 CPU 和锁等待。

**调优推演。** 假设慢请求的 2,020 ms 中有 2,000 ms 用来等外部服务，20 ms 用于 SQL。仅把这组请求的 SQL 优化到 10 ms，全服务平均少占 5 × 0.010 = 0.05 条连接。若业务允许在等外部服务前归还连接，平均可少占 5 × 2 = 10 条。改动前必须验证事务原子性、报价有效性和重复提交风险。这里是课堂数据推算，实测范围见上面的 H2 实验。

### 面试时用一条推理链讲完整

1. 先确认在哪一步等待，同一请求的哪条日志能证明。
2. 用借用率和持有时间估算需求，再按最大同时在线实例数分配数据库预算。
3. 说明什么证据支持改索引、缩短事务、限制并发或调整池上限。每次只改一个条件。
4. 同负载复测，再加慢下游、突发和滚动发布。若等待从应用移到数据库，订单成功率和延迟都没改善，就不能算优化成功。

## 学习证据

- 导师用假设数据示范了应用容量估算、就绪检查和台时核算，未做实测。
- 在已给出各层处理能力的题设下，学习者判断加应用实例不能解决积压，并提出数据库没有横向扩展的解释。30 秒积压量和只读副本的反例由导师示范，待换条件独立验证。
- 学习者自述已基本理解横向和纵向扩展，希望结合实战，数据库细节留到后续章节。算价排队场景由导师模拟演示，尚未独立推演。
- 导师示范控制面和数据面的请求路径，对照 AWS 历史故障与小店容量推演。故障影响范围及排查顺序待独立验证。
- 以小店上线为例简要对比三种云服务模式，未单独测验。
- 导师补充了公有云与混合云的选型条件，并用模拟记录演示了按请求编号定位等待位置。尚未独立判断超时原因。
- 围绕“池里有 20 个连接”回看连接的两端、借用和归还。第 21 个请求的等待过程由导师示范。
- 学习者主动联系了线程、连接数量和 SQL 或索引优化。课堂澄清单条连接的串行复用吞吐与同时借用数量的差异。容量推导、故障分析和两个 Java 实验由导师完成，尚待独立迁移验证。
