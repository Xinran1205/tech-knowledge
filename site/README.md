# Tech Knowledge 技术知识站

[在线课程](https://xinran1205.github.io/tech-knowledge/) · [学习路线](https://xinran1205.github.io/tech-knowledge/#route) · [知识地图](https://xinran1205.github.io/tech-knowledge/#map)

从同一家小店的促销和客服系统出发。可以从第一课顺读，也可以挑一个问题，先读推导再改实验条件。按 `/` 搜索标题与正文。书签和字号只保留在当前浏览器。网页不读取课堂档案，也不认定掌握程度。

## 如何增加一课

1. 在 `content/catalog.json` 登记唯一的课程标识、所属主题、标题、导语、学过哪些课会更容易及实验名。前置课排在本课之前。学习路线、地图、搜索和上下篇都由同一份目录生成。
2. 在 `content/标识.md` 从可复现的业务问题开始。给出输入、机制、图解、反例和回到现场的验证办法。正文用二三级标题。涉及实际产品行为时注明适用条件与一手资料。只整理可公开的技术内容，避免复制个人笔记和已有原文。
3. 在读者能够自己预测结果的位置单独放一行 `<!--lab-->`。在 `labs.js` 和 `labs.css` 维护实验。保证只改一个条件就能复算结果，图和解释同步更新。交代简化的假设，检查键盘与小屏操作，给出恢复初值的方法。
4. 在 `verify.mjs` 加上能揭露错误计算的结果检查。手工复算至少一组临界值和一组反例，核对正文、图和实验是否相符。正文禁止嵌入任意 HTML。只链接已存在的站内课或 HTTPS 资料。

## 本地预览和发布

在仓库根目录使用 Node.js 24、npm 和 Chrome。必要时用 `BOOK_BROWSER` 指定 Chromium 可执行文件。

```powershell
npm.cmd ci --prefix site --ignore-scripts
npm.cmd --prefix site run build
npm.cmd --prefix site test
python -B scripts/study.py check
```

直接打开 `site/dist/index.html`。构建只读本目录的前端和公开课程，输出独立静态文件。保留原有两个教材网址的跳转，目标固定，查询和片段原样带到新站。旧链接不能依赖临时构建路径。

按[仓库约定](../AGENTS.md)取得发布授权后，单独核对公开差异。推送 `main` 上的站点或发布流程变更后，[Pages 工作流](../.github/workflows/knowledge-pages.yml)只检出 `site/`，构建和浏览器验收成功后仅上传 `site/dist/`。部署完成后执行 `node site/verify.mjs --online <完整部署提交号>`。若新版本有问题，用新提交回退相关站点变更并复核，不改课堂状态。
