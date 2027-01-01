# 从一行调用追到真正要复查的分支

订单组只够先做一次兼容性验证。有人提议用现成的订单测试，“它调用了 `readOrder`，订单也引入了 `codec`。只要测试通过，就知道新版还能读订单。”

先做一个假设。给这个入口同一份文字，一次打开开关，一次关闭开关，两次返回的文字恰好相同。**哪一次可能连要验证的库都没碰到？** 在请同事跑测试之前，先沿源码走一遍。这次只决定测试该覆盖哪里。

本章读 AgentFlow-Cloud 提交 `69a5a3a` 的 `applications/upgrade-agent/walkthrough/projects/`。三个项目都是合成材料。订单 `orders` 和审计 `audit` 各自依赖 `lib` 项目里的桥接模块 `bridge`，后者又依赖清理文本的 `text`。获准快照里没有 `Codec` 的完整实现。以下推演只走到材料允许的地方。

## 先找两处读得不一样的地方

订单组把 `OrderReader.java` 第 8–11 行发给你。`input` 是待处理的文字，`options` 是调用者传进来的一组键值。先圈出 `return` 那一行传给 `read` 的东西。

```java
public String readOrder(String input, Properties options) {
    boolean strict = Boolean.parseBoolean(options.getProperty("codec.strict"));
    return new Bridge().read(input, strict);
}
```

审计组也发来一段。`EventReader.java` 第 6–8 行只有一个入口参数。

```java
public String readEvent(String input) {
    return new Bridge().read(input);
}
```

在两个项目里搜 `Bridge` 或 `.read(` 都会命中。若只想找人确认代码归属，这条线索就够了。现在要把一次测试安排到会用上库的地方，得看两次 `read` 是不是进入同一段代码。

把手指放在 `Bridge.java` 第 7 行。第一个方法收一个字符串。向下到第 11 行，同名方法多收一个布尔值。Java 允许同一类中有同名、参数列表不同的方法，叫**重载**。下面保留两个方法之间的空行，试着沿订单和审计各走一次。

```java
public String read(String input) {
    return Normalizer.clean(input);
}

public String read(String input, boolean strict) {
    if (strict) {
        Codec codec = new Codec();
        return codec.read(
                Normalizer.clean(input));
    }
    return read(input);
}
```

先走最短的一次。方法声明里等着接值的参数叫形参，调用时实际传过去的叫实参。审计在 `EventReader.java` 第 7 行只传了一个实参，对应 `Bridge.java` 第 7 行声明的单参方法。第 8 行直接去 `Normalizer.clean`，在 `lib/text` 的 `Normalizer.java` 第 5 行做 `input.trim()`，去掉首尾的空格。对 `" 10 20 "`，这条路得到 `"10 20"`。中间的空格还在，没经过第 14 行的 `codec.read`。

订单在第 10 行传了两个实参。对应 `Bridge.java` 第 11 行声明的双参方法。现在手上还缺一个布尔值。先假设 `input` 和 `options` 都有效，构造和清理正常完成。只改变这次传进来的 `codec.strict`，把两条路分开。

| `options` 中的字符串 | 第 12 行的 `if` | 随后会走到哪里 | 对同一个 `" 10 20 "` 能预测到哪一步 |
| --- | --- | --- | --- |
| `"false"` | 不进入 | 第 17 行调用本类的单参 `read`，再到第 8 行 | 清理后返回 `"10 20"` |
| `"true"` | 进入 | 第 13 行创建 `Codec`，第 14–15 行把清理结果交给它 | 传给 `codec.read` 的是 `"10 20"`。接受、拒绝或返回什么还要查 |

<a id="paths"></a>
### 收据入口也归这个开关管吗

读图时从三个入口分别出发。每条箭头表示读完一处后该去核对哪一处。先把开关设为关，再找一条仍然要查 `Codec` 的路。图中的收据入口来自同一份 `OrderReader.java` 第 13–17 行。

```mermaid
flowchart TB
    accTitle: 订单开关控制哪一条调用
    accDescr: 审计进入单参 read。订单进入双参 read，开关关时回到单参，开时清理后交给 Codec。收据在另一个方法中直接调用 Codec。
    O["订单 readOrder"] -->|两个参数| B["Bridge.read 第 11 行"]
    A["审计 readEvent"] -->|一个参数| S["Bridge.read 第 7 行"]
    B -->|关，第 17 行| S
    S -->|第 8 行| T["返回清理后的文字"]
    B -->|开，第 14 至 15 行| C["清理后交给 codec.read"]
    R["收据 readReceipt"] -->|第 15 至 16 行| D["原样交给 codec.read"]
```

关掉订单开关，收据入口仍会创建 `Codec`，直接把 `input` 传给 `codec.read`。这里有两个容易漏的区别。收据没有先清理首尾空格。它也没有调用 `readOrder`。用收据测试能检查一次直接读取，却替代不了“订单开关打开后交给库的文字是否正确”这项检查。

再把第 12 行的变量名遮住，逐个数传给 `Codec` 的参数。构造时没有传参数，读取时只有一份文字。**桥接代码用 `strict` 决定是否进入这条路。这里找不到一行把它设置成库内部的严格模式。** 就算两个开关名字相同，也还要查库的默认值和别处可能发生的覆盖。

## 工具怎样从订单找到另一个仓库

给定刚才三段代码，人可以直接跳转。换成几十份文件，调查者很想让程序先列出跳转位置。可以先试一个逐行搜索。对 `codec.read(input)` 很好用。换成第 14–15 行的嵌套调用，搜完整短语就漏了。放宽到只搜 `read(`，注释、字符串和方法声明又会混进来。

独立应用 0.2.0 的 `trace` 用 JDK 21 的 Java 解析器做了其中一部分工作。JDK 是 Java 开发工具包。解析器把源码按语言结构拆开，得到一棵**语法树**。第 14 行的外层调用有一个参数，参数本身是第 15 行的另一处调用。两行属于同一个表达式，注释里写得再像的 `read(` 也不会成为调用节点。

运行的是随应用交付的解析程序。它在内存里读获准文本，用 `JavacTask.parse()` 解析，禁用注解处理。它不用待查项目的构建脚本，也不加载这些业务类来试跑。这样即使缺少 `Codec` 库，仍能找到那次读取写在哪里。代价是本机要有可信 JDK，还要单独启动进程。解析到这一步，工具尚未让编译器核实每个名字指向的确切类型。

看一次跨仓关联是怎样拼出来的。`--method readOrder/2` 的 `2` 是声明中的形参数量。索引从所有匹配这个名字和数量的声明出发。下面沿订单这一处展开。

1. `OrderReader.java` 位于 `orders/src/main/` 下。程序去 `src` 前面的目录找 `orders/pom.xml`，认出这是订单模块的主代码。若 `lib/bridge/src/` 下的源码缺了 `lib/bridge/pom.xml`，会标 `missing-module`。不能拿上级聚合 POM 补上这层关系。
2. 第 10 行 `new Bridge().read(input, strict)` 里，接收这次方法调用的对象直接由 `new Bridge()` 创建。语法记录留下 `receiver_type=Bridge`、`name=read`、`arity=2`。`arity` 在调用侧数实参，在声明侧数形参。
3. 从本模块和能沿依赖声明找到目标的模块里找候选。订单对 `demo:bridge:1.0` 的声明能接到 `lib/bridge/pom.xml`。类的简单名、方法名和数量都对上的位置是 `Bridge.java` 第 11 行。工具把文件和行号列入 `possible_methods`。审计那次的数量是 1，指到第 7 行。
4. 再读双参方法里的 `codec.read`。`codec` 在这里是变量名。工具能记下这一处调用，没有替它把变量解析成 `demo.codec.Codec`。人能回看第 13 行和文件开头的导入语句。要接着读目标实现，还得有匹配版本的库源码。

这套索引节省了复读工作。两个分支都能走到 `Normalizer.clean`，程序只展开一次同一个方法体，仍保留指向它的调用位置。数展开次数，得不到一次请求执行了多少回。若同一文件同一行的同类同名声明无法区分，索引停止展开，保留歧义。

<details>
<summary>索引先列 read，再列 clean。能据此画一张按时间执行的时序图吗？</summary>

不能。解析器先访问外层调用节点，再访问参数中的调用。实际进入 `codec.read` 方法体之前，必须先算出传给它的参数。假设 `Normalizer.clean` 抛出异常，这次根本不会进入外层方法体，索引仍然可以把两处调用都列出来。

再看 `new Codec()`。它在清理之前，源码里能看到。当前索引列的是方法调用位置，不能靠数 `read` 和 `clean` 把所有对象创建、异常和返回时点还原出来。要查实际先后，需对同一次请求核对运行记录。

</details>

## 为什么一行没有条件标记，仍然有条件

在 `--method readOrder/2` 的索引里找 `14–15  read/1 · 条件行 12 then`。这行告诉你该去哪里看条件。要复读细节，去掉 `--method` 和 `--summary`，看完整结果 `sources` 下 `Bridge.java` 的 `calls`。

下面取出其中三处。`line` 和 `end` 是调用开始和结束的行号。`guard_line` 指向包住这次调用的最近一层 `if` 条件。`branch` 说明在它的哪一侧。先看第 17 行，再看另外两行。

| 读到的调用 | `line` 至 `end` | `guard_line` 与 `branch` |
| --- | --- | --- |
| `read(input)` | 17 至 17 | 无 |
| `codec.read(...)` | 14 至 15 | 12，`then` |
| 传给它的 `Normalizer.clean(input)` | 15 至 15 | 12，`then` |

有人把第一行解释成“不论开关怎样，最后都会执行 `read(input)`”。把 `strict` 设为真再读。第 14 行的 `return` 要么把结果返回给调用方，要么求值时出错。两种情况下都走不到第 17 行。

为什么工具没写 `else`？源码连 `else` 都没有。第 17 行在整个 `if` 后面。要判断它能否到达，得读前面哪些路已经返回或者抛错。把它挪进一个显式的 `else`，这里的两种读取结果可以保持不变，语法记录却会多出分支标记。遇到多重嵌套，也要向外再读一层。最近一个条件装不下全部前提。

## 配置文件写着开，测试就能测到吗

订单组拿出两份原件。`orders/src/main/resources/orders.properties` 第 1 行写 `codec.strict=true`，`orders/src/test/resources/orders.properties` 第 1 行写 `codec.strict=false`。

`trace` 先按 Java Properties 的读法还原键和值。同一批次里，对同一个键，值相同就给同一个 `variant` 编号。这里主代码资源和测试资源各有一个位置，编号不同，`values_differ=true`，`effective=unknown`。上面两个明文值来自书中合成原件。工具只交位置和相等性编号。拿走原件，看到编号 1 也不能把它翻译成“开”。

订单入口第 9 行直接写了 `options.getProperty("codec.strict")`。键名是写在源码里的字符串，在本模块配置里也能找到，工具才给这处调用附上 `property_key`。如果改成 `options.getProperty(prefix + ".strict")`，即便运行时拼出的键相同，当前工具也不会算出它。找不到键的关联，仍得回读取值过程。

接下来缺的恰好是测试方法外面的一步。打开 `OrderReaderTest.java` 第 6–8 行。

```java
void readWithTestSettings(Properties settings) {
    new OrderReader().readOrder(" invoice ", settings);
}
```

谁创建了 `settings`？加载过哪份资源？传入之前有没有人改写它？这三行都没有交代。方法名带 `Test`，也没有提供它被测试框架执行过的记录，更看不到检查结果的断言。即使确认了测试运行，还要找本次调用收到的值。

再看审计组。`EventReaderTest.java` 第 8 行确实直接调用 `codec.read(input)`，位置在 `src/test/`。主代码 `EventReader.java` 调用的却是单参 `Bridge.read`。把两份文件混在一起，搜索结果恰好能拼成一段从来没在这条主代码路径中出现的经过。关联候选时，主代码不能连到测试方法，测试里的方法也只供本模块测试关联。`main` 说明源码放在哪里，实际有没有上线、被请求命中还得另查。

现在回到那一次兼容性验证。可以这样回复订单组。

> 如果要验证桥接读取，请在获准的测试环境里给 `readOrder` 明确传入开关打开的设置。用 `" 10 20 "` 做样本，首尾有空格，读完第一个数后还有第二个。核对交给 `Codec` 的实参、实际加载的版本以及返回或拒绝结果。只看入口成功，还无法知道走了哪个分支。

这是给维护者的验证设计。调查工具没有执行这项测试。若还能多做一次，保持输入不变，只关掉开关，核对单参路径返回清理结果且没有调用 `Codec.read`。这样即使两条路最后返回相同文字，也能验出一个永远走单参路径的错误实现。

## 一条箭头和零条箭头分别能信到哪里

回到工程里的实际复核记录。`docs/upgrade-investigation.md` 的“从调用追查版本条件”记录了从 REST Assured 的 `getList/2` 出发追查带类型的列表。`JsonPath.java` 第 400 行的调用受第 396 行条件控制，候选方法从第 1079 行开始。走到第 1096 行，工具又指向 `JsonObjectDeserializer.java` 第 18 行的方法。接下来要人去核对自动选择和显式选择各自的条件。

独立安装版在原九问的 64 份材料里共定位了 3,487 处方法调用。这个数能用来估计逐处翻看的工作量。没有一份包含所有真实调用目标的对照表，算不出漏掉了多少条。快照里还缺 `common` 模块的 POM，相关文件单列。即便再跑一次字节完全一致，同一个缺口也会稳定地重现。

请评审 AI 交回的两个判断。“`possible_methods` 只有一个就写成实际调用。没有候选就排除影响。”下面三组是为评审另设的样本。

<details>
<summary>样本甲有两个 read 方法，都收一个参数，一个收字符串，一个收整数。样本乙把字符串版换成了同名但不同包的类。怎样验出选错目标？</summary>

甲先给两份声明不同的行号，调用写成 `new Bridge().read("10")`。按简单类名、方法名和数量，两份声明都符合。要求保留两处候选，不能以文件中排在前面的一处为准。对调声明顺序再测一次。人看见字符串字面量，有更多理由去读字符串版，那是读过参数类型之后才有的判断。

乙让调用方明确写 `new a.Bridge().read("10")`，获准的可见模块里却只交了 `b.Bridge`，也只有一个收字符串的 `read`。当前解析器从构造表达式里只取简单名 `Bridge`，所以仍有可能交回一处看似唯一的候选。要求报告保留候选身份，指出还缺 `a.Bridge` 的对应源码，不能认领 `b.Bridge` 为真实目标。

若这样的误配反复改变升级决定，才值得争取获准的、与构建匹配的类路径，进一步做类型分析。类路径说明编译器能到哪里找类。准备完整依赖和维护分析环境要花时间。即使知道了接口类型，运行时究竟由哪个实现接收这次调用，仍可能取决于实际传进来的对象。

</details>

<details>
<summary>样本丙把直接构造改成 factory.create().read(input)，没有候选。再把文件改到语法出错。两次该交回同一条结果吗？</summary>

第一种写法有一个 `read` 调用。接收它的对象来自前一次调用的返回值。工具留下位置和 `receiver_unknown`，跳过目标关联。可以去查工厂的返回类型、实际实现和配置。反射按名称找方法时，甚至可能没有一处直接写成 `read(...)` 的调用。

第二种情况下，若解析器报 Java 语法错误，文件留下 `java-syntax`，不采用错误恢复后拼出来的局部语法树。先核对快照完整性和语法版本。若整个解析工具不可用或超预算，则整次调查失败，不能交出一份“零命中”的成功报告。

可给 AI 一条验收要求。“保留有调用但对象未知、文件无法分析和正常分析未找到这三种结果。再放一条注释里的假调用和一个跨行真调用，只有后者能交出准确的首尾行号。”只比总数，误收一条和漏掉一条正好相抵。

</details>

<details>
<summary>换成消息消费。发送端找不到任何指向收件方法的 Java 调用，能删掉接收方的旧格式支持吗？</summary>

假设订单服务往消息队列写入旧格式，审计服务订阅队列。两边可以从未引用过对方的 Java 类。此时应该顺着消息的主题、订阅关系、格式版本和实际投递记录继续查。就算发送端今天起只写新格式，队列里昨天留下的旧消息仍可能在明天重投。

要撤掉兼容处理，先限定哪些生产者、订阅者和重放来源在范围内，确认旧写入已停止，历史消息已处理完或另有可用的转换办法。若旧档案允许随时重放，继续保留转换路径可能更合算。若能证明业务只接受某个切换点后的新消息，旧数据也不再重放，才有理由缩小兼容范围。

保留“从入口找条件、核对实际流向”的办法，撤掉“必须找到一条跨服务 Java 调用”的要求。

</details>

核对 `applications/upgrade-agent/` 的实现时，先读 `src/upgrade_agent/SourceFacts.java` 的 `visitMethodInvocation`，看最近一个条件怎样被记下。再读 `relations.py` 的 `associate` 和 `summary.py` 的 `_method_index`，看哪些位置能连起来、哪些只能保留为疑点。`tests/test_java.py` 的 `test_isolated_parse_and_per_file_gaps` 覆盖注释、跨行调用和语法缺口。`tests/test_trace.py` 的 `test_follow_method_across_modules_with_each_body_expanded_once` 检查订单索引里确有第 14–15 行的条件调用，且没有把审计入口拼进来。

<a id="business-entry"></a>
## 同事只说“收据”，从哪一行开始找

擦掉本章开头给出的方法名。订单组这回只问“升级会影响收据读取吗？”在 `OrderReader.java` 搜“收据”，搜不到一个字。即使有人把“读取”译成 `read`，第 10 行和第 15 行都能命中。让同事先给出 `readReceipt` 才能查，就把找入口这一步留给了他。

把两行各往上读到所在的方法。第 10 行在 `readOrder`，第 15 行在 `readReceipt`。把驼峰命名的 `readReceipt` 拆成 `read` 和 `receipt`，再用一条小词表把“收据”与 `receipt` 对应起来，第 15 行就多了一条相关线索。若只把相同的调用名合成一行，恰好只留第一次出现的 `read`，这个区别又消失了。

下面是纸上设计。故意保留两个同名位置。先沿图找出哪一步需要懂“收据”，再找出哪一步必须知道选中的是第几行。

```mermaid
flowchart TB
    accTitle: 从收据问题找到两处同名调用里的一个位置
    accDescr: 用问题和调用者比较两个生产位置，选择第十五行再展开方法。第十行留待核对，工具不能确认实际分派。
    Q["升级会影响收据读取吗"] -->|收据对应 receipt| C["比较调用者与接收对象"]
    A["第 10 行 · readOrder"] -->|Bridge.read · 两个实参| C
    B["第 15 行 · readReceipt"] -->|codec.read · 一个实参| C
    C -->|优先查第 15 行| F["展开 readReceipt"]
    C -->|记录未选位置| U["第 10 行仍待查"]
    F -->|回到同一处调用| V["核对对象来源与分派"]
```

图上的第 10 行和第 15 行都值得保留，实际工具却未必要把它们放进同一组。`Bridge.read` 已有候选声明，能沿前面的语法关联核对。`codec.read` 缺库实现，反而需要在尚未连上的调用里找。只翻后一组，不能宣布查完了整个项目。

<details>
<summary>给图加一个新位置，收据页面还调用了 audit.read(input)。两处都命中“收据”和“读取”，怎样交给下一步？</summary>

把模块、文件、所在方法、具体位置、接收对象和实参数量一起保留。现在两处都叫 `read`，也都只收一个参数。若只传 `read/1`，下一步选中哪个位置都无法核实。即使同在一行，也得能区分行内的两个调用。

如果任务是升级解码器，先查 `codec` 的创建与导入有道理。若 `audit` 还会转调解码器，就要复核另一条路。变量名支持安排次序，不能代替类型、绑定和调用证据。试着对调两行，要求正确位置跟着对象走。第六章再看[选错以后还能查什么](06-planning.md#reconsider)。

</details>
