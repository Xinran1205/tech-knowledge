# 本机实验手册 · 先选要验证的故障

这是可跳过的命令附录。只读正文时，去[完整调查](DIRECT.md)看材料、图和工作单。第一次实际操作，直接从[准备本机项目与复核收据](#local-review)开始。下方的历史实验用不同的应用版本，各自从干净终端开始，避免把新命令和旧输出混在一起。

| 想看到的现象 | 直接做哪一段 |
| --- | --- |
| 取消导出，确认后生成第一份工作单 | [初次试用](#local-review) |
| 相同目录里只改一处，原件校验失败 | [早期版本安装](#setup)到[换件](#reject) |
| 任务计划有下一步，工具却没有执行 | [调查](#investigate)和[窗口](#window) |
| 同一段引用也能给出相反判断 | [双模块](#impact-audit)和[重载](#reader-audit) |
| 不发模型请求，验证本地预算保护 | [离线核对](#flash-check) |
| 选中入口，少一次展开就漏了证据 | [收据选点](#entry-check)和[独立复核](#feedback) |

**第一组历史实验。** 同事准备在发布单上写一句话。

> 升级到 2.0 后，预发布环境的订单服务会按新版默认值检查尾随输入。

比如只想读一个数字，却收到 `10 20`。读完 `10` 还要不要检查后面的 `20`？请沿着 `readOrder` 查一次，决定这句话能不能签字。交给同事的答复里要有一处他能亲手打开的原件，还要说清一件可能让你改判的事。

各组命令按顺序执行。只需练习判断时，可以直接使用表内和命令后的结果。

<a id="setup"></a>
## 只取一份能离线运行的应用

用 Windows 上的 PowerShell 7，从本机 `AgentFlow-Cloud` 仓库根目录开始。需要 Git、Python 3.10 或更高版本和可信的 JDK 21，提前把 `JAVA_HOME` 设为这个 JDK 的绝对路径。在**同一个新终端**逐段执行。没有这份工程也可以先用下文列出的输出做判断。

```powershell
$PSVersionTable.PSVersion
git --version
python --version
if (-not $env:JAVA_HOME) { throw '请先设置 JAVA_HOME' }
& "$env:JAVA_HOME\bin\java.exe" --version
```

下面把提交 `69a5a3a` 里的 `applications/upgrade-agent` 单独解到临时目录。这样能避开工作区里尚未提交的改动。若本机缺少指定提交，停在这里，别换另一个版本套用下文的数字。

```powershell
$repo = Get-Location
$lab = Join-Path $env:TEMP ("upgrade-lab-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $lab | Out-Null
git archive --format=zip --output="$lab\app.zip" 69a5a3a:applications/upgrade-agent
if ($LASTEXITCODE) { throw '无法提取指定版本的应用' }
Expand-Archive -LiteralPath "$lab\app.zip" -DestinationPath "$lab\app" -ErrorAction Stop
Set-Location -LiteralPath "$lab\app\src"
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$cli = @('-E', '-S', '-B', '-X', 'utf8', '-m', 'upgrade_agent')
python @cli --version
```

应看到 `upgrade-agent 0.2.0`。`@cli` 把上面存好的一组参数传给 Python，从当前目录运行应用源码。实验只用随附的合成材料，不装包、不开服务、不调用模型。深查时由 JDK 运行应用自带的语法解析器，待查项目的代码和测试都不会执行。

<a id="inspect"></a>
## 先认出一次零命中

用另一份很小的 Jackson 样例热身。程序把结果写到标准输出 `stdout`，这里用变量接住。`$LASTEXITCODE` 是刚才运行的程序返回的退出码。只有它为 0 时，才继续把 JSON 转成能按字段读取的对象。

```powershell
$out = python @cli inspect ../demo --config ../limits.json
if ($LASTEXITCODE) { throw 'inspect 失败，先读终端错误' }
$i = $out | ConvertFrom-Json
$i.projects.invoices.legacy_import_files | Format-List
$i.projects.summary | Select-Object files_checked, candidates | Format-List
Get-Content ../demo/invoices/src/main/java/Invoice.java
```

`invoices` 的旧导入命中文件数是 `main=1`、`test=1`、`other=0`。打开的主代码第 2、3 行都有旧数据绑定包，为什么只算 1？两行在同一个文件里。第 1 行的独立注解包另算，不能整页替换。

另一个项目就叫 `summary`。它的 `files_checked` 是 1，`candidates` 为空。现在你能确认扫描过一份文件，没找到这几类线索。至于其他文件、实际加载的库和线上行为，凭这次输出都答不了。

<a id="entry"></a>
## 从订单入口追到分支

换成订单样例。`$p` 指向项目快照，`$e` 指向补充材料。方法名后的 `/2` 表示两个形参。先让程序把适合人读的索引打到终端。

```powershell
$p = '../walkthrough/projects'
$e = '../walkthrough/evidence'
$trace = @('trace', $p, '--evidence', $e, '--config', '../limits.json')
python @cli @trace --method readOrder/2
if ($LASTEXITCODE) { throw 'trace 失败，核对输入和 JDK 21' }
```

第一行应有 `codec-transition`、`upgrade-trace/1`、`0.2.0` 和 **91 条记录**。声明、位置和关联都计入记录数。实际材料来自 `lib`、`orders`、`audit` 三个项目，分别有 5、5、3 份原件，另有 7 份补充材料。

沿着开头的箭头找到 `Bridge.java:11`。有人只看到后面的 `read/1`，就认定订单一定会交给 `Codec` 读取。把两份原件摊开，看看这个判断漏掉了哪行。

```powershell
Get-Content "$p/orders/src/main/java/demo/orders/OrderReader.java"
Get-Content "$p/lib/bridge/src/main/java/demo/bridge/Bridge.java"
Get-Content "$p/orders/src/main/resources/orders.properties"
Get-Content "$p/orders/src/test/resources/orders.properties"
```

| 从索引回到哪行 | 在原件里看见什么 |
| --- | --- |
| `OrderReader.java` 第 8 至 10 行 | 从传入的 `options` 读 `codec.strict`，把布尔值作为第二个参数交给 `Bridge.read` |
| `Bridge.java` 第 11 至 15 行 | 第 12 行检查这个布尔值。为真才走到跨两行的 `codec.read(...)` |
| `Bridge.java` 第 17 行，再回第 7 至 8 行 | 为假时调用本类的单参数 `read`，这里只做 `Normalizer.clean` |

主代码目录的配置写着 `true`，测试目录写着 `false`。即使你已经认出两个同名调用的区别，还没看见预发布环境传入的 `options`。另一个容易走错的地方是 `OrderReader.java` 第 15 行，那里也调用了 `codec.read`，却属于 `readReceipt`。

<a id="versions"></a>
## 找到可以抄进复核单的地址

去掉 `--method` 再跑一次，取得完整 JSON。先读问题 `strict-default`，再看它与订单模块的关系。`staging` 是这次要查的预发布环境。

```powershell
$raw = python @cli @trace
if ($LASTEXITCODE) { throw '没有取得完整结果' }
$r = $raw | ConvertFrom-Json
$rule = $r.rules.'strict-default'
$link = $rule.links.'orders/pom.xml'
$stage = $r.modules.'orders/pom.xml'.environments.staging
$rule | Select-Object question, from, to, condition, status | Format-List
$link.runtime.staging
$link.versions | Format-Table layer, match, pointer, stop
$stage.'maven-tree'.file
$stage.runtime.file
$rule.citations | Format-Table file, start, condition, status
```

问题限定从 `demo:codec:1.1` 到 `demo:codec:2.0`，条件是使用默认值。上游引文的复核状态是 `reviewable`，订单模块的运行版本却是 `unconfirmed`。先看 `versions` 表的两行声明。从桥接库追到 1.1 的路径停在 `optional`，订单模块另行声明了 2.0。把余下两行的位置和紧跟着输出的文件名配对。

| 观察来自哪一层 | 与问题的关系 | 原件里的位置 |
| --- | --- | --- |
| `maven-tree` 构建解析树 | `to` | `orders-maven-tree.json` 的 `/children/1` |
| `runtime` 运行清单 | `other-version` | `orders-runtime.json` 的 `/artifacts/2` |

斜线分隔的地址叫 JSON Pointer。数组从 0 数，`/artifacts/2` 就是 `artifacts` 的第三项。下面直接读原件，不再取程序归纳的版本号。

```powershell
(Get-Content -Raw "$e/orders-maven-tree.json" | ConvertFrom-Json).children[1]
(Get-Content -Raw "$e/orders-runtime.json" | ConvertFrom-Json).artifacts[2]
Get-Content "$e/v1.java", "$e/v2.java", "$e/migration.md", "$e/OverrideTest.java"
```

第一份的 `artifactId` 是 `codec`，`version` 是 `2.0`。第二份直接写着 `demo:codec:2.1`。两份源码第 2 行的 `strict` 初值从 `false` 变成 `true`，迁移说明讲的是 2.0。测试第 3 行却写了 `withStrict(false)`。先写你的发布单答复，再展开核对。

<details>
<summary>同事说测试已经放过了第二个数字，能把它当成反证吗？怎样回复最初的签字请求？</summary>

测试显式关掉了严格检查，所以这条引文归在 `other-condition`。它能提醒我们核实覆盖条件，但没有展示使用默认值的结果。我们甚至没有运行这个测试。

我会暂缓签字，保留一条可复查的说明。

> 订单模块的解析树在 `orders-maven-tree.json` 的 `/children/1` 选到 2.0，预发布运行清单在 `orders-runtime.json` 的 `/artifacts/2` 列出 2.1。请发布负责人先核对同一批次的打包和实际类加载记录。若确实加载 2.1，需要取得这一版的规则。另请服务负责人核对传入的 `codec.strict` 及实际分支，见 `Bridge.java` 第 12 行。

即使实际加载了 2.0，分支为假时仍可能只做字符串清理。把两个版本号对齐，解决不了第二个问题。

</details>

<a id="reject"></a>
## 只改一个字节再试

假设验收只检查构建和运行的版本号能否对上。试试一份看起来更符合预期的输入。**只复制合成的补充材料**，在新副本里把运行清单的 `2.1` 改为 `2.0`，保留原来的 `manifest.json`。先预测退出码、标准输出和标准错误 `stderr` 各会出现什么。

```powershell
$bad = Join-Path $lab ("evidence-" + [guid]::NewGuid())
Copy-Item -LiteralPath $e -Destination $bad -Recurse -ErrorAction Stop
$file = Join-Path $bad 'orders-runtime.json'
$before = Get-Content -LiteralPath $file -Raw -Encoding utf8
$after = $before.Replace('demo:codec:2.1', 'demo:codec:2.0')
if ($after -eq $before) { throw '样例不符，停止实验' }
Set-Content -LiteralPath $file -Value $after -Encoding utf8NoBOM -NoNewline -ErrorAction Stop
$rejected = python @cli trace $p --evidence $bad --config ../limits.json
$code = $LASTEXITCODE
"exit=$code stdout=$(@($rejected).Count)"
```

最后换回第一份材料。`@trace` 仍然指向原目录。用另一个变量接收这次结果，避免误读前一次的值。

```powershell
$again = python @cli @trace
if ($LASTEXITCODE) { throw '原样例复查失败' }
$check = $again | ConvertFrom-Json
$check.modules.'orders/pom.xml'.environments.staging.differences | Format-List
```

<details>
<summary>三次检查怎样才算通过？如果第二次只有空输出，可以给工具打勾吗？</summary>

1. 原样例退出 0，能从 JSON 追到解析树的 2.0 和运行清单的 2.1。只看 0 会漏掉程序错误地把两者合并的情况。
2. 改过的副本显示 `exit=2 stdout=0`，标准错误中有“文件摘要不符”。这里的 0 是标准输出的行数。若只查空输出，连程序启动失败都可能过关。若只查退出 2，也可能是参数写错。
3. 换回原件退出 0，`differences` 里 `demo:codec` 的 `declared`、`resolved`、`runtime` 依次为 2.0、2.0、2.1。一个永远拒收的程序也通过不了。

`src/upgrade_agent/snapshot.py` 的 `_read` 用文件原始字节重新计算摘要，对照清单。有人若连清单也能替换，这项检查就无法证明出处。真实交接遇到不符，应找准备者核实并重新取得获准原件，不能自行改清单消掉错误。

</details>

<a id="handoff"></a>
## 把下一步交给调查者

假设以后由 Agent 自己选下一步。第一轮只读到构建的 2.0，第二轮才收到**通过核验**的 2.1 运行清单。现在把第一次的长输出收起，只留一段简短记录。

<details>
<summary>要让接手的人既能纠正原计划，又不会把坏副本当成新发现，这段记录至少要保留什么？</summary>

保留原问题、模块、环境、材料批次与两份清单的摘要。可以从 `$r.snapshot_sha256` 和 `$r.evidence_sha256` 取回这两个摘要。把“按 2.0 查默认值”标成待核假设，并留好解析树的地址。新清单通过核验后，补上运行原件的地址，撤回“可以直接套用 2.0”的判断。下一步查同批次实际加载的版本和生效分支。若没有获准的材料，就列出缺口，暂停相应判断。

如果收到的是刚才被拒的副本，只记本次取证失败及原因，不能用它更新版本判断。验收图执行时，分别提供这两种结果，查看下一步实际选择了什么、引用了哪份原件。只看最后一句“仍需核实”，可能放过中间已经采纳坏材料的实现。

</details>

**本机复核范围**　以上命令在 PowerShell 7.6.9、Python 3.14.9、OpenJDK 21.0.11 跑过。验证了源码入口、合成原件定位和一次摘要不符的拒收。没有验证安装包、真实部署、模型规划或图执行。最后一道题是设计推演。要回看两个版本状态为什么能同时成立，读[版本判断](05-versions.md)。

回到工程根目录后，终端会列出这次实验的独立临时目录。样例原件和对照副本都在里面，终端输出没有另存。确认用完再清理这一个目录。初读请从[构建选了 2.0，下一步该查什么](06-planning.md)继续。

```powershell
Set-Location -LiteralPath $repo
$lab
```

<a id="investigate"></a>
## 第二次实操，谁决定了第三次查询

这一段单独进行。前面的 0.2.0 会给出整批材料。这里用 0.3.0 的 `investigate`，问题换成“哪些观察已经进入了下一次选择”。先自己完成[第六章的六次纸上查询](06-planning.md#replan)。准备好同一套 Python 和 JDK，在工程根目录打开 PowerShell 7。把历史版本提取到新的临时目录，工作区保持原样。只读应用自带的合成样本，不配置模型、端口或外部来源。

```powershell
$old = Join-Path $env:TEMP ("upgrade-030-" + [guid]::NewGuid())
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
New-Item -ItemType Directory -Path $old | Out-Null
git archive --format=zip --output="$old/app.zip" 1c7d5ec:applications/upgrade-agent
if ($LASTEXITCODE) { throw '未能提取 0.3.0' }
Expand-Archive -LiteralPath "$old/app.zip" -DestinationPath "$old/app" -ErrorAction Stop
Push-Location -LiteralPath "$old/app/src" -ErrorAction Stop
try {
    $cli = @('-E', '-S', '-B', '-X', 'utf8', '-m', 'upgrade_agent')
    $version = python @cli --version
    if ($LASTEXITCODE -ne 0 -or "$version" -notmatch '0\.3\.0$') { throw '请核对应用版本' }
    $queryArgs = @('investigate', '../walkthrough/projects', '--evidence', '../walkthrough/evidence',
                   '--module', 'orders/pom.xml', '--environment', 'staging', '--rule', 'strict-default')
    $budget = @('--max-tools', '16', '--max-requests', '16', '--seconds', '55',
                '--context-bytes', '4700', '--max-tokens', '80000', '--output-tokens', '64')
    $full = python @cli @queryArgs @budget | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0) { throw '先核对完整调查的停止原因' }
    $full | Format-List application, planner, stop, assessment
    $full.hypotheses.'orders/pom.xml' | Format-List
    $full.steps | Select-Object number,ref,tool_status,@{n='choice';e={$_.decision.choice}},
        @{n='tool';e={$_.action.tool}},@{n='coordinate';e={$_.action.args.coordinate}},
        @{n='method';e={$_.action.args.name}},@{n='priority';e={$_.action.priority}},
        @{n='basis';e={$_.action.basis -join ','}} | Format-Table
    $full.gaps | Select-Object -First 2 | Format-List
    $full.usage | Format-List tool_calls, model_calls, peak_context_bytes
    $budget[1] = '2'
    $cut = python @cli @queryArgs @budget | ConvertFrom-Json
    $exit = $LASTEXITCODE
    [pscustomobject]@{exit=$exit; stop=$cut.stop; rounds=$cut.steps.Count; tools=$cut.usage.tool_calls} | Format-List
} finally {
    Pop-Location
}
```

先找到 `planner`。应该是 `offline-policy`。若看到别的值，不要把结果接到下表。再用手指从第二步的 `ref` 划到第三步的 `basis`，看新坐标第一次出现在哪里。第三步的 `choice` 是 9，`ref` 是 3。回到[选择动作](TOOLING.md#adapter)，解释两个编号为什么不同。

| 观察处 | 这次离线复跑 | 它还不能证明什么 |
| --- | --- | --- |
| 观察与动作 | `build`、`runtime`、`upstream`、`deployment`。第三次按 `demo:codec:2.1` 查，依据指向第 2 步 | 工具真的去查了，仍然缺同版原件和类加载记录 |
| 整次调查 | 14 次工具，0 次模型，`plan_exhausted`，`unverified` | 候选查完，没有给出迁移许可。4700 是每轮规划输入的字节限制，不能当成 Token 消耗 |
| 仅把工具上限调成 2 | 退出 3，`tool_limit`，记录 3 轮，工具只跑 2 次 | 第三轮有记录并不说明第三个工具已经执行 |

<details>
<summary>两次都看到 withdrawn。只看这个字段，能验收规划器已经按反证改查 2.1 吗？</summary>

不能。应用看过运行清单就可以撤回原假设。看第三步的 `action.args.coordinate`、`basis` 和 `tool_status`，再核对返回的缺口。第二次虽然也能撤回假设，却无法执行第三次取证。换成模型时还要检查动作是谁选的，参见[同一种撤回背后的三条路径](06-planning.md#observed)。

</details>

本次记录来自 2027-01-01 的 0.3.0 源码入口，样本 `snapshot_sha256` 前八位为 `14ee2860`，`evidence_sha256` 前八位为 `18e95fbd`。前缀仅供找记录，复核使用完整摘要。若本地版本或输入不同，按实际结果重新推导，别为凑到 14 步修改策略。该实验未验证模型质量、安装包、断点恢复或真实部署。

<a id="window"></a>
### 回读花掉一次工具，下一轮看得见吗

同事说“只要有编号，存过的原文随时都能调回来”。先区分两件事。应用把工具结果存进内存，规划者每轮只收到一个有大小上限的窗口。下面这次调查只想让规划者核对 2.0 源码里的 `boolean strict = true`。工具已经找到了它。**如果每一轮都放不下这段结果，允许再读十次有什么用？**

在[第二次实操](#investigate)的同一终端，沿用已解出的 `$old`。新开四次调查，使用随附测试的订单题和默认预算，只改每轮窗口的字节上限。用一个固定策略代替模型。第一次选 2.0 原件，下一轮若只有索引就请求回读观察 1，能在 `recent` 里复读原文才主动停止。先预测把 2,724 减到 2,723 会改变哪一列。

```powershell
Push-Location -LiteralPath "$old/app/src" -ErrorAction Stop
try {
    @'
import sys
sys.path.insert(0, "../tests")
from test_controls import Budget, run, select

def check(view):
    if not view["facts"]:
        return select(view, "upstream", coordinate="demo:codec:2.0")
    if not view["recent"]:
        return select(view, "recall", ref=1)
    assert "boolean strict = true" in str(view["recent"])
    return {"choice": 0, "reason": "verify"}

for limit in [2816, 2724, 2723, 1]:
    r = run(choose=check, budget=Budget(context_bytes=limit))
    step = r["steps"][-1]
    print(limit, r["stop"], r["usage"]["tool_calls"], len(r["facts"]),
          step.get("context_bytes"), step.get("recent"), step.get("compact"), step.get("tool_status"))
'@ | python -E -S -B -X utf8 -
    if ($LASTEXITCODE) { throw '请核对固定提交、样本和回读结果' }
} finally {
    Pop-Location
}
```

每行前四列依次是窗口上限、停止原因、工具执行次数、留下的事实条数。后四列看最后一轮的窗口字节、近期观察号、是否压缩索引、工具状态。`None` 表示该字段没有记录。

<details>
<summary>把两行 context_limit 并排，在哪一步才发现放不下？</summary>

| 上限（字节） | 工具次数 / 事实条数 | 最后一轮实际看到什么 |
| ---: | ---: | --- |
| 2,816 | 1 / 1 | 2,816 字节，保留观察 1 的原文，策略选 0，`planner_stop` |
| 2,724 | 1 / 1 | 缩短事实索引，省 92 字节。原文还在，仍选 0 |
| 2,723 | 2 / 1 | 1,630 字节，`recent` 为空。请求回读，工具状态为 `discarded` |
| 1 | 0 / 0 | 连第一次选择都容纳不了，没有交给策略的窗口 |

沿 `src/upgrade_agent/investigation.py` 的 `_window` 复查第三行。包含观察正文的两个版本都太大，于是换成索引和一个回读选项。这个较短的窗口已经装得下，`compact` 反而是 `False`。只检查这一个开关就会漏掉正文消失的情况。

再看 `Session.turn`。回读已计一次工具，内存里也确有原结果。程序预排下一轮窗口，优先放入观察 1 的原文也会超限，于是以 `context_limit` 停下。工具次数增加了，事实没增加，策略也没有拿到第三次选择机会。只看停止原因，又会把它同最后一行混淆。

这些边界只适用于这版序列化和这份输入。换个问题，连编号和余量占的字节都可能变。让 AI 改压缩算法时，要求它在临界值两侧展示实际交给策略的片段、仍可核对的出处和消耗。若只是把 `discarded` 改写成 `recalled`，仍缺下一轮能读到那行源码的证据。回到[两段原文的取舍](RETRIEVAL.md#context)，换一个需要反证才能答对的问题再试。

</details>

<a id="impact-audit"></a>
## 第三次实操，把同一行源码解释反

这一次替两组同事验收[明早的安排](HANDOVER.md#handover)。先拿到完整评审稿，再做两种相反的改变。一次换掉事实，检查建议会不会跟着变。另一次保留事实，只改调查者写出的方向，检查复核人能不能退回。

从工程根目录开始，用 PowerShell 7 在同一个终端逐段运行。仍需前面的 Python 与 JDK。这次把 0.4.0 源码和验收侧的三个脚本一起固定在提交 `858ffb0`。如果只核对应用版本，却调用工作区里的验收程序，最后一步可能得出相反的结果。

只把两个目标模块、批次、候选问题和合成材料作为调查输入。验收人单独运行初筛脚本。两个目录便于检查各自读了什么，不能替代进程权限隔离。

```powershell
$work = Join-Path $env:TEMP ("upgrade-review-" + [guid]::NewGuid())
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
New-Item -ItemType Directory -Path $work | Out-Null
$checkFiles = @('check_walkthrough.py','review.py','materials.py') | ForEach-Object { "examples/upgrade-investigation/$_" }
git archive --format=zip --output="$work/app.zip" 858ffb0 applications/upgrade-agent @checkFiles
if ($LASTEXITCODE) { throw '无法提取 0.4.0 和同版验收脚本' }
Expand-Archive -LiteralPath "$work/app.zip" -DestinationPath "$work/frozen" -ErrorAction Stop
$app = Join-Path $work 'frozen/applications/upgrade-agent'
$checker = Join-Path $work 'frozen/examples/upgrade-investigation/check_walkthrough.py'
$demo = Join-Path $app 'walkthrough'
$draft = Join-Path $work 'original.json'
$cli = @('-E', '-S', '-B', '-X', 'utf8', '-m', 'upgrade_agent')
$ask = @('review', "$demo/projects", '--rule', 'strict-default', '--environment', 'staging',
         '--module', 'orders/pom.xml', '--module', 'audit/pom.xml')
Push-Location -LiteralPath "$app/src" -ErrorAction Stop
try {
    $version = python @cli --version
    if ($LASTEXITCODE -or $version -ne 'upgrade-agent 0.4.0') { throw '请核对 0.4.0 源码' }
    $out = python @cli @ask --evidence "$demo/evidence"
    if ($LASTEXITCODE) { throw '完整调查未结束' }
    $out | Set-Content -LiteralPath $draft -Encoding utf8NoBOM
    $r = $out | ConvertFrom-Json
    $r.items | Format-Table module, alignment, behavior,
        @{n='构建';e={$_.build.status}},@{n='运行';e={$_.runtime.status}}
    $r.shared | Format-Table ref, owner, name, arity, line, consumers
    $r.items.coverage.entries | Format-Table name, ref, reachable, branches
    $r.investigation.branches | Format-Table caller, key, guard, call, line, basis
    $r.actions | Format-Table action, module, ref, check -Wrap
    ($r.actions | Where-Object action -eq 'test').cases | Format-Table entry, switches, check -Wrap
    $r.investigation.usage | Format-List tool_calls, model_calls
} finally {
    Pop-Location
}
```

从 `readOrder` 出发，`reachable` 列出沿候选边可达、已经展开的方法，含入口自己。这次是 9、10、12、13。对照 `readEvent` 的 12、13、16，两边共有 12 和 13。回查 `shared` 就能找到 `clean` 和单参 `read`。再看 `check_shared` 的顺序，能不能用[依赖方向](HANDOVER.md#shared)解释为什么先查 12？

这些编号只在本次调查内指向工具观察。上次的 9 是收据，这次的 9 是订单。`branches` 里的 0、1 则是从 0 数的下标。按它们找下一张表里的条件行，看看为什么同一个条件下会有两处调用。另一个入口 `readReceipt` 有没有经过这个条件？

在 `items` 里找审计这一项。构建那格 `no_comparable` 表示查到了树，没有可比制品。回读 `audit-maven-tree.json`，解码器只在测试范围出现。运行那格 `missing` 表示缺本批清单。现在让调查者只调用两次工具，再找一格 `unexamined`。三格都没有给出可比坐标，接手人分别该怎么做？

<a id="sub8"></a>
### 只让一份记录离开本批

为演示准备另一份合成输入。只在副本的清单里把订单运行记录划给另一批。保留所有文件和内容摘要，仍然查询原来的 `staging`。另做一次预算对照，使用原始材料。不要对真实记录自行重新标批次。

```powershell
$other = Join-Path $work 'other-batch'
Copy-Item -LiteralPath "$demo/evidence" -Destination $other -Recurse -ErrorAction Stop
$index = Join-Path $other 'manifest.json'
$manifest = Get-Content -Raw -LiteralPath $index | ConvertFrom-Json
$record = @($manifest.observations | Where-Object file -eq 'orders-runtime.json')
if ($record.Count -ne 1) { throw '样例登记不符' }
$record[0].environment = 'staging-b'
$manifest | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath $index -Encoding utf8NoBOM
Push-Location -LiteralPath "$app/src" -ErrorAction Stop
try {
    $otherResult = python @cli @ask --evidence $other | ConvertFrom-Json
    if ($LASTEXITCODE) { throw '异批对照未完成' }
    $otherResult.items | Format-Table module, alignment, behavior
    $otherResult.actions | Format-Table action, module
    $short = python @cli @ask --evidence "$demo/evidence" --max-tools 2 | ConvertFrom-Json
    if ($LASTEXITCODE -ne 3) { throw '请核对预算停止' }
    $short.stop
    $short.actions | Format-List
    $short.items | Format-Table module, alignment, @{n='运行';e={$_.runtime.status}}
    $short.investigation.usage | Format-List tool_calls, model_calls
} finally {
    Pop-Location
}
```

<details>
<summary>订单一行该撤回什么？审计的三种空白分别怎样交接？</summary>

第 12 行的条件同时控制 `Bridge.java` 第 14 行的读取和第 15 行传入的清理调用。收据的读取在另一份文件 `OrderReader.java` 第 15 行，不能借用这个条件。把 `test` 下每个用例的 `entry` 与入口的 `ref` 对上，只有 `readOrder` 的 `switches` 会列出 `codec.strict`。收据仍有一项单独的验证。

原题订单为 `affected`，先 `reconcile`，查清制品偏差。换成异批后，运行记录仍在磁盘上，本次却不能引用它。订单改为 `unknown`，先 `collect` 补本批证据。两个模块的 `behavior` 始终为 `unknown`。上游两端的源码没有跟着变。

审计构建的 `no_comparable` 要核实生产依赖路径和作用域。运行的 `missing` 要找同批运行清单。限两次工具时，订单先用完了两次机会。审计还没查，`unexamined` 要交回未查动作，不能声称已经查过却没找到。此时 `stop` 是 `tool_limit`，先 `resolve_stop`，不沿用完整稿里的改动建议。

</details>

<a id="sub9"></a>
### 让验收人试收两份稿

回到原题，把原件和独立判据留在验收侧。第一份稿按原样送检。第二份只交换对两个初值的解释，文件、行号、工具编号和“发生变化”的判断都保留。先打开两份源码各自的第 2 行，自行写下预期方向。

```powershell
Get-Content "$demo/evidence/v1.java", "$demo/evidence/v2.java"
python -X utf8 -B $checker $draft --originals $demo
if ($LASTEXITCODE) { throw '原稿未过初筛' }
$copy = Get-Content -LiteralPath $draft -Raw | ConvertFrom-Json
$pair = $copy.upstream.comparisons[0]
$pair.from, $pair.to | Format-Table file, line, value, ref
$pair.from.value = $true
$pair.to.value = $false
$wrong = Join-Path $work 'reversed.json'
$copy | ConvertTo-Json -Depth 50 | Set-Content -LiteralPath $wrong -Encoding utf8NoBOM
python -X utf8 -B $checker $wrong --originals $demo
"exit=$LASTEXITCODE"
$work
```

<details>
<summary>如果验收人只比较 changed 和引用行号，会怎样？这次验收能否替代第一章的九问复核？</summary>

两份都是 `changed = true`，行号都是 2。必须分别核对 `from` 与 `to`，才能分辨 `false → true` 和 `true → false`。本题验收程序以另存的方向和固定原件为准，原稿退出 0，反向稿因字面量不符退出 1。若退出 2，先核对输入、原件和程序参数，不能算抓到了这个错误。

这份初筛只用于原来的双模块演示。异批变体需要另按它的题面核对。即使原稿通过，还要复读建议，尤其检查有没有将“某行初值是开”写成“订单一定被拒绝”。[第一章的九问](01-task.md#independent-review)另有原始范围和判据，不能互相记成绩。

</details>

<a id="missing-calls"></a>
### 把依据抽掉，保留原结论

两条分支都写着 `basis = [9, 10]`。观察 9 应能解释订单如何读键、把值传给谁，观察 10 应能解释桥接方法怎样使用第二个参数。假设有人交稿时丢掉了观察 9 的全部调用，但保留观察编号、工具总数和分支表。先写下**你会不会接收**，再预测**这个版本的初筛会不会通过**。

```powershell
$copy = Get-Content -LiteralPath $draft -Raw | ConvertFrom-Json
$step = @($copy.investigation.steps | Where-Object { $_.action.args.name -eq 'readOrder' })
if ($step.Count -ne 1) { throw '请核对样例的订单入口' }
$step[0].result.calls | Format-Table line, name, property_key, argument_reads
$copy.investigation.branches | Format-Table caller, key, guard, line, basis
$step[0].result.calls = @()
$missing = Join-Path $work 'no-calls.json'
$copy | ConvertTo-Json -Depth 50 | Set-Content -LiteralPath $missing -Encoding utf8NoBOM
python -X utf8 -B $checker $missing --originals $demo
"exit=$LASTEXITCODE"
```

<details>
<summary>有两条分支、有两个真实编号，初筛也能找到双参方法，还少了哪一条联系？</summary>

删前，观察 9 的 `getProperty` 在第 9 行读到 `codec.strict`。第 10 行 `read` 的 `argument_reads` 把这个值交到下标 1，也就是第二个实参。删后，桥接方法里的条件还在。仅凭条件，无法排除上游传的是另一个键或一个常量。复读原件可以查清这件事，不能据此声称交来的工具记录完整。

我会退回这份稿。提交 `858ffb0` 的初筛却返回 0。沿着 `check_walkthrough.py` 的 `check_site` 看，它核对了分支表里的编号、条件和桥接方法的调用，没有回到订单入口核对那条传参记录。把这次漏检交给 AI 修时，要求它保留原稿通过，再让删掉调用的副本因缺依据被拒。只检查调用列表非空仍然不够，试试保留读取却改掉实参下标。

保持两份旧稿和原件不动，**只换验收脚本**。在工程根目录沿用本次实验的变量，从 `c212b6f`（应用 0.4.1）另取三份验收文件。这样工作区里的后续修订不会混进这次比较。原稿应仍返回 0，缺调用的副本应返回 1，指向 `getProperty`。

```powershell
git archive --format=zip --output="$work/recheck.zip" c212b6f @checkFiles
if ($LASTEXITCODE) { throw '无法提取同版验收脚本' }
Expand-Archive -LiteralPath "$work/recheck.zip" -DestinationPath "$work/recheck" -ErrorAction Stop
$recheck = Join-Path $work 'recheck/examples/upgrade-investigation/check_walkthrough.py'
foreach ($file in $draft, $missing) {
    python -E -S -X utf8 -B $recheck $file --originals $demo
    "$file exit=$LASTEXITCODE"
}
```

再做一次纸上反例。恢复全部调用，只把第 10 行 `read` 的参数个数（`arity`）改成 1，保留指向第二个实参的记录。即使每处引用都能找到，哪两个字段不可能同时成立？对照 `tests/test_upgrade_walkthrough.py` 里的“单参调用声称传了第二个参数”。

这次改变的是验收人能识别哪一种缺证。同一份原稿没有多做一次调用。若有人说“新调查者比旧版更会找资料”，这组对照恰好不能支持他。

</details>

本机使用 PowerShell 7.6.9、Python 3.14.9 和 OpenJDK 21.0.11，原题两模块共查 20 次工具，0 次模型。没有运行待查工程或实测预发布环境。原稿、异批材料与两份错稿分别保存在 `$work` 中。核对完再清理自己的实验目录。

<a id="reader-audit"></a>
## 账本复核，哪一条建议必须一起撤回

现在换到[第五章的账本](05-versions.md#readers)。把独立应用 0.5.0 的 `review` 交给同事验收。口头答复只有一句“两个入口可能拒绝，第三个不清楚”。你能据此决定哪一处先改吗？

先在纸上检查一组**刻意改过的答复**。保留同一份 `[1] [2]`。两个入口分别新建映射器，只在 `archive` 的读取器上显式**打开**检查。第三个入口 `injected` 用外部传来的映射器。没有部署记录。假定升级前后保留各入口的构造方式。

| 入口 | 因默认值改变而受影响吗 | 可能后果 | 转给同事的工作 |
| --- | --- | --- | --- |
| entries | 有条件风险 | 可能拒绝 | 核对旧消息与兼容要求 |
| archive | 不适用 | 可能拒绝 | 和 entries 一起关闭整个服务的检查 |
| injected | 未知 | 未知 | 补对象来源与实际配置 |

<details>
<summary>如果只比较可能后果，两行完全相同。至少拿哪几项记录才能判退这份答复？</summary>

用原计划找全三条入口。在 `items` 的 `coverage.entries` 找入口编号，再按 `readings` 的 `entry` 和末端调用 `ref`、`index` 找到对应的 `actions`。沿 `ref` 回到本轮 `investigation.steps` 那次已采纳的调用追查，按 `index` 在 `result.calls` 核实 `readValue` 的接收者。一个入口能走到多处读取，只核入口名可能配错建议。

两行的 `effect` 都可能是 `may_reject`。前者的 `impact` 是 `conditional`，要优先对照新旧默认和消息约定。后者是 `not_applicable`，两版都打开时就可能拒绝。让维护者验证显式开关是否保留，不能用两条“可能拒绝”批准全局放宽。第三条仍应补证。三条都不足以把模块的 `behavior` 改成已实测。

再试两种删法。只把 `archive` 改成使用来源不明的读取器，先把这一项改为补证，保留 `entries` 的优先回归。改回原调用，再撤掉新版 `_bindAndClose` 的配置检查依据，第 1622 行还在，却不能用它签发任何字符串路径的行为判断。此次缺的是共用依据，受影响的建议更多。

</details>

**在自己的副本复核。** 从工程根目录开始，按[准备步骤](#setup)核实 Python 与可信 JDK 21。以下取出 0.5.0 的合成测试，不需要另存的七份原件。先在测试文件里找一个改变对象的输入，再看它是否同时核对了判断与建议。

```powershell
$work = Join-Path $env:TEMP ("upgrade-readers-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $work -ErrorAction Stop | Out-Null
git archive --format=zip --output="$work\app.zip" 31fc3f4:applications/upgrade-agent
if ($LASTEXITCODE) { throw '无法提取 0.5.0' }
Expand-Archive -LiteralPath "$work\app.zip" -DestinationPath "$work\app" -ErrorAction Stop
Push-Location -LiteralPath "$work\app\src"
try {
    $cli = @('-E', '-S', '-B', '-X', 'utf8')
    $version = python @cli -m upgrade_agent --version
    if ($LASTEXITCODE -or $version -ne 'upgrade-agent 0.5.0') { throw '先核对应用版本' }
    Get-Content -Encoding utf8 ../tests/test_reading.py -ErrorAction Stop
    python @cli -m unittest discover -s ../tests -p test_reading.py -v
    if ($LASTEXITCODE) { throw '检查未通过' }
} finally {
    Pop-Location
}
```

确认输出里确有刚才选定的测试。若发现零项，先检查文件和程序版本。想看固定账本题的判据，到工程仓 `examples/upgrade-investigation/check_readers.py` 读 `inputs`、`check_sources` 和 `check_entries`。七份原件由维护者独立保管，准备器只导出调查输入。验收判据不能交给调查者。

<details>
<summary>怎样设计一条同版、同文件、同为 true 的错引，让只核版本和方向的验收程序通过？</summary>

在新版 `DeserializationFeature.java` 中，第 224 行是 `FAIL_ON_MISSING_EXTERNAL_TYPE_ID_PROPERTY`，检查外部类型标识所关联的属性是否缺失，也写了 `true`。把这段登记给本题，把真正的尾随检查第 246 行登记在另一个问题下。两个位置都存在，按版本检索还能找到正确的那一行。对照验收侧的 `foreign` 变体。

沿 `upstream.reading` 的依据回到原件。复核时要同时问，这个位置属于本题吗？枚举名与读取器检查的特性相同吗？答不出就撤回依赖它的判断和建议，保留原调用位置供下一位同事核实。假如只把旧的回归建议换个标题，仍让人全局关闭，这份改稿还得退回。

</details>

<a id="flash-check"></a>
## 不调用真实模型，能查清哪几种失败

先读[模型怎样选动作](TOOLING.md#adapter)和[两个进程共用额度](07-recovery.md#spending)。从 `AgentFlow-Cloud` 仓库根目录提取提交 `72efbce` 的独立应用 0.6.0。这次用随附的合成订单，模型和账户均由测试替代，SQLite 账本和竞争的进程是真的。无需开通服务、提供凭据或运行待查项目。

试着在运行前写下三个预测。只改部署批次，原题的外发核对值能否沿用？给一个合法编号，却不给可信计量，工具会不会执行？两个进程各需 60 微元，共用 100 微元，先拿到发送资格的进程立刻退出，第三个进程还能用多少？

```powershell
$work = Join-Path $env:TEMP ("upgrade-flash-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $work -ErrorAction Stop | Out-Null
git archive --format=zip --output="$work\app.zip" 72efbce:applications/upgrade-agent
if ($LASTEXITCODE) { throw '无法提取 0.6.0' }
Expand-Archive -LiteralPath "$work\app.zip" -DestinationPath "$work\app" -ErrorAction Stop
Push-Location -LiteralPath "$work\app\src" -ErrorAction Stop
try {
    $cli = @('-E', '-S', '-B', '-X', 'utf8')
    $version = python @cli -m upgrade_agent --version
    if ($LASTEXITCODE -or $version -ne 'upgrade-agent 0.6.0') { throw '先核对应用版本' }
    $query = @('review', '../walkthrough/projects', '--evidence', '../walkthrough/evidence',
               '--module', 'orders/pom.xml', '--rule', 'strict-default', '--show-flash-digest')
    foreach ($batch in 'staging', 'staging-b') {
        python @cli -m upgrade_agent @query --environment $batch
        if ($LASTEXITCODE) { throw "核对 $batch 失败" }
    }
    foreach ($file in 'test_flash.py', 'test_flash_cli.py', 'test_ledger.py') {
        python @cli -m unittest discover -s ../tests -p $file -v
        if ($LASTEXITCODE) { throw "检查 $file 失败" }
    }
} finally {
    Pop-Location
}
```

前两行各是一个摘要。`--show-flash-digest` 只作离线核对。三组测试依次为 9、4、6 项，共 19 项。再看测试名，找出 `explicit_selection`、`malformed_response`、`two_processes`。打开 `$work\app\tests` 下对应文件，一边找断言一边复算。只看到 `OK` 或者跑了零项，都不足以回答下面的问题。

<details>
<summary>换批次时没有动一份文件。哪一道检查能在请求前拦下旧许可？</summary>

这次两行摘要不同。沿 `flash.approval` 找参与计算的数据。部署批次在调查目标里，两份清单的摘要相同也不够。再看 `test_flash_cli.py`，它先取得原题的核对值，再保留这个值改问另一道题。要求出现 `model_approval`，并确认生成入口一次也没被调用。

把新摘要自动填回同一条命令会抹掉人工核对的意义。谁有权放行这一版材料、是否藏有私人信息或验收答案，都不能靠重新算一次摘要来回答。

</details>

<details>
<summary>工具调用都是零，怎样看出哪一笔已有费用依据？</summary>

`test_flash.py` 给了两种回信。第一种选择越界，计量完整。模型请求记一笔，工具不执行，输入 200、输出 30，按第七章的高价折算为 640 微元。第二种保留合法提议，撤掉用量。此时连模型的提议也不能采纳，估算费用未知，账本里的 `held` 仍占整笔预留。

把验收要求交给 AI 时，写清对第二种回信要同时核对工具次数为零、账本没有释放、调用端没有第二次发送。只查停止原因，会放过一种先执行再报错的实现。

</details>

<details>
<summary>两个进程同时申请，获准的那个退出了。第三个进程能把纸面余量花掉吗？</summary>

查 `test_ledger.py` 的 `compete`。两个进程先各自登记任务，在同一处等齐，再争同一个账本。恰有一个取得发送资格，另一个看到 `model_pending`。胜出的一方没有真的向外发送，故意停在账本记录为 `sending` 的时刻。

新进程只读到这一笔占用 60，账面剩 40，却没有结果能证明当时是否发出。保持未决时，第三个进程可新增的生成请求为零。这能验收跨进程的费用保护。要验收模型服务确实只收到一次，还得另外拿到接收方的记录。

</details>

<a id="entry-check"></a>
## 收据实操，选中了就算查过吗

这次同事给你订单模块、环境和升级版本，只用中文描述业务，没有给出类名、方法名或配置键。先写下三种情况在报告里应该有何不同。

1. 找到了收据读取的位置，沿调用者实际展开。
2. 已经选对入口，还没来得及展开。
3. 换成另一个业务，连可辩护的选择也没有。

从工程根目录开始，在同一个 PowerShell 7 终端逐段运行。按[准备步骤](#setup)确认 Python 与可信 JDK 21。这里只取出独立应用 0.7.0，读随附的合成快照，三次都不调用模型。每次的摘要和调查记录取自同一份评审稿。

```powershell
$work = Join-Path $env:TEMP ("upgrade-entry-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $work -ErrorAction Stop | Out-Null
git archive --format=zip --output="$work\app.zip" 1074d414d782b4baf63cc678421c62b2ddcb699a:applications/upgrade-agent
if ($LASTEXITCODE) { throw '无法提取 0.7.0' }
Expand-Archive -LiteralPath "$work\app.zip" -DestinationPath "$work\app" -ErrorAction Stop
Push-Location -LiteralPath "$work\app\src" -ErrorAction Stop

$query = @('-E', '-S', '-B', '-X', 'utf8', '-m', 'upgrade_agent', 'review',
           '../walkthrough/projects', '--evidence', '../walkthrough/evidence',
           '--module', 'orders/pom.xml', '--environment', 'staging',
           '--from', 'demo:codec:1.1', '--to', 'demo:codec:2.0',
           '--discover-call', '--include-summary', '--question')
$question = '升级会影响收据读取吗？'
$full = python @query $question | ConvertFrom-Json
if ($LASTEXITCODE -or $full.kind -ne 'upgrade-review' -or $full.application -ne '0.7.0') {
    throw '请核对应用版本和退出码'
}
$full.summary
$run = $full.investigation
$run.steps | Select-Object number,ref,@{n='tool';e={$_.action.tool}},decider,tool_status | Format-Table
$coverage = $full.items[0].coverage
$coverage.discovery.attempts | Format-List
$coverage.entries.sites | Format-List
```

在摘要里找 `#7[0]`，再到代码位置核对。第 5 步列出两个调用，第 6 步定位入口，第 7 步展开。第 8 步 `defer` 表示不再选取其他位置。它有编号，状态却是 `deferred`，没有调用工具取得新证据。因此记录有 11 步，工具只用了 10 次。先预测下面两个下标是否应该相等。

```powershell
$steps = $run.steps
$catalog = $steps | Where-Object ref -eq $coverage.discovery.catalog
$catalog.result.symbols | Format-Table index,caller,name,receiver,line,matches
$attempt = $coverage.discovery.attempts[0]
$probe = $steps | Where-Object ref -eq $attempt.focus
$body = $steps | Where-Object ref -eq $attempt.follow
$probe.action.args.index
$probe.result.call_index
$body.result.calls[$attempt.index] | Format-List
```

<details>
<summary>为什么目录里选中的调用下标是 3，回到展开记录里却是 0？</summary>

从零开始数。在整个 `OrderReader.java` 的调用索引里，前面有 `parseBoolean`、`getProperty` 和桥接对象的 `read`，收据调用是第四处。目录只列出其中两个候选，仍保留各自在文件内的下标。选中收据，工具回到第 13 行声明的 `readReceipt`。只数这个方法里的调用，第 15 行的 `codec.read` 是第一处。因此 `#7[0]` 指观察 7 的第一个调用。

要求 AI 把模块、文件、入口、接收对象及参数数量逐一对回去。若直接拿 3 去索引这个方法，会越界。换成有四处调用的方法，还可能读到另一处真实调用，交出看起来可信的错引。回看[两处同名调用](04-calls.md#business-entry)。

</details>

<a id="sub14"></a>
### 先减工具，再换问题

先只把工具上限减到 6。最后一次还原默认上限，只改变问题。不要把这两份稿与第一份稿拼起来。

```powershell
$short = python @query $question --max-tools 6 | ConvertFrom-Json
if ($LASTEXITCODE -ne 3 -or $short.kind -ne 'upgrade-review') { throw '请查停止原因和实际交件' }
$short.stop
$short.items[0].coverage.discovery.attempts | Format-List
@($short.items[0].coverage.entries[0].sites).Count
$short.actions.action

$other = python @query '升级会影响积分兑换吗？' | ConvertFrom-Json
if ($LASTEXITCODE -or $other.kind -ne 'upgrade-review') { throw '请核对第二题' }
$other.stop
$other.items[0].coverage.discovery | Format-List
$other.investigation.usage.model_calls
Pop-Location
```

<details>
<summary>两次都没有查证到业务调用，能交同一条补查建议吗？</summary>

收据题退出 3，`tool_limit`。选择记录里 `focus` 是 6，`follow` 空，`sites` 数量为零。入口声明还在，但尚无展开观察。稿件只建议先处理停止原因。不能拿第一份稿的第 7 笔来补这次调查。

积分题退出 0，`plan_exhausted`。两处候选仍在，但 `attempts` 为空，`status` 是 `deferred`。此时应向业务方核实积分兑换的叫法、模块和可查范围。多给十次工具也不会凭空增加线索。两份都不能据此写“升级没有影响”。

回到[选错入口的推演](CHOICE.md#reconsider)。这三次验证了离线选择、执行和未查交接。它们没有让真实模型读一次题，更没有计量同事少花了几分钟。

</details>

<a id="feedback"></a>
## 收据查对了，复核人为什么还要退稿

这次你来验收。原委托要求核对订单、审计两个模块的版本，另查订单中直接读取收据的调用。验收人独立读过 `OrderReader.java`，要核实第 15 行的 `codec.read`。转交委托时漏掉了审计模块。程序会把自己收到的任务做完，谁能发现丢了半句？

从工程根目录另开 PowerShell 7，按[准备步骤](#setup)核对环境。以下只在临时目录用 0.8.0 离线调查，保留原稿。先按转交后的小范围发问，验收清单不进调查。

```powershell
$lab = Join-Path $env:TEMP ("upgrade-check-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $lab -ErrorAction Stop | Out-Null
git archive --format=zip --output="$lab\app.zip" 549cee98d81d7e44ea33b826fbe878e10b838c5a:applications/upgrade-agent
if ($LASTEXITCODE) { throw '无法提取 0.8.0' }
Expand-Archive -LiteralPath "$lab\app.zip" -DestinationPath "$lab\app" -ErrorAction Stop
Push-Location -LiteralPath "$lab\app\src" -ErrorAction Stop
$app = @('-E', '-S', '-B', '-X', 'utf8', '-m', 'upgrade_agent')
python @app review ../walkthrough/projects --evidence ../walkthrough/evidence `
    --module orders/pom.xml --environment staging --from demo:codec:1.1 --to demo:codec:2.0 `
    --discover-call --include-summary --question '升级会影响收据读取吗？' > report.json
if ($LASTEXITCODE) { throw '请核对原稿' }
(Get-Content -Raw -Encoding utf8 report.json | ConvertFrom-Json).summary
$form = python @app feedback report.json | ConvertFrom-Json
if ($LASTEXITCODE -or $form.review.application -ne '0.8.0') { throw '请核对模板和版本' }
$form.review | Format-List
```

从模板读出本稿的模块范围。回到摘要核对第一条建议 `actions[0]`，观察 1 是构建选中的 2.0，观察 2 是运行清单里的 2.1。现在模拟验收人写一条漏查意见，同时采纳“先查版本差异来源”这条建议。把原委托里的两个模块和一处调用单独填进 `expected`。没测真人工时，保留空值。

```powershell
$form.reviewer = 'simulation'
$form.expected = @{
    source = '原委托与源文件复读'
    modules = @('orders/pom.xml', 'audit/pom.xml')
    sites = @(@{ module='orders/pom.xml'; file='orders/src/main/java/demo/orders/OrderReader.java'
                  line=15; receiver='codec'; name='read'; arity=1 })
}
$form.changes = @(@{ kind='missed'; module='audit/pom.xml'; action_index=$null
                     evidence='audit/pom.xml:4'; decision='核实授权后补查审计模块的构建与运行版本' },
                  @{ kind='adopt'; module='orders/pom.xml'; action_index=0
                     evidence='#2'; decision='先核对订单模块的运行版本和构建版本为何不一致' })
$form | ConvertTo-Json -Depth 30 | Set-Content -Encoding utf8 notes.json
$check = python @app feedback report.json --notes notes.json --include-summary | ConvertFrom-Json
if ($LASTEXITCODE) { throw '请核对原稿与复核件' }
$check.summary
$check.coverage | Format-List
$check.review.sha256 -eq (Get-FileHash report.json -Algorithm SHA256).Hash
```

最后给原稿的**副本**多加一个换行。仍然是合法的 JSON。先预测能否继续用刚才的复核意见。

```powershell
Copy-Item -LiteralPath report.json -Destination copy.json
Add-Content -LiteralPath copy.json -Encoding utf8 -Value ''
python @app feedback copy.json --notes notes.json
$LASTEXITCODE
Pop-Location
```

<details>
<summary>一处命中、一个模块漏查，两个数字能同时成立吗？换行又改变了什么？</summary>

对照独立委托，`matched_sites` 能回到收据的展开记录 `#7[0]`，位置覆盖 1/1。`missing_modules` 仍有 `audit/pom.xml`，模块覆盖 1/2。两份稿若收到同一份缩小后的委托，就可能一起漏掉它。不要从它们列出的模块反推原委托。订单组可以先查版本差异的来源。整份稿仍需补证，复核程序不会自动扩大授权或补跑。

再读 `actions[2]`。上游的 `Options.strict` 初值从 `false` 改成 `true`。要按默认值推断风险，先证明收据用的是这个选项、没有显式覆盖，再用同一输入对照两个版本。原稿说“本批加载尚未对齐目标”，这里应改成“运行清单列出 2.1，实际加载待核”。回到[两道留出的题](01-task.md#matched-work)看这句话为何会误导接手人。

文件摘要比对返回 `True`，说明复核件指向保留的那份原稿。换行改变了文件字节，副本复用原意见被拒绝，退出 2。摘要也不能证明验收人选对了行。回读 `audit/pom.xml` 第 4 行能核实模块名，漏查要靠原委托和调查范围的差异来证明。再核对这次复核是谁完成的。模拟工时不能填入真人复核成本。

</details>

<details>
<summary>再换一张验收单。没交清单和明确说没有目标，程序能把它们都记成“零遗漏”吗？</summary>

只保留一条给订单组的补充线索。用 `expected = null` 表示没交清单，结果为 `unassessed`，遗漏还没评。若写明清单来源和订单模块，`sites` 明确给空数组，结果会标出 `no_target`，第 15 行进入 `extra_sites`。这里故意让判据与原件冲突，复核人应该回查原委托，不能让填错的清单抹去一处真实调用。

在 0.8.0 的 `tests/test_feedback.py` 里找 `test_no_checklist_is_different_from_explicit_no_target`。回看[续借题](EXPERIMENT.md#semantic-choice)，只有独立确认确实没有目标的那组，才能检验拒选干扰项是否正确。

</details>

<a id="local-review"></a>
## 不给现成清单，自己交接一份收据评审

这次只授权合成订单模块的生产 Java 和构建声明。目标仍是调查收据读取。维护者给出候选版本对 `demo:codec:1.1` 到 `demo:codec:2.0`，没有提供实际部署记录。你要把准备材料、调查和验收分开，试着在**不手填 JSON** 的情况下保住原稿和补证意见。

没有工程副本也能做。先遮住解答，用下面三条记录写一份交接意见。哪些文件可以交出去？谁去补哪一份材料？如果复核人只读过原稿，没有独立清单，能勾选“没有遗漏”吗？

| 停在哪一步 | 手里有什么 |
| --- | --- |
| 核范围 | `pom.xml` 483 字节，生产代码 `OrderReader.java` 475 字节，另有生产配置一份、测试文件两份 |
| 查原件 | `pom.xml` 第 12 至 15 行声明 `demo:codec:2.0`，还引用了另一个模块 `bridge`。收据入口第 15 行调用 `codec.read` |
| 看工作单 | 建议 1 请补同批记录。构建观察 1 与运行观察 2 都没找到相应清单。没有交付上游原件 |

有本地工程时，分清两个提交。工具用独立版 0.9.1，待查材料固定为另一个提交里的合成项目。0.9.0 也在这组材料上得到相同的关键结果。下面在仓外用 PowerShell 7，准备好 Python 3.10+、pip、setuptools 64+、wheel、可信 JDK 21、设置好 `JAVA_HOME`，并具备普通完整的本机 Git 仓。只构建可信调查工具，不运行待查工程。先把示例路径换成自己的工程仓。

```powershell
$repo = 'D:\work\AgentFlow-Cloud'
$tool = Join-Path $env:TEMP ("direct-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $tool -ErrorAction Stop | Out-Null
git -C $repo archive --format=zip --output="$tool\tool.zip" d181e50672d9379222cd11e432d6a088190e3394:applications/upgrade-agent
if ($LASTEXITCODE) { throw '请确认本机有指定的应用提交' }
Expand-Archive -LiteralPath "$tool\tool.zip" -DestinationPath "$tool\app" -ErrorAction Stop
Set-Location -LiteralPath "$tool\app"
python -m pip wheel --no-index --no-deps --no-build-isolation -w "$tool\dist" .
if ($LASTEXITCODE) { throw '请核对本机的离线构建环境' }
$wheel = (Get-Item "$tool\dist\upgrade_investigation_agent-*.whl" -ErrorAction Stop).FullName
python -m venv "$tool\venv"
if ($LASTEXITCODE) { throw '未能创建虚拟环境' }
& "$tool\venv\Scripts\python.exe" -m pip install --no-index --no-deps $wheel
if ($LASTEXITCODE) { throw '应用未装好' }
$agent = Join-Path $tool 'venv\Scripts\upgrade-agent.exe'
Set-Location -LiteralPath $tool
```

也可换成本机获准的练习仓。把 `$repo` 换成获准仓根目录，`$rev` 和 `$scope` 换为受信任的完整提交号和一个含 `pom.xml` 的模块目录。按自己的委托填写版本、业务问题和批次。此时只比较交接过程，文件数、行号和观察编号以自己的原件为准。

```powershell
$version = & $agent --version
if ($LASTEXITCODE -or $version -ne 'upgrade-agent 0.9.1') { throw '先核对应用版本' }
& $agent doctor
if ($LASTEXITCODE) { throw '请核对安装环境与 JDK' }
$lab = Join-Path $env:TEMP ("receipt-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $lab -ErrorAction Stop | Out-Null
$rev = '69a5a3ada4653527d654877ca86d4e2880314dee'
$scope = 'applications/upgrade-agent/walkthrough/projects/orders'
$pick = @('prepare', $repo, '--commit', $rev, '--scope', $scope)
& $agent @pick --out "$lab/snapshot"
```

先看预览。核对文件名、大小和排除项，第一次故意输入 `n`。再看退出码和目录是否存在。

```powershell
$LASTEXITCODE
Test-Path -LiteralPath "$lab/snapshot"
```

确认因取消而退出，退出码为 2 且没有新快照，再运行一次准备命令。核对范围后输入 `y`。现在换调查者接手，只交快照。先读它列出的声明，再输入起点 `demo:codec:1.1`、目标 `2.0`、问题“升级会影响收据读取吗？”。批次回车沿用 `candidate`，核对委托后确认。

```powershell
& $agent @pick --out "$lab/snapshot"
if ($LASTEXITCODE) { throw '请核对授权范围与原件' }
& $agent review "$lab/snapshot" --guided --out "$lab/report"
if ($LASTEXITCODE) { throw '先核对停止原因和已保存的记录' }
Get-Content -LiteralPath "$lab/report/review.md" -Encoding utf8
```

最后当一回模拟验收人。请先在工作单里找一条你认可的建议和一处观察。下面的命令读完整原稿。先记下原稿摘要，再选“模拟”，录入一条带依据的意见。用时未测就留空。不要把引导里的示例当成独立判据。

```powershell
$original = "$lab/report/review.json"
$before = (Get-FileHash -LiteralPath $original -Algorithm SHA256).Hash
& $agent feedback $original --guided "$lab/check"
if ($LASTEXITCODE) { throw '请检查复核输入，取消时不应交付意见' }
Get-Content -LiteralPath "$lab/check/feedback.txt" -Encoding utf8
$before -eq (Get-FileHash -LiteralPath $original -Algorithm SHA256).Hash
```

<details>
<summary>原件少了什么？既然构建声明里有目标版本，能否把补证意见改成“暂缓升级，已在运行新版”？</summary>

预览只取 `pom.xml` 和 `OrderReader.java`，共 958 字节。两份测试文件和一份生产配置未交付。程序能回到第 15 行的收据读取，也能核对构建声明里的 2.0。起点 1.1 来自本题，2.0 出现在声明里，两个数都不能证明这批部署实际加载了哪个版本。共享库源码、同批构建树、运行清单和上游原件也没有交给它。

我会选“采纳”，选建议 1，引用构建观察 1，写“请构建负责人先补同批解析树，再核对运行清单和加载来源”。选完成，两次用时留空，核对后确认保存。最后的 `True` 只说明反馈前后保留的原稿字节一致。这里没有另交独立位置清单，反馈仍标明“尚未评估遗漏”。若反馈程序悄悄从原稿复制一份应查清单，这个反例就能把它验出来。

要拿这套流程做真人对照，再回到[接手人到底省了几分钟](01-task.md#ready-for-work)。让对方先用原办法独立交卷，别把这里已经读过的答案当成新题。

</details>

**原稿里有第 6 步，为什么复核菜单从 5 跳到了 7？** 先别补号。沿用原稿，用下面几行查看每一步的动作和依据，不必再问一次 Agent。

```powershell
$run = (Get-Content -LiteralPath $original -Raw -Encoding utf8 | ConvertFrom-Json).investigation
$run.steps | Format-Table number,ref,tool_status,@{n='tool';e={$_.action.tool}},
    @{n='basis';e={$_.action.basis -join ','}}
($run.steps | Where-Object { $_.action.tool -eq 'catalog' }).result.symbols |
    Format-Table caller,line,receiver,name,index
```

<details>
<summary>用第 3、4、5 步解释第 6 步。再给工具多看一份配置，目录里的候选会增加吗？</summary>

目录 3 列出四处，4 定位到文件里的第四个调用，5 展开 `readReceipt`。6 引用前三步，记录程序决定不再挑选其他位置。`deferred` 没有新增工具证据。复核人能引用观察 5，不能拿 6 证明其他位置都不受影响。剩下的版本和依赖检查仍照常进行。

复跑时还做过一组对照，限上述合成项目。两个工具版本分别使用同一问题和同一材料提交，结果相同。准备时只多批准那份 18 字节的演示配置 `orders.properties`，在新目录分别保存快照和评审稿。材料从 958 增至 976 字节，目录从四处减为三处。为什么？

对照两份目录，少了第 9 行的 `options.getProperty`。现在能把它和配置里的键对应起来，`discovery.retrieve` 把它当作配置线索，不再作为待挑选的业务调用。第 15 行的收据调用仍在。若只盯着目录总数，就会把分类变化误报成漏查。对于自己的项目，仍按原授权准备，不因演示需要扩大配置范围。

</details>
