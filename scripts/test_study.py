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
        plan = ['<a name="overview"></a>\n## 全图']
        self.codes = []
        for i, prefix in enumerate("cadbmi", 1):
            plan.append(f'<a name="phase{i:02d}"></a>\n## 阶段 {i}')
            for j in range(1, 4):
                code = f"{prefix}{j:02d}"
                self.codes.append(code)
                plan.append(f'<a name="{code}"></a>\n### {code.upper()} 课程\n案例 {code}')
        study.PLAN.write_text("\n".join(plan) + "\n", encoding="utf-8")
        study.MAP.mkdir()
        self.url = study.relative(self.path)
        (study.MAP / "ai.md").write_text(f"[案例](../{self.url}#event)", encoding="utf-8")
        self.save((1, "下次", 0), (2, "A01", 0))
        self.run_tool("indexes", "--write")

    def save(self, *items, module="c01"):
        table = "| 题源 | 再问 | 间隔天数 | 下次验证 |\n| --- | --- | ---: | --- |\n"
        for n, trigger, interval in items:
            table += f"| [{self.day} Q{n}]({self.url}#recall) | {trigger} | {interval} | 换例 |\n"
        study.STATE.write_text(
            f"## 下一步\n[课程](LEARNING-PLAN.md#{module}) [记录]({self.url})\n> 主线问题？\n"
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
        self.assertIn("案例 c01", out)
        self.assertIn("可复习 1/2", out)
        for hidden in ("案例 c02", "问甲", "问乙", "共用一份收据", "正文答案"):
            self.assertNotIn(hidden, out)
        review = self.run_tool("review", "--one", "--on", "2021-01-01")
        self.assertIn("问甲", review)
        self.assertNotIn("问乙", review)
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

    def test_every_lesson_is_bounded_and_shows_only_next_title(self):
        for i, code in enumerate(self.codes):
            with self.subTest(code=code):
                self.save(module=code)
                out = self.run_tool("next")
                self.assertIn(f"案例 {code}\n", out)
                self.assertEqual(out.count("案例"), 1)
                if i + 1 < len(self.codes):
                    self.assertIn(f"{self.codes[i+1].upper()} 课程", out)
                else:
                    self.assertNotIn("后续衔接", out)

    def test_stale_handoff_blocks_resume_but_allows_review(self):
        latest = study.day_file(date(2021, 1, 2))
        latest.parent.mkdir(parents=True)
        latest.write_bytes(self.path.read_bytes())
        with self.assertRaisesRegex(ValueError, "最近正式记录"):
            self.run_tool("next")
        self.assertIn("问甲", self.run_tool("review", "--on", "2021-01-02"))

    def test_final_phase_preserves_overdue_reviews(self):
        self.save((2, "M03", 0), module="i03")
        self.run_tool("check")
        out = self.run_tool("next", "--on", "2021-01-05")
        self.assertIn("阶段 6", out)
        self.assertIn("案例 i03", out)
        self.assertNotIn("问乙", out)
        self.assertIn("问乙", self.run_tool("review", "--one", "--on", "2021-01-05"))

    def test_due_date_topic_trigger_and_priority(self):
        self.save((1, "下次", 0), (2, "2021-01-04", 3), (3, "A01", 0))
        self.assertNotIn("问乙", self.run_tool("review", "--on", "2021-01-03"))
        out = self.run_tool("review", "--one", "--on", "2021-01-04")
        self.assertIn("问乙", out)
        self.assertIn("共用一份收据", out)
        for hidden in ("换例", "核对", "#event", "正文答案", "仅供导师排期"):
            self.assertNotIn(hidden, out)
        self.assertNotIn("问甲", out)
        self.assertNotIn("问丙", out)
        self.assertNotIn("问丙", self.run_tool("review", "--on", "2021-01-04"))
        self.save((3, "A01", 0), module="a01")
        self.assertIn("问丙", self.run_tool("review", "--on", "2021-01-05"))
        self.save((3, "A01", 0), module="d03")
        self.assertIn("问丙", self.run_tool("review", "--on", "2021-01-05"))

    def test_outline_uses_syllabus_order_and_marks_only_current(self):
        self.save(module="d02")
        before = study.STATE.read_bytes()
        out = self.run_tool("outline")
        titles = [line.split()[-2] for line in out.splitlines() if line.endswith("课程")]
        self.assertEqual(titles, [code.upper() for code in self.codes])
        self.assertEqual(out.count("→"), 1)
        self.assertIn("→ D02", out)
        self.assertNotIn("案例", out)
        self.assertEqual(before, study.STATE.read_bytes())
        self.assertIn("案例 d02", self.run_tool("module", "phase03"))
        with self.assertRaises(ValueError):
            self.run_tool("module", "A1")

    def test_action_can_resume_without_quiz(self):
        text = study.STATE.read_text(encoding="utf-8").replace("主线问题？", "沿用上节案例做一次演示。")
        study.STATE.write_text(text, encoding="utf-8")
        self.run_tool("check")
        self.assertIn("案例做一次演示", self.run_tool("next"))

    def test_invalid_syllabus_or_non_lesson_stop_blocks_handoff(self):
        original = study.PLAN.read_text(encoding="utf-8")
        for old, new in (("phase02", "phase07"), ("d01", "d05"), ("B02 课程", "B01 课程"),
                         ("案例 i02", ""), ("### A02 课程", "## A02 课程")):
            study.PLAN.write_text(original.replace(old, new), encoding="utf-8")
            for cmd in ("check", "next"):
                with self.subTest(cmd=cmd, old=old), self.assertRaises(ValueError):
                    self.run_tool(cmd)
        study.PLAN.write_text(original, encoding="utf-8")
        for key in ("d99", "w01", "a1", "phase04", "overview"):
            self.save(module=key)
            for cmd in ("check", "next"):
                with self.subTest(cmd=cmd, key=key), self.assertRaises(ValueError):
                    self.run_tool(cmd)

    def test_lesson_material_anchors_are_checked(self):
        material = study.ROOT / "lessons" / "example.md"
        material.parent.mkdir()
        material.write_text("[旧链接](../LEARNING-PLAN.md#c98)", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "c98"):
            self.run_tool("check")

    def test_reader_dependencies_are_not_lesson_material(self):
        reader = study.ROOT / "lessons" / "agentflow" / "reader"
        dependency = reader / "node_modules" / "library"
        dependency.mkdir(parents=True)
        (dependency / "README.md").write_text("[上游说明](missing.md)", encoding="utf-8")
        self.run_tool("check")
        (reader / "README.md").write_text("[教材说明](missing.md)", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "missing.md"):
            self.run_tool("check")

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

    def archive_period(self):
        archive = study.ROOT / "archive"
        archive.mkdir()
        for directory in (study.LEARNING, study.MAP):
            self.assertEqual(directory.resolve().parent, study.ROOT)
            directory.rename(archive / directory.name)
            directory.mkdir()
        study.STATE.write_text(
            "## 下一步\n[云计算](LEARNING-PLAN.md#c01)\n> 从促销案例开讲。\n\n## 复习队列\n暂无\n",
            encoding="utf-8")
        return archive

    def test_archive_is_isolated_and_first_day_can_start_on_same_date(self):
        archive = self.archive_period()
        old_day = archive / self.url
        before = old_day.read_bytes()
        self.run_tool("indexes", "--write")
        self.run_tool("indexes", "--check")
        self.assertIn("0 个学习日", self.run_tool("check"))
        self.assertIn("促销案例", self.run_tool("next", "--on", str(self.day)))
        self.assertIn("无到期题", self.run_tool("review", "--on", "2030-01-01"))
        for args in (("search", "正文答案"), ("find", "案例"), ("recall", str(self.day)),
                     ("read", str(self.day), "event")):
            with self.subTest(args=args), self.assertRaises(ValueError):
                self.run_tool(*args)
        self.assertFalse(self.path.exists())
        self.path.parent.mkdir(parents=True)
        self.path.write_text(before.decode().replace("测试课", "云计算").replace("正文答案", "新课内容"),
                             encoding="utf-8")
        (study.MAP / "README.md").write_text(f"[云计算](../{self.url}#event)", encoding="utf-8")
        self.save((1, "2021-01-02", 1))
        self.run_tool("indexes", "--write")
        self.assertIn("1 个学习日", self.run_tool("check"))
        self.assertIn("新课内容", self.run_tool("read", str(self.day), "event"))
        self.assertIn("云计算", self.run_tool("find", "云计算"))
        self.assertIn("问甲", self.run_tool("review", "--one", "--on", "2021-01-02"))
        self.assertEqual(before, old_day.read_bytes())

    def test_empty_period_cannot_erase_stale_index_or_revive_archived_question(self):
        archive = self.archive_period()
        index = study.LEARNING / "README.md"
        original = (archive / "learning/README.md").read_bytes()
        index.write_bytes(original)
        with self.assertRaisesRegex(ValueError, "保留原索引"):
            self.run_tool("indexes", "--write")
        self.assertEqual(index.read_bytes(), original)
        self.save((1, "下次", 0))
        with self.assertRaisesRegex(ValueError, "本期没有题源"):
            self.run_tool("review")

    def test_current_plan_must_not_import_archived_lessons(self):
        self.archive_period()
        self.run_tool("indexes", "--write")
        with study.PLAN.open("a", encoding="utf-8") as f:
            f.write(f"\n[日期](archive/{self.url})\n")
        with self.assertRaisesRegex(ValueError, "停用的归档"):
            self.run_tool("check")

    def test_invalid_queue_fails_audit(self):
        self.run_tool("check")
        for row in ((4, "下次", 0), (1, "W13", 0), (1, "D99", 0), (1, "C01", 1), (1, "2021-01-03", 7),
                    (1, "下次", 3), (1, "2021-02-30", 1), (1, "2021-01-22", 4)):
            with self.subTest(row=row), self.assertRaises(ValueError):
                self.save(row)
                self.run_tool("check")
        self.save((1, "下次", 0), (1, "C02", 0))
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
