# 2026-12-23｜Day 03 · Worker 的报告与发布收据

**教学周 W01 · 2026-12-23 开始**　｜　有效学习时长未知。

[主动回忆](#recall) · [本周记录](../README.md) · [按概念查找](../../../../knowledge-map/software.md)

## 内容索引

| 章节 | 本节解决的问题 |
| --- | --- |
| [01　沿着报告查执行过程](#worker-receipt) | 任务指令传到了哪里？来源是谁填的？服务为什么会返回成功？ |

<a name="recall"></a>

## 主动回忆

1. 任务要求读取 `control/pom.xml` 并找出 Spring Boot 父项目版本。收据显示 `state = succeeded`、`attempt = 1`、`body = 报告甲`、`sources = ["fixture-1"]`。只凭这张收据能确认 Worker 读过文件吗？说明判断依据和下一步会查的证据。[核对第 1 节](#worker-receipt)

<a name="worker-receipt"></a>

## 01　沿着报告查执行过程

**先找谁生成了报告。** AgentFlow-Cloud 的 `worker/fixed_worker.py` 把函数 `execute` 传给 `run_worker`。在 `worker/worker_runtime.py` 中，`run_once` 把任务指令 `grant["input"]` 放进 `work.text`，把尝试号放进 `work.attempt`。随后执行 `outcome = execute(work, args.pause)`。像 Java 在进程内调用一个方法一样，返回值先交给调用方。

固定样例的 `execute` 生成报告时只用了尝试号。下面摘录它的返回语句。

```python
return {"result": {"body": "报告甲" if work.attempt == 1 else "报告乙",
                   "sources": [f"fixture-{work.attempt}"]}}
```

第一次执行时，条件成立，正文取“报告甲”。Python 的 `f"..."` 把花括号中的值填入字符串，来源就成了 `fixture-1`。整个函数没有使用 `work.text`，也没有打开项目文件或调用模型。

**改一个条件。** 本机直接调用两次 `execute`，固定任务编号、尝试号 1，关闭暂停，不启用租约。两条指令都要求找父项目版本，只换文件路径。

| 指令中的路径 | 调用前核对 | 返回正文 | 返回来源 | 调用期间观察到的 Python `open` 事件 |
| --- | --- | --- | --- | ---: |
| `control/pom.xml` | 文件存在 | 报告甲 | `fixture-1` | 0 |
| `control/NO_SUCH_POM.xml` | 文件不存在 | 报告甲 | `fixture-1` | 0 |

仅凭输出相同不能排除程序读完文件又丢弃内容。这里还能从函数实现确认返回值的生成过程。实验只测了本地函数，未启动控制服务。

**再查成功状态从哪里来。** 下图按源码展示正常路径，省略心跳等步骤。实线表示调用或请求，虚线表示返回。图中的 HTTP 是跨进程通信。

```mermaid
sequenceDiagram
    participant W as Python Worker 的 run_once
    participant E as 同一进程的 execute
    participant J as Java 控制服务
    W->>E: 传入任务和尝试号
    E-->>W: 返回报告
    W->>J: HTTP POST 上报报告与本次授权
    J->>J: 校验后保存结果与发布编号
    J-->>W: 返回发布收据
    W->>W: matches_receipt 核对本次上报
```

`run_once` 通过 `/worker/runs/{id}/complete` 上报。Java 端的 `Runs.complete` 校验提交结构，`RunStore.complete` 核对当前尝试与授权。首次发布通过校验时，`Runs.Completion.state()` 把带有效 `result` 的上报归为 `succeeded`。Worker 再核对收据中的任务、尝试、状态、发布编号和报告等信息。

这张成功收据能确认平台接受了这份报告。来源字符串由执行端填写，单凭它无法确认实际读取。要核实读取，可查与同一次尝试关联的可信读取记录和返回片段，再对照对应文件版本检查报告。

**把来源改成真实路径会触发读取吗？** 在课堂变式中，只把来源改成 `"sources": ["control/pom.xml"]`。这里 `sources` 是栏目名，方括号里列出要填入的文字。`return` 把填好的报告交回调用方，函数就结束了。其余代码仍然没有打开文件。

用一个已确认不存在的文件做本地 Python 对照。以下两步独立于 Worker，不改动项目。

| 操作 | 本机观察 |
| --- | --- |
| 构造 `report = {"sources": ["不存在.txt"]}`，打印 `report["sources"]` | 正常显示 `['不存在.txt']` |
| 用 `open("不存在.txt", encoding="utf-8")` 尝试打开文件 | 抛出 `FileNotFoundError`，未能读取内容 |

**核验范围**　2026-12-23，AgentFlow-Cloud `cb6fb84`，Python 3.14.9。执行入口见 `worker/fixed_worker.py`，调度与收据核对见 `worker/worker_runtime.py`，发布逻辑见 `control/src/main/java/cloud/agentflow/` 下的 `Runs.java` 和 `RunStore.java`。

<a name="evidence"></a>

## 学习证据

面对收据，学习者表示暂时无法判断，主动提出查看 Worker 的具体实现。源码追踪和两组输入对照由导师演示。

在只把来源替换为真实路径的变式中，学习者猜测“读了吧”，并表示仍未看懂。导师用不存在的文件对照填写文件名与尝试打开文件。

看过字符串与 `open()`、`read()` 的对照后，学习者在二选一中选对了 A。即使 `菜单.txt` 里写着“红烧肉”，执行 `return {"sources": ["菜单.txt"]}` 后，`sources` 的值仍是 `["菜单.txt"]`。本次在这里暂停。下次回到 Worker，换例检验能否独立指出读取动作。

[回到主动回忆](#recall) · [本周学习记录](../README.md) · [当前进度](../../../../LEARNING-STATE.md)
