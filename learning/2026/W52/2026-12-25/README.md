# 2026-12-25｜从一万人在线到一条 SQL，Tomcat 线程、CPU 和连接池怎样配合？

Day 02 · 第一阶段 · 云计算与云原生 · [C02 正课前复习](../../../../LEARNING-PLAN.md#c02) · 有效学习时长未知

[直接做 4 道自测](#recall) · [回看昨天的超时](../2026-12-24/README.md#order-timeout) · [继续复习连接池调优](../2026-12-24/README.md#pool-review)

<a name="quick-review"></a>
## 内容索引

**一分钟回顾**　甲点击“查订单”，Tomcat 派 T1 处理请求。操作系统让 T1 用应用机的 CPU 跑 Java。T1 从连接池借到 C1，把查询发给另一台机器上的 MySQL。结果读完后先还 C1，响应处理完后 T1 再接下一个请求。甲还在看订单，T1 已经可以为乙服务。

把同一家店停在一个瞬间。假设一万人在线，100 人各发一次查订单请求。应用有 8 个逻辑处理器、200 个工作线程，连接池已建满 20 条连接。没有别的请求。让这 100 个请求都走到借连接这一步，借到的先停住，暂时不发 SQL。

| 从哪里看 | 此刻数到什么 | 回看 |
| --- | --- | --- |
| 用户和请求 | 1 万人在线，100 个请求在处理中 | [用户看页面时，线程在做什么？](#online-users) |
| Tomcat 和 CPU | 100 个工作线程接了请求，另 100 个空闲。8 个逻辑处理器同一瞬间最多运行 8 个线程 | [200 个线程怎样用 8 个逻辑处理器？](#platform-threads) |
| 数据库连接池 | 20 个线程借到了连接，80 个在等连接 | [谁停在代码的哪一行？](#request-workers) |
| 数据库 | 业务查询发出 0 次。放行后每个请求各查一次，全部成功则累计 100 次 | [1 条连接和 20 条连接差在哪？](#one-vs-twenty) |

本文用同步 Spring MVC、Tomcat 平台线程和阻塞式 JDBC 做推演。后面会缩小人数和池大小，分别看清每一步。两组本地实验的配置和观察结果单独列出。

<a name="recall"></a>
## 主动回忆

1. 甲、乙、丙各发一次查订单请求。应用有 1 个逻辑处理器、2 个工作线程、1 条连接。甲在等查询结果，乙在等连接，丙在等工作线程。如果一开始就有 3 个工作线程，甲的查询仍未返回，丙跑到借连接那一行会怎样？MySQL 此时收到了几次查询？[核对](#request-workers)
2. 一台机器有 8 个逻辑处理器。Tomcat 已创建 200 个 Java 平台线程。操作系统能看到多少个这样的工作线程？同一瞬间最多有几个能在 CPU 上运行？[核对](#platform-threads)
3. 100 个请求同时来借连接，每次从借到归还恰好 1 ms。假设都能排队，忽略交接开销。1 条连接处理完全部请求要多久？能在 50 ms 内完成吗？改成 20 条，哪些条件会让理想估算失效？[核对](#one-vs-twenty)
4. 一万人都登录了商城，只有 30 人同时各发一次查订单请求。需要多少个空闲工作线程才能立即接手？如果一万人同时点击，200 个工作线程怎么处理？[核对](#online-users)

<a name="request-workers"></a>
## 三个人同时查订单，谁在等什么？

缩小到 **1 个应用逻辑处理器、2 个 Tomcat 工作线程 T1 和 T2、1 条数据库连接 C1**。入口可以排队，MySQL 在另一台机器上。没有缓存、重试或外层事务。

### 先跟甲的请求走一遍

甲发出 `GET /orders/101`。T1 在同一条调用栈上依次执行 Controller、Service 和查询方法。传入的 `id` 为 101。下面是 Java 示意代码，`queryOne` 负责绑定参数、发送一次查询并读完结果。

```java
String findStatus(long id) throws SQLException {
    String sql = "SELECT status FROM orders WHERE id = ?";
    String status;
    try (Connection c = pool.getConnection()) {  // ① 借连接
        status = queryOne(c, sql, id);           // ② 发 SQL，等结果，读结果
    }                                           // ③ close()，归还连接
    return status;
}
```

浏览器连到网站，C1 连的是 Java 应用和 MySQL。T1 在 ② 阻塞等结果时，操作系统可以把 CPU 交给 T2。此时 T1 仍负责甲的请求，C1 也还在甲手里。

### 在甲的查询返回前暂停

乙查 102，丙查 103。乙先拿到了 T2。把调试器停在这一刻，会看到两个不同的调用位置。

| 请求 | 代码走到哪里 | 手里有什么 | 在等什么 |
| --- | --- | --- | --- |
| 甲查 101 | ② `queryOne` 已发出查询 | T1、C1 | MySQL 返回结果 |
| 乙查 102 | ① `getConnection()` 尚未返回 | T2 | 有人还连接 |
| 丙查 103 | 还没进入 Controller | 暂无 | 有工作线程空出来 |

**两个工作线程都被占用，应用 CPU 却可以空闲。** T1 和 T2 都在阻塞等待。若只增加一个工作线程，T3 能带丙走到 ①。此时乙和丙都等 C1，MySQL 仍只收到了甲的查询。

### 再往前走一步，查询结束和归还连接有先后

回到两个工作线程。下面是一种可能的执行顺序。留意乙最早能在哪一步继续。

```mermaid
sequenceDiagram
    participant A as 甲的线程 T1
    participant B as 乙的线程 T2
    participant P as 连接池
    participant D as MySQL
    A->>P: ① 借连接
    P-->>A: 交给甲 C1
    A->>D: ② 经 C1 查 101
    B->>P: ① 借连接，等待
    D-->>A: 返回 101 的结果
    Note over A,B: 甲已读完结果，乙仍在等 C1
    A->>P: ③ 归还 C1
    P-->>B: 交给乙 C1
    B->>D: ② 经 C1 查 102
    Note over A: 回复甲后，T1 可以接丙
```

刚读完结果、还没执行 ③ 时，MySQL 可以已经没有业务 SQL 在执行，乙却仍借不到连接。等 T1 还了 C1，乙就有机会先查 102。T1 处理完甲的响应后才接丙。丙拿到 C1 后再查 103。

**一份 SQL 模板，三次执行。** 三次方法调用分别绑定 101、102、103。同一次请求也可能因缓存命中而执行零次 SQL，或借一次连接，先查订单再查明细，顺序执行两次。

回看 [Day 01 的 O1 超时](../2026-12-24/README.md#order-timeout)。从第 16 ms 到第 2,016 ms，O1 一直停在 ①，最终借用失败。这 2 秒全花在等连接上，这次调用没有走到 ②。

<a name="platform-threads"></a>
## CPU 写着 8 线程，Tomcat 怎么能有 200 个工作线程？

“工作”描述线程的用途。**Tomcat 决定哪个工作线程接请求，操作系统决定哪个可运行的线程此刻用 CPU。** 传统 Java 平台线程通常与操作系统原生线程一一对应。这里没有启用 Java 虚拟线程。

| 看到的数字 | 在数什么 |
| --- | --- |
| CPU 规格写着 4 核 8 线程 | 4 个物理核心、8 个逻辑处理器。假设全部可用，同一瞬间最多运行 8 个不同的操作系统线程 |
| Tomcat 配置 `maxThreads = 200` | 这个池最多可有 200 个工作线程，实际已创建的数量要另看 |
| 池里实际有 200 个平台线程 | 操作系统可以看到这 200 个工作线程。其中一些在运行，一些就绪等调度，另一些在等任务、连接或 I/O |

### 本地实测 · Windows 能看到多少个工作线程？

2026-12-25，Windows 报告实验机有 8 个物理核心、16 个逻辑处理器。全系统一次取样有 5,881 个线程。可在任务管理器「性能 → CPU」对照“逻辑处理器”和“线程”，后者会随时间变化。

实验使用 JDK 21.0.11 和 Tomcat 10.1.20 的 `StandardThreadExecutor`，仅启动线程池。最少 1 个线程、最多 200 个。提交任务前实测池里有 1 个线程。提交 200 个等待信号的任务后，池里有 200 个。

用 `jcmd` 列出工作线程的原生编号 `nid`，**200 个编号都能在 Windows 的这个进程中找到**，取样时全部在等待。整个实验进程有 239 个线程，还包括 JVM 等其他线程。

<details>
<summary>复现实验 · 核对 Tomcat 工作线程和 Windows 线程</summary>

在 JShell 类路径中加入 `tomcat-embed-core-10.1.20.jar`，运行下列代码。最后一行启动实验，约 20 秒后释放全部任务。

```java
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.apache.catalina.core.StandardThreadExecutor;

public class WorkerProbe {
    public static void main(String[] args) throws Exception {
        var pool = new StandardThreadExecutor();
        pool.setNamePrefix("lesson-worker-");
        pool.setMinSpareThreads(1);
        pool.setMaxThreads(200);
        pool.start();
        var ready = new CountDownLatch(200);
        var release = new CountDownLatch(1);
        try {
            int before = pool.getPoolSize();
            for (int i = 0; i < 200; i++) {
                pool.execute(() -> {
                    ready.countDown();
                    try {
                        release.await();
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                });
            }
            if (!ready.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("workers did not start");
            System.out.printf("logical=%d max=%d beforeTasks=%d poolSize=%d active=%d%n",
                Runtime.getRuntime().availableProcessors(), pool.getMaxThreads(),
                before, pool.getPoolSize(), pool.getActiveCount());
            System.out.println("probePid=" + ProcessHandle.current().pid());
            Thread.sleep(20000);
        } finally {
            release.countDown();
            pool.stop();
            pool.destroy();
        }
    }
}
WorkerProbe.main(new String[0]);
```

在等待期间用另一个 PowerShell 窗口取样。用实验输出的进程号填写 `$probeId`。比对原生编号，Java 的线程序号和原生编号可以不同。

```powershell
$probeId = [int](Read-Host 'probePid')
$threadIds = jcmd $probeId Thread.print | ForEach-Object {
    if ($_ -match '^"lesson-worker-.*nid=(0x[0-9a-f]+|[0-9]+)') {
        [int]$Matches[1]
    }
} | Sort-Object -Unique
$all = (Get-Process -Id $probeId).Threads
$all | Where-Object { $threadIds -contains $_.Id } | Group-Object ThreadState
```

</details>

核对于 2026-12-25。参见 [Java 21 平台线程](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.html)、[Tomcat 10.1 线程池](https://tomcat.apache.org/tomcat-10.1-doc/config/executor.html) 和 [Windows 线程调度](https://learn.microsoft.com/en-us/windows/win32/procthread/scheduling)。

<a name="one-vs-twenty"></a>
## 100 个请求能共用 1 条连接吗？20 条连接能并行吗？

**能共用。** 一个 Tomcat 里有 100 个工作线程，分别处理 100 个请求。它们都向同一个池借连接。池里只有 C1 时，各请求轮流独占 C1，读完结果就还。请求可以同时在处理，同一条连接上的查询依次执行。

| 想判断什么 | 该数什么 |
| --- | --- |
| 请求并发 | 同一时刻已有多少请求进入系统、还没结束。正在排队的也算 |
| 查询并发 | 有多少查询已经发出、结果还没回来。每条连接一次查一笔，20 条连接最多允许 20 次这样的查询 |
| CPU 并行 | 数据库机器此刻真正同时运行多少个执行线程。有些查询可能在等锁、磁盘或 CPU |
| 吞吐量 | 一段时间里完成多少次。只要每次归还够快，1 条连接也能完成很多次查询 |

### 理想推算 · 借到后只用 1 ms，最后一个人等多久？

100 个请求在同一时刻开始借连接。假设都能排队，每次**持有连接**恰好 1 ms，忽略交接开销。只算从开始借到归还的这一段。

| 连接数 | 最后一批借到前的等待 | 借到后持有 | 全部完成 | 能否在 50 ms 内全部完成 |
| ---: | ---: | ---: | ---: | --- |
| 1 | 99 ms | 1 ms | 100 ms | 不能，前 50 ms 只能完成 50 次 |
| 20 | 4 ms | 1 ms | 5 ms | 能，100 次分 5 批 |

**最后一个请求等了 99 ms，自己只占用连接 1 ms。** 这解释了为什么一条连接理论上每秒能处理 1,000 次，突发 100 个请求时仍有人赶不上 50 ms 的时限。若 20 条查询争用同一行锁、CPU 或磁盘，每次持有时间可能变长，5 ms 的推算就不再适用。

### 本地实测 · 借了 20 条连接，已经发出几次查询？

2026-12-25 使用 JDK 21.0.11、Tomcat 10.1.20 线程池、HikariCP 5.0.1、H2 2.4.240 内存库和 SLF4J API 2.0.13。预热连接后让 100 个任务一起借连接。**故意暂停在 ① 借到连接之后、② 发 SQL 之前**，先取样，再放行。每个任务查询一次会话编号和自己的参数。

| 池上限 | 已借出 | 等连接的线程 | 暂停时已发业务查询 | 放行后累计成功 | 不同会话数 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 99 | 0 | 100 | 1 |
| 20 | 20 | 80 | 0 | 100 | 20 |

两轮都没有失败，结束时连接全部归还。**20 条连接可以全部借出，同时一条业务 SQL 都还没发。** 这次验证了借用、等待和复用。前面的 100 ms 和 5 ms 来自理想推算，实验没有测量 MySQL 的真实耗时和并行度。

<details>
<summary>复现实验 · 固定 100 个任务，只改变池上限</summary>

在 JShell 类路径中加入上述四个依赖，运行以下代码。检查两个阶段的输出，确认已经完成 100 次查询，并且每个查询的返回值和自己的参数一致。

```java
import org.apache.catalina.core.StandardThreadExecutor;
import com.zaxxer.hikari.*;
import java.sql.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import java.util.*;

void runPool(int capacity) throws Exception {
    var cfg = new HikariConfig();
    cfg.setJdbcUrl("jdbc:h2:mem:gate" + capacity);
    cfg.setMaximumPoolSize(capacity);
    cfg.setConnectionTimeout(10000);
    var tomcat = new StandardThreadExecutor();
    tomcat.setNamePrefix("orders-");
    tomcat.setMinSpareThreads(1);
    tomcat.setMaxThreads(100);
    var ready = new CountDownLatch(100);
    var start = new CountDownLatch(1);
    var runQuery = new CountDownLatch(1);
    var done = new CountDownLatch(100);
    var sessions = ConcurrentHashMap.<Integer>newKeySet();
    var completed = new AtomicInteger();
    var errors = new ConcurrentLinkedQueue<Exception>();
    tomcat.start();
    try (var pool = new HikariDataSource(cfg)) {
        List<Connection> initial = new ArrayList<>();
        for (int i=0; i<capacity; ++i) initial.add(pool.getConnection());
        for (var c : initial) c.close();
        for (int i=1; i<=100; i++) {
            final int id = i;
            tomcat.execute(() -> {
                ready.countDown();
                try {
                    start.await();
                    try (Connection c = pool.getConnection()) {
                        runQuery.await();
                        try (PreparedStatement st = c.prepareStatement("SELECT SESSION_ID(), ?")) {
                            st.setInt(1, id);
                            try (ResultSet r = st.executeQuery()) {
                                if (!r.next() || r.getInt(2) != id) throw new SQLException("wrong result");
                                sessions.add(r.getInt(1));
                                completed.incrementAndGet();
                            }
                        }
                    }
                } catch (Exception e) {
                    errors.add(e);
                } finally {
                    done.countDown();
                }
            });
        }
        if (!ready.await(5, TimeUnit.SECONDS)) throw new Exception("worker startup timeout");
        start.countDown();
        var meter = pool.getHikariPoolMXBean();
        long limit = System.nanoTime()+TimeUnit.SECONDS.toNanos(4);
        while ((meter.getActiveConnections() != capacity || meter.getThreadsAwaitingConnection() != 100-capacity)
            && System.nanoTime() < limit) Thread.sleep(5);
        System.out.printf("workers=%d  maxConnections=%d  borrowed=%d  waiting=%d  queriesDoneBeforeGate=%d%n",
            tomcat.getActiveCount(),capacity,meter.getActiveConnections(),meter.getThreadsAwaitingConnection(),completed.get());
        runQuery.countDown();
        if (!done.await(12, TimeUnit.SECONDS)) throw new Exception("tasks incomplete");
        if (!errors.isEmpty()) throw errors.peek();
        System.out.printf("queriesCompleted=%d  distinctSessions=%d  errors=%d  borrowedAfter=%d%n",
            completed.get(),sessions.size(),errors.size(),meter.getActiveConnections());
    } finally {
        start.countDown();
        runQuery.countDown();
        tomcat.stop();
        tomcat.destroy();
    }
}
runPool(1);
runPool(20);
```

</details>

核对于 2026-12-25。参见 [HikariCP 连接池上限和等待机制](https://github.com/brettwooldridge/HikariCP#configuration-knobs-baby)、[MySQL 的客户端连接管理](https://dev.mysql.com/doc/refman/8.4/en/connection-interfaces.html)。

继续看 [Day 01 的第 21 个请求](../2026-12-24/README.md#jdbc-pool) 和 [连接预算与调优](../2026-12-24/README.md#pool-review)。

<a name="online-users"></a>
## 一万人在线，200 个 Tomcat 工作线程怎么轮流服务？

**一个线程可以先后处理很多人的请求，同一个人两次点击也可能由不同线程处理。**

| 甲在做什么 | Tomcat 的工作线程在做什么 |
| --- | --- |
| 点击“查订单” | T1 处理请求，查完并返回结果 |
| 花 30 秒看订单，页面没再发请求 | T1 已经能服务乙、丙等其他人 |
| 再点“查物流” | 这是新请求，可能由 T2 接手 |

假设 200 个工作线程起初都空闲，每人点击一次只发一个请求。

- **一万人在线，30 人同时点。** 30 个线程足够接手，剩下 170 个空闲。
- **一万人一齐点。** 200 个线程先接手 200 个请求，谁先空出来谁就接下一笔。假设都能排队，每个请求恰好占用线程 100 ms，忽略交接开销，全部完成需要 10,000 ÷ 200 × 100 ms ＝ 5 秒。真实系统的队列和等待时间有限，过载时可能拒绝请求或出现超时。

这里算的是**整个请求占用工作线程的时间**，包括它阻塞等连接、等结果的时间。上一节的 1 ms 只算借到连接到还连接的时间。

## 学习证据

- **本人判断**　主动提出 100 个请求可以复用一条足够快的连接，追问请求并发、SQL 串行和数据库并行如何同时成立。对一万人在线、200 个线程按请求复用的例子表示基本理解。
- **课堂示范**　导师走查了三个人的等待位置，核对了 Tomcat 与 Windows 线程编号，用 H2 演示了 1 条和 20 条连接的借还。5 秒、100 ms 和 5 ms 均为带假设的课堂推算。
- **下次复验**　先独立判断连接都已借出但执行中的 SQL 很少时，新请求会怎样。再接回 [Day 01 第 6–9 题](../2026-12-24/README.md#recall) 的连接数、预算、事务和排障。
