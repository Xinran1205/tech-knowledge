# Tech Knowledge 公开笔记

[阅读网站](https://xinran1205.github.io/tech-knowledge/)只呈现选定的技术内容。保留原课堂的学习顺序和案例，按读者理解问题所需的顺序写。首篇是 [C01](content/c01.md)。

## 从原课整理

1. 按用户指定的课号或问题，查[大纲](../LEARNING-PLAN.md#overview)确定边界，从[知识地图](../knowledge-map/README.md)定位当日原节。对照对应备课材料和已有公开稿。一个学习日可能跨课，不能整日搬运。仅有大纲或备课设想时，不提前生成文章。
2. 列出原题的业务约束、假设、推导、观察结果和改判条件。保留必要的原始数字与单位，独立复算。课堂假设、模拟、实测和外部事件分清来源。涉及具体产品的行为时复核一手资料，有出入就先核对适用条件。
3. 优先改原节。已解释清楚的只给链接。一个结论在一处讲透，删去闲聊、教学指令、打卡、个人评价、营销文案和重复总结。只补理解或纠错必须的前提。读者无需查项目代码、日笔记或对话就能重做推导。
4. 正文直接进入技术问题。关系或路径用图，方案对比用表，只有改变条件会影响判断时才做交互。图表明确对象、单位和限制。不要为凑导航、领域或练习数量扩写。新课等实际学习后再按用户要求整理。

## 当前稿件与构建

C01 对应[第一课大纲](../LEARNING-PLAN.md#c01)、[促销案例](../lessons/cloud-shop.md#capacity)和[课堂笔记的常驻容量](../learning/2026/W52/2026-12-24/README.md#order-capacity)至[混合云](../learning/2026/W52/2026-12-24/README.md#cloud-deployment)。后面的下单超时归 C02。章节沿用原锚点，目录由二级标题生成。

构建只读取 `site/` 中明确列出的公开稿、页面模板、图解和样式脚本。正文在 `content/c01.md`，图解在 `figures.html`，用同名标记插入。新增已获准的篇目时显式列入构建，保留原链接并增加对应的浏览器检查。禁止扫描个人目录或批量导入日笔记。

在仓库根目录使用 Node.js 24 和 Chrome。必要时用 `BOOK_BROWSER` 指定 Chromium 可执行文件。

```powershell
npm.cmd ci --prefix site --ignore-scripts
npm.cmd --prefix site run build
npm.cmd --prefix site test
python -B scripts/study.py check
```

打开 `site/dist/index.html` 检查宽窄屏、数值、图中箭头与反例。书签和字号只存浏览器。两本已迁移的项目教材保留旧地址跳转，查询和片段随跳转保留。

按[仓库约定](../AGENTS.md)核对可公开的差异，按当次授权提交、推送。推送 `main` 的站点变更后，[发布流程](../.github/workflows/knowledge-pages.yml)只检出 `site/`，检查成功后上传 `site/dist/`。部署完成后执行 `node site/verify.mjs --online <完整部署提交号>`，实查本次改动所在节。失败时区分本地、推送、部署和在线核验，必要时用新提交回退网站改动。
