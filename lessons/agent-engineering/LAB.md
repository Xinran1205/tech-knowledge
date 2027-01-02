# 本机实验手册 · 先选要验证的故障

**只想体验一次产品，做下面的[收据评审](#local-review)就够了。** 从一份本地 Git 项目出发，交回一张能读的工作单，再给原稿留一条可回查的补证意见。用的是教学项目，不会启动待查服务，不需要模型密钥。没有工程副本也可以拿每组给出的输入和观测值做纸面验收。

这里有两种任务。初次使用者学的是“怎么送审”。想审查实现的人可以另选下面某一组历史故障实验，逐个验证工具怎样出错。**各组单独开始，组内按顺序执行。** 老版本的命令和输出只适用于指定的教学样本。

| 你想验证什么 | 选哪一组 | 最后核对的东西 |
| --- | --- | --- |
| 送出一份委托，留下一条意见 | [初次试用](#local-review) | 工作单、原始记录、独立反馈 |
| 声明、构建和机器清单不一致，改一字节能否骗过程序 | [历史实操一](#setup)到[换件](#reject) | 版本来源、原件被拒绝的具体原因 |
| 记录上有第三步，工具真的跑了吗 | [历史实操二](#investigate)和[上下文窗口](#window) | 实际查过的版本和下一轮看到的正文 |
| 位置全对，解释却反了 | [历史实操三](#impact-audit)和[删掉调用](#missing-calls) | 原稿、错稿和验收程序各自的错误 |
| 两个入口都可能拒绝，为何不能一起改 | [读取器复核](#reader-audit) | 对象、开关与应撤回的建议 |
| 没有付费调用，能否测账本 | [离线费用实验](#flash-check) | 发送、工具执行和额度占用 |
| 找到了入口，为什么还有遗漏 | [收据选点](#entry-check)和[独立复核](#feedback) | 方法展开证据和原委托的范围 |

本页实操使用 Windows PowerShell 7、Git、Python 3.10 或更高版本和可信 JDK 21。`JAVA_HOME` 要指向这个 JDK。安装实验另需本机已有 pip、setuptools 64 以上和 wheel。命令只在仓外临时目录中构建可信工具或运行随附的离线样例。历史版本取自本机工程仓，缺指定提交就停在该组，别换另一个版本套用预期数字。

代码块里的 `$lab`、`$work` 等是当前终端记住的变量。把同一组放在一个终端执行，遇到与预期不同的报错，保留输出并停止这组。做完只清理自己新建的临时目录，保留原仓库和原始材料。

<a id="local-review"></a>
## 不给现成清单，自己交接一份收据评审

订单团队想升级一个负责读取数据的库。它既能读订单，也能读收据。今天维护者只问**“升级会影响收据读取吗？”** 这次你先做准备人，再做调查者，最后模拟独立复核。目标是把一个普通项目交给 Direct，收到可以交接的补证意见，全程不手填 JSON。

材料来自随应用保存的一份合成 Git 项目。委托写的是从 `demo:codec:1.1` 到 `demo:codec:2.0`。冒号分开的三段依次是组织、库名、版本号。1.1 是委托给定的比较起点，2.0 是要评估的目标。**这两个数字没有宣称服务器现在就在用哪个版本。**

本轮只批准该模块的 Maven 构建描述和生产 Java 文件。没批准测试和配置，没提供部署记录或上游源码。先看这张纸面输入单。没有工程副本也能据此写意见，并到下方折叠区核对。

| 停在哪一步 | 手里有什么 |
| --- | --- |
| 预览可选文件 | 构建描述 483 字节、读取程序 475 字节，另有生产配置一份、测试两份 |
| 核对获准原件 | 构建描述声明了编解码库 2.0，还依赖另一模块的桥接库。收据入口会调用 `codec.read` |
| 收到工作单 | 建议 1 请补同批记录。构建观察 1 与运行观察 2 都没找到对应清单 |

先写三项。批准导出的总字节数，能否据此判断实际加载的版本，下一位同事要补的第一份材料。若复核者只读过原稿，没有独立清单，能否勾选“没有遗漏”？

<a id="local-install"></a>
### 第一步，在项目之外安装工具

打开仓库之外的新 PowerShell 7 终端。确认本机有 Python、pip、setuptools 64 以上、wheel、Git、可信 JDK 21，`JAVA_HOME` 已指向它。这里用普通、完整的本地工程仓。只要把下一段第一行换成自己的 `AgentFlow-Cloud` 仓根目录，就能取出随附的合成项目。

本组固定两个提交。一个提供可信调查工具 0.9.1，另一个提供待查材料。第一段只构建调查工具。它在新临时目录中生成安装包，再装入独立 Python 环境，最后把可执行程序的位置记在 `$agent`。不在待查目录中安装，不运行待查项目。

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

<a id="local-preview"></a>
### 第二步，先看预览，第一次故意取消

下面先核对工具版本、运行 `doctor` 检查环境，然后以提交号和模块范围发起准备。预览列出文件、大小和排除类别。**第一次在确认提示输入 `n`**，看仅预览是否已经留下正文副本。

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

取消后立刻在同一终端查状态码和目标目录。

```powershell
$LASTEXITCODE
Test-Path -LiteralPath "$lab/snapshot"
```

应看到 `2` 和 `False`，并确认退出原因是用户取消。只看到退出码 2 也可能是参数错误。若已经出现快照目录，先停下核对，别覆盖它。

<a id="local-submit"></a>
### 第三步，确认范围后把快照交给调查者

下面第一条命令会再次出现预览。核对范围，确认只有获准的构建描述和生产 Java 后输入 `y`。程序才会导出并登记文件摘要。第二条业务命令 `review` 接收快照，下面是引导时要填的内容。

| 提示要你提供什么 | 本题怎样回答 |
| --- | --- |
| 选择模块 | 若出现选择，选刚导出的订单模块 |
| 起点 | `demo:codec:1.1` |
| 目标版本 | `2.0` |
| 业务问题 | 升级会影响收据读取吗？ |
| 批次 | 直接回车，沿用 `candidate`，表示预评估 |

核对委托后确认，最后一行会显示工作单。若确认前发现范围不对，可按提示输入 `!` 退出。

```powershell
& $agent @pick --out "$lab/snapshot"
if ($LASTEXITCODE) { throw '请核对授权范围与原件' }
& $agent review "$lab/snapshot" --guided --out "$lab/report"
if ($LASTEXITCODE) { throw '先核对停止原因和已保存的记录' }
Get-Content -LiteralPath "$lab/report/review.md" -Encoding utf8
```

**现在先看工作单。** 找到收据入口和读值动作，再查建议 1 所依据的观察。构建描述里有 2.0，和拿不到构建工具选出的实际版本，可以同时成立。若程序没有交出可读工作单，先保留完整记录，核对交付种类和停止原因，不要为了补文件重复发起调查。

<a id="local-opinion"></a>
### 第四步，给同一份原稿加一条可追溯的意见

`review.md` 给人阅读。`review.json` 是同一次调查的完整记录，包含工具观察。下面由 `feedback` 读取后者。先记下原稿摘要，用引导选择“模拟”，选一条建议及其观察，填入你的决定。没有测过的时间留空。选择完成并确认保存。最后两行会打印反馈文本，检查原稿有没有被改动。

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

<a id="local-observations"></a>
### 选做，原稿有第 6 步，复核菜单为什么从 5 跳到了 7

沿用刚才的终端和原稿。这一段只显示已有的步骤和调用目录，无须再发起调查。`number` 是过程的先后次序，`ref` 用来引用观察，`tool_status` 说明有没有取得新证据，`basis` 列出本次选择所依据的历史观察。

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

<a id="local-exit"></a>
### 到这里结束试用，或者换成获准的练习项目

安装版 0.9.1 和 0.9.0 在上述合成材料上得到相同的关键结果。工作目录由 `$tool` 指出，交付目录由 `$lab` 指出。保留需要的快照、原稿和复核意见后即可关闭终端。本次模拟不提供真实维护者用时，也不验证生产部署。

换成自己的获准练习仓时，保留已安装工具，从**第二步**重新开始。将 `$repo` 改为练习仓根目录，将 `$rev` 改成获准的完整提交号，将 `$scope` 改成含 `pom.xml` 的获准模块目录。先让项目负责人确认选中文件不含凭据、内部秘密和复核答案。多模块项目要明确选定获准模块，别为了得到结果擅自放宽范围。按自己的委托填版本和业务问题。文件数量、调用位置和建议编号都要重新核对。

以下内容只用于复查特定历史故障。日常送审不需要降级，也不需要重做这些对照。

<a id="setup"></a>
## 只取一份能离线运行的应用

**历史实操一，订单会怎样处理多出来的输入？** 假设发布单上写着“编解码库升级到 2.0 后，预发布的订单服务会按新版默认值检查尾随输入”。比如只想读一个数字，却收到了 `10 20`。读完 `10` 以后还管不管后面的 `20`？

你要沿订单读取入口 `readOrder` 找到判断条件，再查哪一版库可能负责读取。最后交一条有原件依据的签字意见，附上一个会让你改判的条件。这组只运行调查程序，**没有亲自把这两个数字传进待查服务**。

在工程仓 `AgentFlow-Cloud` 根目录打开新的 PowerShell 7。下面直到[第一组交接](#handoff)都在同一终端完成。先核对环境。

```powershell
$PSVersionTable.PSVersion
git --version
python --version
if (-not $env:JAVA_HOME) { throw '请先设置 JAVA_HOME' }
& "$env:JAVA_HOME\bin\java.exe" --version
```

这组取提交 `69a5a3a` 的独立应用源码，解到一个新临时目录。Git 只提取指定提交里已经保存的内容，当前工作区未提交的改动不会混进来。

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

先做一个小对照，确认你能分清“检查过，没有这种线索”和“根本没检查”。这里用 Jackson 样例，先查有几个文件还在导入旧的数据绑定包。`inspect` 把结果写到标准输出，下面用变量接住。`$LASTEXITCODE` 是刚刚结束的程序交回终端的状态码。这个成功样本应为 0，然后才能把 JSON 文本转成可以按字段读取的对象。

```powershell
$out = python @cli inspect ../demo --config ../limits.json
if ($LASTEXITCODE) { throw 'inspect 失败，先读终端错误' }
$i = $out | ConvertFrom-Json
$i.projects.invoices.legacy_import_files | Format-List
$i.projects.summary | Select-Object files_checked, candidates | Format-List
Get-Content ../demo/invoices/src/main/java/Invoice.java
```

发票项目 `invoices` 的旧导入命中文件数是生产代码 1、测试 1、其他 0。主代码里有两次旧数据绑定包导入，但它们来自同一个文件，计数仍是 1。独立注解包另算，不能见到旧包前缀就整页替换。

另一个项目就叫 `summary`。它的 `files_checked` 是 1，`candidates` 为空。现在你能确认扫描过一份文件，没找到这几类线索。至于其他文件、实际加载的库和线上行为，凭这次输出都答不了。

<a id="entry"></a>
## 从订单入口追到分支

现在换到订单服务。`$p` 指向三个项目的冻结快照，`$e` 指向补充证据，包含库的原文和部署材料。方法名后的 `/2` 表示接收两个参数。先用 `trace` 让应用列出从订单入口能走到哪些方法。重点找两条同名的 `read`，看接收对象和进入条件是否一样。

```powershell
$p = '../walkthrough/projects'
$e = '../walkthrough/evidence'
$trace = @('trace', $p, '--evidence', $e, '--config', '../limits.json')
python @cli @trace --method readOrder/2
if ($LASTEXITCODE) { throw 'trace 失败，核对输入和 JDK 21' }
```

输出首行应有 `codec-transition`、`upgrade-trace/1`、`0.2.0` 和 **91 条记录**。声明、调用位置和关联都计入记录数。三个项目分别是共享库 `lib`、订单 `orders`、审计 `audit`，各有 5、5、3 份原件，另有 7 份补充材料。

沿索引先看订单入口把哪个开关交给桥接库。再看桥接库什么时候调用解码器，什么时候只清理文本。下面同时展示程序和两套配置，便于与表格逐项核对。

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

生产目录的配置是 `true`，测试目录是 `false`。两种写法都可能存在，我们仍没看见预发布环境实际传入的 `options`。同一个订单文件还有一个容易混入的读取，它属于收据入口 `readReceipt`。拿那一处直接读取来证明订单一定走解码器，也会判错。

<a id="versions"></a>
## 找到可以抄进复核单的地址

同事还会追问，“刚才看的规则是哪一版的？”先把问题、项目和环境固定下来。`strict-default` 是本题编号，问的是**使用默认设置时**严格检查是否改变。`staging` 是要核对的预发布环境。去掉只显示单个方法的筛选，读完整记录。先看规则，再看订单模块引用的版本从哪里来。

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

问题从 `demo:codec:1.1` 比到 `demo:codec:2.0`，分别叫起点和目标。上游原文可复核（`reviewable`），订单的运行版却未确认（`unconfirmed`）。两者并不冲突。

先看两条声明。桥接库把 1.1 标成可选依赖（`optional`），不能据此断言所有下游都会带入它。订单模块自己声明了 2.0。再看下面两份独立材料。构建树记录**依赖工具选了什么**，运行清单记录**环境里列有哪些文件**。后者仍不能证明某个进程实际加载了哪一个。

| 观察来自哪一层 | 与问题的关系 | 原件里的位置 |
| --- | --- | --- |
| `maven-tree` 构建解析树 | `to`，选中了目标版本 | `orders-maven-tree.json` 的 `/children/1` |
| `runtime` 运行清单 | `other-version`，列出了其他版本 | `orders-runtime.json` 的 `/artifacts/2` |

斜线分隔的地址叫 JSON Pointer。数组从 0 数，`/artifacts/2` 就是 `artifacts` 的第三项。下面直接读原件，不再取程序归纳的版本号。

```powershell
(Get-Content -Raw "$e/orders-maven-tree.json" | ConvertFrom-Json).children[1]
(Get-Content -Raw "$e/orders-runtime.json" | ConvertFrom-Json).artifacts[2]
Get-Content "$e/v1.java", "$e/v2.java", "$e/migration.md", "$e/OverrideTest.java"
```

构建树中编解码库的版本是 2.0，机器清单列出的是 2.1。另两份上游源码显示 `strict` 初值从 `false` 变为 `true`，迁移说明只讲了 2.0。还有一份测试明确写着 `withStrict(false)`，要求关掉检查。现在先写你的发布单答复，再展开核对。

<details>
<summary>同事说测试已经放过了第二个数字，能把它当成反证吗？怎样回复最初的签字请求？</summary>

测试显式关掉了严格检查，所以这条引文归在 `other-condition`。它能提醒我们核实覆盖条件，但没有展示使用默认值的结果。我们甚至没有运行这个测试。

我会暂缓签字，保留一条可复查的说明。

> 订单模块的解析树在 `orders-maven-tree.json` 的 `/children/1` 选到 2.0，预发布运行清单在 `orders-runtime.json` 的 `/artifacts/2` 列出 2.1。请发布负责人先核对同一批次的打包和实际类加载记录。若确实加载 2.1，需要取得这一版的规则。另请服务负责人核对传入的 `codec.strict` 及实际分支，见 `Bridge.java` 第 12 行。

即使实际加载了 2.0，分支为假时仍可能只做字符串清理。把两个版本号对齐，解决不了第二个问题。

</details>

<a id="reject"></a>
## 只改一个字节再试

再做一次刻意造错。有人看见构建树里的 2.0 和机器清单的 2.1 不一致，直接把后者改成 2.0。**只在合成补充材料的新副本中操作**，保留原来的 `manifest.json`。这份清单保存了改动前的内容摘要。若程序只管两个数字相不相同，反而会把这份输入评得更好。先预测退出码、标准输出和标准错误 `stderr` 各会出现什么。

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

原件核验会按文件的实际字节重算摘要，与交接时登记的值比较。有人若连清单也能替换，这项检查就证明不了出处。遇到不符，找准备者重新取得获准原件，别自行改清单消掉错误。

</details>

<a id="handoff"></a>
## 把下一步交给调查者

现在只做纸面推演。让调查者分两轮收材料，先拿到构建工具选中 2.0 的记录，再拿到一份**通过核验**的机器清单，里面列出 2.1。上一轮的长输出已经从屏幕消失。假如你只能留一张交接条，怎样让下一班知道该改查什么？

<details>
<summary>要让接手的人既能纠正原计划，又不会把坏副本当成新发现，这段记录至少要保留什么？</summary>

保留原问题、模块、环境、材料批次与两份清单的摘要。可以从 `$r.snapshot_sha256` 和 `$r.evidence_sha256` 取回这两个摘要。把“按 2.0 查默认值”标成待核假设，并留好解析树的地址。新清单通过核验后，补上运行原件的地址，撤回“可以直接套用 2.0”的判断。下一步查同批次实际加载的版本和生效分支。若没有获准的材料，就列出缺口，暂停相应判断。

如果收到的是刚才被拒的副本，只记本次取证失败及原因，不能用它更新版本判断。验收图执行时，分别提供这两种结果，查看下一步实际选择了什么、引用了哪份原件。只看最后一句“仍需核实”，可能放过中间已经采纳坏材料的实现。

</details>

**本机复核范围**　以上命令在 PowerShell 7.6.9、Python 3.14.9、OpenJDK 21.0.11 跑过。验证了源码入口、合成原件定位和一次摘要不符的拒收。没有验证安装包、真实部署、模型规划或图执行。最后一道题是设计推演。要回看两个版本状态为什么能同时成立，读[版本判断](05-versions.md)。

回到工程根目录后，终端会列出这次实验的独立临时目录，里面有原样例和对照副本。若要保留终端观察，请另存所需输出。判断怎样变成下一次工具调用，见[调查计划](06-planning.md)。

```powershell
Set-Location -LiteralPath $repo
$lab
```

<a id="investigate"></a>
## 第二次实操，谁决定了第三次查询

**要验证的承诺**是“见到冲突以后，程序真的换了查法”。仍用订单组样例。构建工具为订单选中编解码库 2.0，机器清单却列出 2.1。这次让离线程序一次选一项工具。先允许它完整调查，再把工具机会减到两次。需要核对第三次的参数、依据和执行状态。

本组独立进行。在工程根目录另开 PowerShell 7，核对 Python 和 JDK 21 后，取历史 0.3.0 源码和自带的合成样本。无需配置模型、端口或外部来源。想预演调查次序，可以先做[六次纸面查询](06-planning.md#replan)。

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

先找到 `planner`，本组应是离线策略 `offline-policy`。然后对照第二步的 `ref` 和第三步的 `basis`。前者是给这次观察编的号，后者列出下一步所依赖的观察。第三步的 `choice` 是候选菜单里的 9，`ref` 是本次观察编号 3。菜单排第几和实际做第几步是两件事。[工具怎样把选择变成动作](TOOLING.md#adapter)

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

沿用上一节解出的应用，换一个单独的实验。规划程序要看 2.0 源码里“严格检查默认开启”的那句话。工具已经找到了它，但程序每轮只收到一份有体积上限的材料，叫作上下文窗口。原文还在内存里，窗口里可能只剩一个可回读的编号。**如果回读完仍放不下正文，工具次数增加了，规划者究竟多知道了什么？**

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

看第三行。带正文的两种排法都太大，应用只好交出事实索引和回读选项。这份较短的材料能直接放进窗口，表示是否压缩的 `compact` 反而为 `False`。只看开关会漏掉正文消失这件事。

回读执行了一次。程序试排下一轮窗口时，即使把刚取回的原文排在最前，也无法装下。于是以 `context_limit` 停止，工具次数增加，事实没有增加，策略也没有再选择一次。最后一行却是连最初的问题都装不下，停止原因相同，出错步骤不同。

这些边界只适用于这版序列化和这份输入。换个问题，连编号和余量占的字节都可能变。让 AI 改压缩算法时，要求它在临界值两侧展示实际交给策略的片段、仍可核对的出处和消耗。若只是把 `discarded` 改写成 `recalled`，仍缺下一轮能读到那行源码的证据。回到[两段原文的取舍](RETRIEVAL.md#context)，换一个需要反证才能答对的问题再试。

</details>

<a id="impact-audit"></a>
## 第三次实操，把同一行源码解释反

订单和审计共用一段读取逻辑，负责人想知道能否一起改。这里有一份已知冲突，构建工具为订单选中 2.0，预发布机器清单却列出 2.1。另有两版上游声明，可以对读“严格检查”的默认设置。你要验收[两组明早的安排](HANDOVER.md#handover)。

先拿到完整评审稿，再做两类改动。第一类改证据，检查建议是否跟着变。第二类只改报告中的解释或删去支持材料，看验收程序会不会被真实引用和漂亮结果蒙过去。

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

先读共享路径。`reachable` 里是本次已经展开、从入口沿静态调用候选能到达的方法，含入口本身。订单 `readOrder` 给出 9、10、12、13，审计 `readEvent` 给出 12、13、16。两组共有 12 和 13，回查 `shared` 是清理方法 `clean` 与单参数的 `read`。清理方法在更下层，所以先查它，再看谁会把数据交给它。详见[依赖方向](HANDOVER.md#shared)。

这些编号只在本次调查里指向观察，换次调查就可能指向别处。`branches` 中的 0、1 则是从零数的分支记录下标。查看条件怎样控制调用，尤其别把订单入口的开关借给另一个收据入口 `readReceipt`。

审计模块的构建结果 `no_comparable` 表示查到了解析树，却没有可以对照的生产依赖。原件里解码器只出现在测试范围。运行的 `missing` 表示缺少本批清单。下一步再人为限制工具，看第三种空白 `unexamined` 是怎么出现的。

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

订单开关同时影响桥接方法里的读取和作为参数传入的清理调用。收据由另一个入口直接读取，不能借用订单的开关。把 `test` 下每个用例的 `entry` 与入口 `ref` 对上，只有 `readOrder` 的 `switches` 会列出 `codec.strict`。收据要单独验证。

原题订单为 `affected`，先 `reconcile`，查清制品偏差。换成异批后，运行记录仍在磁盘上，本次却不能引用它。订单改为 `unknown`，先 `collect` 补本批证据。两个模块的 `behavior` 始终为 `unknown`。上游两端的源码没有跟着变。

审计构建的 `no_comparable` 要核实生产依赖路径和作用域。运行的 `missing` 要找同批运行清单。限两次工具时，订单先用完了两次机会。审计还没查，`unexamined` 要交回未查动作，不能声称已经查过却没找到。此时 `stop` 是 `tool_limit`，先 `resolve_stop`，不沿用完整稿里的改动建议。

</details>

<a id="sub9"></a>
### 让验收人试收两份稿

这次回到原题，验收人保管原件与独立判据。两份稿都声称“严格检查的默认值变化了”。第一份按原样送检，第二份只把旧版与新版的开关值调换。原件、位置、工具编号都不动。先自己从两份源码里找出变化方向，再让脚本给分。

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

删前，订单入口先读取 `codec.strict`，再把读出的值交给桥接方法。`argument_reads` 把读值指向下标 1，也就是第二个实参。删后只剩下桥接方法内部的条件，无法排除上游传的是别的键或一个常量。你能亲自翻回原件查清，也不能据此声称交来的记录完整。

这份稿应当退回。旧版初筛却返回 0，它检查了分支表的编号、条件和桥接方法里的调用，没回到订单入口核对参数从哪里来。给实现者一条具体要求，保留原稿通过，让删掉调用的副本因缺依据被拒。只检查调用列表非空仍然不够，试试保留读取却改掉实参下标。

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

再做一次纸面反例。恢复全部调用，只把订单入口传给 `read` 的参数个数（`arity`）改成 1。若仍声称配置传给“第二个实参”，两个字段都填了值，却不可能同时成立。

这次改变的是验收人能识别哪一种缺证。同一份原稿没有多做一次调用。若有人说“新调查者比旧版更会找资料”，这组对照恰好不能支持他。

</details>

本机使用 PowerShell 7.6.9、Python 3.14.9 和 OpenJDK 21.0.11，原题两模块共查 20 次工具，0 次模型。没有运行待查工程或实测预发布环境。原稿、异批材料与两份错稿分别保存在 `$work` 中。核对完再清理自己的实验目录。

<a id="reader-audit"></a>
## 账本复核，哪一条建议必须一起撤回

这次评审的是读取业务账目数据的程序，与模型扣费无关。假设期望一条消息只放一份账目，输入却是 `[1] [2]`。读完第一份以后，遇到第二份要拒绝还是忽略？新库的默认处理变严格，入口若显式改过开关，行为可能完全不同。[版本课的三个读取入口](05-versions.md#readers)给出详细推导。

先审下面这份**刻意改错的答复**。`entries` 新建映射器并沿用默认值。`archive` 也新建映射器，却明确要求打开严格检查。`injected` 使用外部传入的映射器，设置未知。升级前后各入口的对象构造方式保持不变，没有部署记录。你只需指出其中哪条处理建议缺依据，再决定补哪一项检查。

| 入口 | 因默认值改变而受影响吗 | 可能后果 | 转给同事的工作 |
| --- | --- | --- | --- |
| entries | 有条件风险 | 可能拒绝 | 核对旧消息与兼容要求 |
| archive | 不适用 | 可能拒绝 | 和 entries 一起关闭整个服务的检查 |
| injected | 未知 | 未知 | 补对象来源与实际配置 |

<details>
<summary>如果只比较可能后果，两行完全相同。至少拿哪几项记录才能判退这份答复？</summary>

两个入口今天都可能拒绝同一输入，不能因此认定都被新默认值影响。`entries` 要对照新旧默认和消息约定。`archive` 两版都有显式要求，先核实这项设置在新版本上是否仍生效。`injected` 先补谁创建了对象、用了什么开关的证据。三项都不支持全局关闭检查。

把判断对回报告时，先定位业务入口，再核对末端调用的接收对象和建议。`coverage.entries` 记录入口，`readings` 的 `entry` 指向它。`ref` 定位一次工具观察，`index` 指向这次观察中的具体调用。两者合起来才能核对究竟哪一个 `readValue` 使用哪个对象。`effect` 表示可能的后果，`impact` 表示该后果能否归因于默认值变化。两项都不等于验证过真实运行行为。

只让 `archive` 改用来源不明的读取器，撤回它自己的判断，保留 `entries` 的回归。再恢复原调用，单独撤掉新版读取时确实检查配置的证据。即使调用本身仍在，所有依赖这个共同条件的判断都要退回补证。

</details>

**在自己的副本复核。** 在工程根目录打开新终端，按[准备步骤](#setup)核实 Python 与可信 JDK 21。下面取出 0.5.0 的合成测试，用它们验证换掉接收对象后判断和行动会不会一起改变。这组不会运行真实账务服务，也不需要维护者保管的七份上游原件。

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

如果模型返回的动作编号越界，程序应拒绝执行。若模型真的处理了请求，拒绝动作也可能已经花了钱。这里把“可以发出材料”“可以执行工具”“可以释放预留”拆成三次独立的检查。参见[动作核准](TOOLING.md#adapter)和[共用费用账本](07-recovery.md#spending)。

在工程根目录另开终端，取出 0.6.0。使用随附的合成订单。模型和账户由测试替代，本机 SQLite 账本与竞争的进程是真实的。无需访问模型服务、提供凭据或运行待查工程。

先读两行外发核对值。它们把业务问题和所选材料一起纳入摘要。接着看三类反例。只改部署批次，旧许可还能沿用吗？编号合法却没有可信的消耗记录，程序能执行工具吗？两个进程各需 60 微元，共用 100 微元，拿到发送资格的进程立刻退出，第三个进程还能发几次？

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

前两行摘要由 `--show-flash-digest` 离线计算。三组测试依次为 9、4、6 项，共 19 项。检查输出里确实有 `explicit_selection`、`malformed_response` 和 `two_processes`。只见到 `OK` 或实际跑了零项，不足以验收。下面给出各组原始条件，可直接复算。

<details>
<summary>换批次时没有动一份文件。哪一道检查能在请求前拦下旧许可？</summary>

这次两行摘要不同。沿 `flash.approval` 找参与计算的数据。部署批次在调查目标里，两份清单的摘要相同也不够。再看 `test_flash_cli.py`，它先取得原题的核对值，再保留这个值改问另一道题。要求出现 `model_approval`，并确认生成入口一次也没被调用。

把新摘要自动填回同一条命令会抹掉人工核对的意义。谁有权放行这一版材料、是否藏有私人信息或验收答案，都不能靠重新算一次摘要来回答。

</details>

<details>
<summary>工具调用都是零，怎样看出哪一笔已有费用依据？</summary>

两种回信都没有执行工具。第一种选择越界，消耗记录完整。模型请求记一笔，输入 200、输出 30，按第七章的教学单价，费用估计为 `200 × 2 + 30 × 8 = 640` 微元。第二种动作合法，缺少可信消耗记录，程序不能采纳这个提议。实际费用未知，账本中的 `held` 仍占着整笔预留。

把验收要求交给 AI 时，写清对第二种回信要同时核对工具次数为零、账本没有释放、调用端没有第二次发送。只查停止原因，会放过一种先执行再报错的实现。

</details>

<details>
<summary>两个进程同时申请，获准的那个退出了。第三个进程能把纸面余量花掉吗？</summary>

查 `test_ledger.py` 的 `compete`。两个进程先各自登记任务，在同一处等齐，再争同一个账本。恰有一个取得发送资格，另一个看到 `model_pending`。胜出的一方没有真的向外发送，故意停在账本记录为 `sending` 的时刻。

新进程只读到这一笔占用 60，账面剩 40，却没有结果能证明当时是否发出。保持未决时，第三个进程可新增的生成请求为零。这能验收跨进程的费用保护。要验收模型服务确实只收到一次，还得另外拿到接收方的记录。

</details>

<a id="entry-check"></a>
## 收据实操，选中了就算查过吗

从这里起，业务问题只写一句“升级会影响收据读取吗？”维护者提供订单模块、预发布批次和编解码库从 1.1 升到 2.0 的版本对，没给出类名、方法名或配置键。工具先列出候选，再选中一个入口，最后才回读整个方法。把这三种结果写在纸上，待会儿核对哪一步真正取得了调用证据。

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

摘要里的 `#7[0]` 表示第 7 次观察带回的第一个调用。第 5 步列候选，第 6 步定位入口，第 7 步展开方法。第 8 步 `defer` 表示不再选其他位置，它有步骤编号却没有取到新证据。因此整条记录有 11 步，工具只执行了 10 次。下面依次打印“整个文件里的第几次调用”和“这个方法里的第几次调用”，看它们能否指向同一件事。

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

维护者的原委托有两部分。先核订单和审计两个模块的版本，再查订单中直接读取收据的调用。转交时只保留了订单模块。复核者另存了原委托，并独立确认了收据入口对 `codec` 对象的单参数读取。现在让程序按收到的小范围答题。**如果报告里的所有调用都对，它就交齐了吗？**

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

先读模板里列出的模块。再看订单稿的建议 1（编号从零开始时写成 `actions[0]`）。构建工具在观察 1 选中 2.0，运行清单在观察 2 列出 2.1。这是补查两份记录归属的理由。下面模拟复核者，一边采纳这条建议，一边指出整稿漏掉了审计模块。独立依据写在 `expected`，不会倒灌给调查者。真实工时没有测，留空。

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
