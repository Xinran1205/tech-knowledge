"""Exercise the classroom in an isolated repository, independent of personal notes."""
from contextlib import redirect_stdout
from datetime import date
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import study


class ClassroomTest(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name).resolve()
        (root / "README.md").write_text("# 测试课堂\n", encoding="utf-8")
        paths = patch.multiple(study, ROOT=root, LEARNING=root / "learning",
                               MAP=root / "knowledge-map", PLAN=root / "LEARNING-PLAN.md",
                               STATE=root / "LEARNING-STATE.md")
        paths.start()
        self.addCleanup(paths.stop)
        self.day = date(2021, 1, 1)
        self.path = study.day_file(self.day)
        self.path.parent.mkdir(parents=True)
        self.path.write_text("""# 2021-01-01｜测试课

有效学习约 25 分钟

## 内容索引
[现象](#event)

<a name="recall"></a>
## 主动回忆
第 2–3 题共用一份收据。

1. 问甲 [核对](#event)
2. 问乙 [核对](#event)
3. 问丙 [核对](#event)

<a name="event"></a>
## 现象
正文答案

## 学习证据
经提示完成。
""", encoding="utf-8")
        study.PLAN.write_text('<a name="overview"></a>\n## 全图\n' + "".join(
            f'<a name="w{i:02d}"></a>\n### Week {i}\n案例 {i}\n' for i in range(1, 13))
            + '<a name="phase04"></a>\n## 反馈阶段\n', encoding="utf-8")
        study.MAP.mkdir()
        self.url = study.relative(self.path)
        (study.MAP / "ai.md").write_text(f"[案例](../{self.url}#event)", encoding="utf-8")
        self.save((1, "下次", 0), (2, "W02", 0))
        self.run_tool("indexes", "--write")

    def save(self, *items, week="01"):
        table = "| 题源 | 再问 | 间隔天数 | 下次验证 |\n| --- | --- | ---: | --- |\n"
        for n, trigger, interval in items:
            table += f"| [{self.day} Q{n}]({self.url}#recall) | {trigger} | {interval} | 换例 |\n"
        study.STATE.write_text(
            f"## 下一步\n[课程](LEARNING-PLAN.md#w{week}) [记录]({self.url})\n> 主线问题？\n"
            f"## 复习队列\n{table if items else '暂无'}\n", encoding="utf-8")

    def run_tool(self, *args):
        output = StringIO()
        with patch.object(study.sys, "argv", ["study.py", *args]), redirect_stdout(output):
            study.main()
        return output.getvalue()

    def test_resume_does_not_write_or_reveal_other_questions(self):
        before = study.STATE.read_bytes()
        out = self.run_tool("next", "--on", "2021-01-01")
        self.assertIn("主线问题", out)
        self.assertIn("案例 1", out)
        self.assertNotIn("案例 2", out)
        self.assertIn("问甲", out)
        for hidden in ("问乙", "共用一份收据", "正文答案"):
            self.assertNotIn(hidden, out)
        self.assertEqual(before, study.STATE.read_bytes())

    def test_missing_or_ambiguous_resume_point(self):
        original = study.STATE.read_text(encoding="utf-8")
        for replacement in ("首课待开始", "> ？", "> 问题一？\n> 问题二？",
                            "```\n> 示例？\n```", "> 正题？\n## 下一步\n> 多余？"):
            study.STATE.write_text(original.replace("> 主线问题？", replacement), encoding="utf-8")
            for cmd in ("check", "next"):
                with self.subTest(replacement=replacement, cmd=cmd), self.assertRaises(ValueError):
                    self.run_tool(cmd)

    def test_duplicate_queue_cannot_hide_reviews(self):
        with study.STATE.open("a", encoding="utf-8") as f:
            f.write("\n## 复习队列\n暂无\n")
        for cmd in ("check", "next", "review"):
            with self.subTest(cmd=cmd), self.assertRaisesRegex(ValueError, "重复章节"):
                self.run_tool(cmd)

    def test_every_week_stays_in_its_own_section(self):
        for week in range(1, 13):
            with self.subTest(week=week):
                self.save(week=f"{week:02d}")
                out = self.run_tool("next")
                self.assertIn(f"案例 {week}\n", out)
                self.assertEqual(out.count("案例"), 1)

    def test_stale_handoff_blocks_resume_but_allows_review(self):
        latest = study.day_file(date(2021, 1, 2))
        latest.parent.mkdir(parents=True)
        latest.write_bytes(self.path.read_bytes())
        with self.assertRaisesRegex(ValueError, "最近正式记录"):
            self.run_tool("next")
        self.assertIn("问甲", self.run_tool("review", "--on", "2021-01-02"))

    def test_feedback_phase_preserves_overdue_reviews(self):
        self.save((2, "W12", 0))
        current = study.STATE.read_text(encoding="utf-8").replace("#w01", "#phase04")
        study.STATE.write_text(current, encoding="utf-8")
        self.run_tool("check")
        out = self.run_tool("next", "--on", "2021-01-05")
        self.assertIn("反馈阶段", out)
        self.assertNotIn("案例 12", out)
        self.assertIn("问乙", out)

    def test_due_date_week_trigger_and_priority(self):
        self.save((1, "下次", 0), (2, "2021-01-04", 3), (3, "W02", 0))
        self.assertNotIn("问乙", self.run_tool("review", "--on", "2021-01-03"))
        out = self.run_tool("next", "--on", "2021-01-04")
        self.assertIn("问乙", out)
        self.assertIn("共用一份收据", out)
        self.assertNotIn("问甲", out)
        self.assertNotIn("问丙", out)
        self.save((3, "W02", 0), week="03")
        self.assertIn("问丙", self.run_tool("review", "--on", "2021-01-05"))

    def test_overdue_review_uses_actual_date(self):
        self.save((1, "2021-01-04", 3))
        out = self.run_tool("review", "--on", "2021-01-10")
        self.assertIn("2021-01-17", out)
        self.assertIn("2021-01-11", out)
        self.assertEqual(out.count("问甲"), 1)
        self.save((1, "2021-01-31", 30))
        self.assertIn("移出", self.run_tool("review", "--on", "2021-02-01"))

    def test_empty_queue(self):
        self.save()
        self.run_tool("check")
        self.assertIn("无到期题", self.run_tool("next"))

    def test_invalid_queue_fails_audit(self):
        self.run_tool("check")
        for row in ((4, "下次", 0), (1, "W13", 0), (1, "2021-01-03", 7),
                    (1, "下次", 3), (1, "2021-02-30", 1), (1, "2021-01-22", 4)):
            with self.subTest(row=row), self.assertRaises(ValueError):
                self.save(row)
                self.run_tool("check")
        self.save((1, "下次", 0), (1, "W02", 0))
        with self.assertRaises(ValueError):
            self.run_tool("check")

    def test_iso_year_and_repeated_wrapup(self):
        self.assertEqual(self.url, "learning/2020/W53/2021-01-01/README.md")
        week = self.path.parents[1] / "README.md"
        before = week.read_text(encoding="utf-8") + "\n手写复盘\n"
        week.write_text(before, encoding="utf-8")
        self.path.write_text(self.path.read_text(encoding="utf-8").replace("25", "35"), encoding="utf-8")
        self.run_tool("indexes", "--write")
        once = week.read_bytes()
        self.run_tool("indexes", "--write")
        self.assertEqual(once, week.read_bytes())
        self.assertEqual(week.read_text(encoding="utf-8"), before.replace("25", "35"))
        self.run_tool("check")

    def test_protect_damaged_index(self):
        index = study.LEARNING / "README.md"
        index.write_text("缺少标记的手写内容", encoding="utf-8")
        before = index.read_bytes()
        with self.assertRaises(ValueError):
            self.run_tool("indexes", "--write")
        self.assertEqual(index.read_bytes(), before)
