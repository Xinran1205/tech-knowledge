# Tech Knowledge｜个人技术学习与知识体系

> 在 ChatGPT 中理解、推导、讨论和验证；在 GitHub 中保存真实学习轨迹与可重建理解的技术笔记。按日期存储学习成果，按主题建立知识联系。

## 快速导航

| 入口 | 用途 |
| --- | --- |
| [学习记录与笔记](learning/README.md) | 按年、周、日查看实际所学、理解深度及完整笔记 |
| [当前学习状态](LEARNING-STATE.md) | 恢复教学起点、遗留任务及间隔复习队列 |
| [双周课程计划](LEARNING-PLAN.md) | 未来学习方向、知识依赖与阶段预算 |
| [知识地图](knowledge-map/README.md) | 跨日期按技术主题定位相关学习笔记 |
| [参考资料](reference/README.md) | 未完成日期或范围校准的旧资料；不作为学习成果 |
| [学习制度](LEARNING.md) · [个人画像](PROFILE.md) | 教学方法、时间预算、能力边界与长期目标 |
| [AI 维护规范](AGENTS.md) | 文件职责、读写流程、内容质量与事实核验 |

## 学习方向

**主线：AI-native Backend & Application Engineering。** 以现代后端与软件工程为基础，逐步理解 AI 应用、RAG、Agent 以及系统的可靠交付。[AI](knowledge-map/ai.md) 与 [Software & Systems](knowledge-map/software.md) 是同一主线的两个知识视角。

**辅线：知识巩固与技术探索。** 按需要恢复计算机基础、数学、ML/DL；按兴趣研究 VLM、World Models、HPC、Web3 等，见 [Explorations](knowledge-map/explorations.md)。

知识地图中的方向不是已学清单，未来计划不等于学习成果。

## 仓库结构

```text
tech-knowledge/
├── README.md
├── PROFILE.md
├── LEARNING.md
├── LEARNING-PLAN.md
├── LEARNING-STATE.md
├── AGENTS.md
├── learning/             # 实际学习：日总览 + 当日知识正文
│   └── YYYY/Www/YYYY-MM-DD/
│       ├── README.md     # 当天所学、深度、证据与笔记入口
│       └── topic.md      # 按完整知识模块拆分，可有多篇或没有
├── knowledge-map/        # 按主题跨日期索引，不复制知识正文
└── reference/            # 未校准的存量资料，不计入正式学习
```

每个年、周目录也有 README，用于索引与汇总。示意路径不是预建目录。

## 学习理念与执行

**知识驱动、基础起步、逐层深入、架构导向、AI 协同实践。** 允许从零开始，但不以入门为终点；深入机制、数学/算法、协议、源码和系统设计取舍。实践服务于理解与迁移，重视架构判断、阅读和验证代码以及指导 AI 可靠实现，而不是项目数量、手写代码量或 API 记忆。

自 2026-12-14 起试行每周 14 h（双周 28 h、四周 56 h，允许合理浮动）；每日任务按实际进度、复习及精力调整。降低知识覆盖速度而不降低理解深度，未完成时长不形成欠账，必要知识自然顺延。具体见 [LEARNING.md](LEARNING.md)。

开始学习前先读当前状态与计划，再定位相关日期和技术笔记；不读取整个仓库，也不从已有资料反推掌握程度。结束后经授权更新当天记录、实际产生的知识笔记、索引及滚动状态。大型项目另存独立仓库。

**事实边界：** 每日记录是实际学习事实的主来源；技术笔记保存原理，知识地图保存链接，滚动状态保存当前待办。旧资料、AI 补充和未来计划不得被当成已经学习或掌握的内容。
