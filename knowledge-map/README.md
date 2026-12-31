# 知识地图

按实际学过的问题链接到笔记原节。预习看[课程大纲](../LEARNING-PLAN.md#overview)，按日期回顾看[学习记录](../learning/README.md)。

| 问题 | 关键词 | 学习日期与原章节 |
| --- | --- | --- |
| 三天促销要准备多少台应用服务器，怎样确认扩容生效？ | C01、弹性、就绪检查、台时 | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#order-capacity) |
| 应用实例加倍，为什么完成的订单数没变？ | C01、横向扩展、写入瓶颈、积压 | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#order-write-limit) |
| 算价服务从 4 核升到 8 核，为什么最后一笔仍要等 320 毫秒？ | C01、纵向扩展、横向扩展、线程池、排队时间 | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#pricing-workers) |
| 申请第二台机器失败，为什么顾客还能下单？ | C01、控制面、数据面、静态稳定性 | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#control-data-planes) |
| 订单系统上线，云厂商管到哪一步？ | C01、IaaS、PaaS、SaaS | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#cloud-service-models) |
| 小店什么时候需要混合云？ | C01、公有云、私有云、混合云 | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#cloud-deployment) |
| 商品图能加载，为什么下单却超时？ | C02、DNS、CDN、对象存储、连接池、请求超时 | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#order-timeout) |
| 池里有 20 条连接，第 21 个请求会怎样？ | C02、数据库连接池、JDBC、HikariCP、getConnection、close | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#jdbc-pool) |
| 500 单每秒，滚动发布时每台最多配多少条连接？ | C02、连接池容量、Little 定律、线程、吞吐量、连接预算 | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#pool-budget) |
| SQL 很快为什么还会获取连接超时？ | C02、连接池排障、HikariCP、Micrometer、MySQL、锁等待、超时 | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#pool-incidents) |
| 4 线程 4 连接为何全部等待？ | C02、Spring 事务传播、REQUIRES_NEW、连接池、Java 实验 | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#pool-spring) |
| 本地池之外，数据库代理怎么复用连接？ | C02、PgBouncer、RDS Proxy、PolarDB、连接风暴、会话绑定 | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#pool-proxies) |
| 怎样从一笔订单算到全库连接预算，再选调优手段？ | 连接池专项复习、连接数、持有时间、SQL 优化、压测、面试 | [2026-12-24](../learning/2026/W52/2026-12-24/README.md#pool-review) |
| 一万人在线，200 个 Tomcat 工作线程怎么服务？ | C02、在线用户、并发请求、线程复用、排队 | [2026-12-25](../learning/2026/W52/2026-12-25/README.md#online-users) |
| CPU 规格里的 8 线程和 Tomcat 的 200 个工作线程各指什么？ | C02、CPU 核心、逻辑处理器、Java 平台线程、操作系统调度、原生线程、jcmd | [2026-12-25](../learning/2026/W52/2026-12-25/README.md#platform-threads) |
| 三个人同时查订单，谁在等线程、等连接、等 SQL 结果？ | C02、Tomcat 线程池、数据库连接池、阻塞式 JDBC、SQL 执行次数 | [2026-12-25](../learning/2026/W52/2026-12-25/README.md#request-workers) |
| 100 个请求能共用 1 条连接吗？20 条连接能并行吗？ | C02、请求并发、SQL 串行、CPU 并行、吞吐量、连接持有时间、HikariCP、H2 | [2026-12-25](../learning/2026/W52/2026-12-25/README.md#one-vs-twenty) |
