"""Read learning notes and maintain their indexes (Python 3.10+, standard library)."""
import argparse
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from difflib import unified_diff
import os
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
LEARNING = ROOT / "learning"
MAP = ROOT / "knowledge-map"
STATE = ROOT / "LEARNING-STATE.md"
PLAN = ROOT / "LEARNING-PLAN.md"
ANCHOR = re.compile(r'<a\s+(?:name|id)="([a-z0-9-]+)"></a>')
HEADING = re.compile(r"^(#{1,6})\s+(.+)$")
QUESTION = re.compile(r"^(\d+)\.\s+")
EVIDENCE = {"学习证据", "学习记录"}
BEGIN = "<!-- study:index -->"
END = "<!-- /study:index -->"
EMPTY_INDEX = "暂无学习记录。"
INTERVALS = (1, 3, 7, 14, 30)
PHASES = ("c", "a", "d", "b", "m", "i")
MODULE_LINK = re.compile(r"\]\(LEARNING-PLAN\.md#([a-z0-9-]+)\)")
QUESTION_LINK = re.compile(r"\[(\d{4}-\d{2}-\d{2}) Q([1-9]\d*)\]\(([^()]+)#recall\)")


def relative(path):
    return path.relative_to(ROOT).as_posix()


def day_file(day):
    year, week, _ = day.isocalendar()
    return LEARNING / str(year) / f"W{week:02d}" / day.isoformat() / "README.md"


def source(path):
    if not path.resolve().is_relative_to(ROOT):
        raise ValueError(f"路径超出仓库 {path}")
    return path.read_text(encoding="utf-8")


def visible_lines(lines):
    """Mask code for navigation, retaining original line numbers and source text."""
    fence = None
    for line in lines:
        if fence:
            if re.fullmatch(r" {0,3}" + fence + r"\s*", line):
                fence = None
            yield ""
        elif match := re.match(r"^ {0,3}(`{3,}|~{3,})", line):
            run = match[1]
            fence = run[0] + "{%d,}" % len(run)
            yield ""
        else:
            yield re.sub(r"(`+).*?\1", "", line).strip()
    if fence:
        raise ValueError("代码围栏未闭合")


@dataclass
class Section:
    name: str
    anchor: str
    level: int
    start: int
    stop: int


class Document:
    """A small reader for the repository's explicit anchors and ATX headings."""
    def __init__(self, path):
        self.path = path
        self.lines = source(path).splitlines()
        try:
            self.visible = list(visible_lines(self.lines))
        except ValueError as e:
            raise ValueError(f"{relative(path)}: {e}") from e
        self.anchors = set()
        self.sections = []
        active = []
        pending = ""
        boundary = 0
        for i, line in enumerate(self.visible):
            if anchor := ANCHOR.fullmatch(line):
                if anchor[1] in self.anchors:
                    raise ValueError(f"{relative(path)}:{i+1} 重复锚点 #{anchor[1]}")
                self.anchors.add(anchor[1])
                pending = anchor[1]
                boundary = i
            elif heading := HEADING.fullmatch(line):
                level = len(heading[1])
                while active and active[-1].level >= level:
                    active.pop().stop = boundary if pending else i
                item = Section(heading[2], pending, level, i, len(self.lines))
                active.append(item)
                self.sections.append(item)
                pending = ""
            elif line:
                pending = ""

    def get(self, key):
        matches = [s for s in self.sections if s.anchor == key or s.name == key]
        if len(matches) != 1:
            issue = "重复" if matches else "缺少"
            raise ValueError(f"{relative(self.path)} {issue}章节 {key}")
        return matches[0]

    def block(self, item):
        return "\n".join(self.lines[item.start:item.stop]).strip().removesuffix("---").strip()

    def questions(self):
        section = self.get("recall")
        points = []
        for i in range(section.start + 1, section.stop):
            if m := QUESTION.match(self.visible[i]):
                points.append((int(m[1]), i))
        if not points or [n for n, _ in points] != list(range(1, len(points)+1)):
            raise ValueError(f"{relative(self.path)} 主动回忆需要从 1 开始的连续编号题目")
        return section, points

    def recall(self, number):
        item, points = self.questions()
        if number is None:
            return self.block(item)
        if not 1 <= number <= len(points):
            raise ValueError(f"没有第 {number} 题，共 {len(points)} 题")
        lines = [self.lines[item.start]]
        for line in self.lines[item.start+1:points[0][1]]:
            scope = re.match(r"第\s*(\d+)\s*[–—~-]\s*(\d+)\s*题", line)
            if not line.strip() and not lines[-1].strip():
                continue
            if not scope or int(scope[1]) <= number <= int(scope[2]):
                lines.append(line)
        start = points[number-1][1]
        stop = points[number][1] if number < len(points) else item.stop
        return "\n".join(lines + self.lines[start:stop]).strip().removesuffix("---").strip()


class Course:
    """Read lesson order from the syllabus, shared by handoff and review triggers."""

    def __init__(self, plan):
        self.plan = plan
        self.lessons = {}
        self.phase_for = {}
        expected = [f"phase{i:02d}" for i in range(1, len(PHASES) + 1)]
        phases = [s for s in plan.sections if s.anchor.startswith("phase")]
        if [s.anchor for s in phases] != expected or any(s.level != 2 for s in phases):
            raise ValueError("大纲的六个阶段缺失或乱序，请核对 phase01 至 phase06")
        for prefix, phase in zip(PHASES, phases):
            parts = [s for s in plan.sections if phase.start < s.start < phase.stop and s.level == 3]
            if not parts:
                raise ValueError(f"{phase.name} 缺少专题")
            for i, lesson in enumerate(parts, 1):
                key = f"{prefix}{i:02d}"
                if lesson.anchor != key or lesson.name.split()[0] != key.upper():
                    raise ValueError(f"{relative(plan.path)}:{lesson.start+1} 应为专题 {key.upper()} 和锚点 #{key}")
                if not any(row.strip() for row in plan.lines[lesson.start+1:lesson.stop]):
                    raise ValueError(f"{key.upper()} 缺少教学内容")
                self.lessons[key] = lesson
                self.phase_for[key] = phase
        # A misplaced ## heading can silently cut the rest of a phase off.
        for anchor in plan.anchors:
            if re.fullmatch(r"[a-z]\d{2}", anchor) and anchor not in self.lessons:
                raise ValueError(f"专题 #{anchor} 应在对应阶段下，紧邻三级标题")
        self.order = {key: i for i, key in enumerate(self.lessons)}

    def position(self, code):
        try:
            return self.order[code.lower()]
        except KeyError:
            raise ValueError(f"大纲中没有接课专题 {code}") from None

    def outline(self, current):
        previous = None
        for key, lesson in self.lessons.items():
            phase = self.phase_for[key]
            if phase != previous:
                print(f"\n{phase.name}")
                previous = phase
            print(" →" if key == current else "  ", lesson.name)

    def brief(self, key):
        print(f"\n{self.phase_for[key].name}")
        print(self.plan.block(self.lessons[key]))
        following = self.position(key) + 1
        if following < len(self.lessons):
            upcoming = list(self.lessons.values())[following]
            print(f"\n后续衔接（按理解推进） {upcoming.name}")
        else:
            print("\n综合实践后按证据回访薄弱专题，保留接续位置。")


def current_module(state, course):
    step = state.get("下一步")
    lines = state.visible[step.start+1:step.stop]
    modules = MODULE_LINK.findall("\n".join(lines))
    if len(modules) != 1:
        raise ValueError("下一步应恰有一个指向大纲中当前专题的链接")
    course.position(modules[0])
    return modules[0]


def resume_step(state):
    step = state.get("下一步")
    prompts = [state.lines[i].strip()[1:].strip() for i in range(step.start+1, step.stop)
               if state.visible[i].startswith(">")]
    if len(prompts) != 1 or not re.search(r"\w", prompts[0]):
        raise ValueError("下一步需要独立一行的接续动作或主线问题，以 > 开头")
    paths = daily_paths()
    records = [urlsplit(raw).path for line, raw in links(state) if step.start < line <= step.stop]
    if not paths and any(path.startswith(("learning/", "archive/")) for path in records):
        raise ValueError("本期尚无学习日，请移除下一步中的旧记录链接")
    if paths and relative(paths[0]) not in records:
        raise ValueError("下一步缺少最近正式记录")
    return state.block(step)


@dataclass(frozen=True)
class Review:
    day: date
    number: int
    trigger: str
    interval: int
    focus: str

    def ready(self, today, course, module):
        if today < self.day:
            return False
        if self.trigger == "下次":
            return True
        if not self.interval:
            return course.position(self.trigger) <= course.position(module)
        return date.fromisoformat(self.trigger) <= today

    def suggestion(self, today):
        tomorrow = today + timedelta(days=1)
        if not self.interval:
            return f"实际作答后首次排期 {tomorrow}（1 天）"
        if self.interval == INTERVALS[-1]:
            passed = "独立迁移后可移出，保留原题和证据"
        else:
            days = next(n for n in INTERVALS if n > self.interval)
            passed = f"独立通过后可排 {today + timedelta(days=days)}（{days} 天）"
        return f"{passed}。需提示则排 {tomorrow}（1 天）"


def reviews(state, course):
    section = state.get("复习队列")
    rows = [line.strip() for line in state.lines[section.start + 1:section.stop] if line.strip()]
    if rows == ["暂无"]:
        return []
    if len(rows) < 3 or rows[0].replace(" ", "") != "|题源|再问|间隔天数|下次验证|" or not re.fullmatch(
            r"\|(?:\s*:?-{3,}:?\s*\|){4}", rows[1]):
        raise ValueError("复习队列表头或分隔行错误，空队列写「暂无」")
    items = {}
    for row in rows[2:]:
        fields = [s.strip() for s in row.split("|")]
        if len(fields) != 6 or fields[0] or fields[-1] or not all(fields[1:-1]):
            raise ValueError(f"复习题需要四列 {row}")
        _, link, trigger, interval, focus, _ = fields
        ref = QUESTION_LINK.fullmatch(link)
        if not ref:
            raise ValueError(f"无效题源 {link}")
        day, number = date.fromisoformat(ref[1]), int(ref[2])
        if (day, number) in items or ref[3] != relative(day_file(day)):
            raise ValueError(f"重复题号或日期与路径不符 {link}")
        if not day_file(day).is_file():
            raise ValueError(f"本期没有题源 {day} Q{number}")
        if interval not in {str(i) for i in (0, *INTERVALS)}:
            raise ValueError(f"无效复习间隔 {row}")
        if trigger == "下次" or trigger.lower() in course.lessons:
            if interval != "0":
                raise ValueError(f"已有间隔的题应填写实际到期日 {row}")
        elif (interval == "0" or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", trigger)
              or date.fromisoformat(trigger) < day + timedelta(days=int(interval))):
            raise ValueError(f"到期日与题源日期或间隔不一致 {row}")
        items[day, number] = Review(day, number, trigger, int(interval), focus)
    return list(items.values())


def classroom(command, today, one=False):
    course = Course(Document(PLAN))
    state = Document(STATE)
    module = current_module(state, course)
    if command == "outline":
        course.outline(module)
        return
    queue = reviews(state, course)
    due = [item for item in queue if item.ready(today, course, module)]
    if command == "next":
        print(resume_step(state))
        course.brief(module)
        print("\n备课提示 · 先接当前场景和停点，讲清一段机制，按需示范。无需每轮出题。")
        print(f"本地记录位置（按需创建） {relative(day_file(today))}")
        if due:
            print(f"{today} · 可复习 {len(due)}/{len(queue)} 题。专门复习时用 review --one。")
        else:
            print("无到期题，可直接继续。")
        return
    # Scheduled dates first, then untimed prompts in the teacher's order.
    due.sort(key=lambda item: item.trigger if item.interval else "next")
    print(f"\n{today} · 可复习 {len(due)}/{len(queue)} 题")
    if not due:
        print("无到期题。")
        return
    if one:
        item = due[0]
        question = Document(day_file(item.day)).recall(item.number)
        print(f"\n{item.day} Q{item.number}")
        # The full queue retains the teacher's focus, references and schedule.
        print(re.sub(r"[ \t]*\[核对[^\]]*\]\([^)]+\)", "", question))
        return
    for item in due:
        print(f"\n{item.day} Q{item.number} · {item.trigger} · {item.focus}")
        path = day_file(item.day)
        print(relative(path))
        print(Document(path).recall(item.number))
        print(f"仅供导师排期，{item.suggestion(today)}。")


def daily_paths():
    return sorted(LEARNING.glob("*/*/*/README.md"), reverse=True)


def results(term, body):
    if not term.strip():
        raise ValueError("请输入关键词")
    needle = term.casefold()
    paths = daily_paths() if body else sorted(MAP.glob("*.md"))
    for path in paths:
        doc = Document(path)
        if not body:
            for i, line in enumerate(doc.lines):
                if "../learning/" in doc.visible[i] and needle in line.casefold():
                    yield f"{relative(path)}:{i+1}  {line}"
            continue
        for item in doc.sections:
            if item.level != 2 or item.name == "内容索引" or item.anchor == "recall":
                continue
            for i in range(item.start, item.stop):
                line = doc.lines[i]
                pos = line.casefold().find(needle)
                if pos >= 0:
                    key = f"#{item.anchor}" if item.anchor else item.name
                    snippet = line[max(0, pos-45):pos+len(term)+65].strip()
                    yield f"{relative(path)}:{i+1} {key}  {snippet}"
                    break


@dataclass
class Day:
    day: date
    title: str
    minutes: int | None
    approx: bool

    @classmethod
    def parse(cls, doc):
        try:
            day = date.fromisoformat(doc.path.parent.name)
        except ValueError as e:
            raise ValueError("无效学习日期") from e
        if day_file(day) != doc.path:
            raise ValueError(f"ISO 周或日期错误，应为 {relative(day_file(day))}")
        title = re.fullmatch(rf"# {day}\s*[｜|]\s*(.+)", doc.lines[0] if doc.lines else "")
        if not title:
            raise ValueError("标题应为 # YYYY-MM-DD｜主题，与路径一致")
        head = next((s.start for s in doc.sections if s.level == 2), len(doc.lines))
        time = re.findall(r"有效学习(?:时长)?\s*[：:]?\s*(未知|(约)?\s*(\d+)\s*分钟)",
                          "\n".join(doc.visible[:head]))
        if len(time) != 1:
            raise ValueError("页首应有一处全日有效学习分钟数或未知标记")
        _, approx, minutes = time[0]
        return cls(day, title[1].replace("|", "｜"), int(minutes) if minutes else None, bool(approx))


def duration(days):
    known = [d for d in days if d.minutes is not None]
    if not known:
        return "未知"
    value = "约 " if any(d.approx for d in known) else ""
    value += f"{sum(d.minutes for d in known)} 分钟"
    if missing := len(days) - len(known):
        value += f"（另 {missing} 天未知）"
    return value


def index_tables(days):
    """Generate only fields owned by the notes; commentary lives outside markers."""
    if not days:
        yield LEARNING, "学习记录", [EMPTY_INDEX]
        return
    years, weeks = defaultdict(list), defaultdict(list)
    ordered = sorted(days, key=lambda x: x.day, reverse=True)
    for d in ordered:
        year, week, _ = d.day.isocalendar()
        years[year].append(d)
        weeks[year, week].append(d)

    recent = ["## 最近学习日", "", "| 日期 | 主题 |", "| --- | --- |"]
    for d in ordered[:7]:
        link = day_file(d.day).relative_to(LEARNING).as_posix()
        recent.append(f"| [{d.day}]({link}) · [自测]({link}#recall) | {d.title} |")
    recent += ["", "## 按年查阅", "", "| 年度 | 已确认学习日 | 已报告有效时长 |", "| --- | ---: | ---: |"]
    for year, group in years.items():
        recent.append(f"| [{year}]({year}/README.md) | {len(group)} | {duration(group)} |")
        annual = ["| 周次 | 日期 | 已确认学习日 | 已报告有效时长 |", "| --- | --- | ---: | ---: |"]
        for (y, w), records in weeks.items():
            if y != year:
                continue
            week = f"W{w:02d}"
            monday = date.fromisocalendar(y, w, 1)
            sunday = monday + timedelta(days=6)
            span = f"{monday:%m-%d} – {sunday:%m-%d}"
            annual.append(f"| [{week}]({week}/README.md) | {span} | {len(records)} | {duration(records)} |")
            rows = ["| 学习日期 | 有效时长 | 学习内容 |", "| --- | ---: | --- |"]
            for d in records:
                url = f"{d.day}/README.md"
                rows.append(f"| [{d.day}]({url}) | {duration([d])} | [主动回忆]({url}#recall) · {d.title} |")
            yield LEARNING / str(y) / week, f"{y} {week}｜{span}", rows
        yield LEARNING / str(year), f"{year}｜年度学习索引", annual
    yield LEARNING, "学习记录", recent


def planned_indexes(days):
    updates = []
    expected = set()
    for folder, title, rows in index_tables(days):
        path = folder / "README.md"
        expected.add(path)
        if path.resolve() != path or path.is_symlink():
            raise ValueError(f"拒绝写入 {path}")
        before = path.read_bytes() if path.exists() else None
        if before is None:
            back = "[返回上级索引](../README.md)" if folder != LEARNING else "[返回首页](../README.md)"
            text = f"# {title}\n\n{BEGIN}\n{END}\n\n{back}\n"
        else:
            text = before.decode("utf-8")
        if text.count(BEGIN) != 1 or text.count(END) != 1 or text.index(BEGIN) >= text.index(END):
            raise ValueError(f"{relative(path)} 缺少或损坏生成标记，请先核对手写内容")
        left, right = text.split(BEGIN)
        generated, tail = right.split(END)
        if not days and generated.strip() not in ("", EMPTY_INDEX):
            raise ValueError("未找到学习日，保留原索引，请先核对记录路径")
        newline = "\r\n" if "\r\n" in text else "\n"
        after = left + BEGIN + newline + newline.join(rows) + newline + END + tail
        if before != after.encode("utf-8"):
            updates.append((path, before, after))
    for path in LEARNING.rglob("README.md"):
        if path not in expected and len(path.relative_to(LEARNING).parts) < 4:
            raise ValueError(f"{relative(path)} 未匹配学习日，请核对空周、空年或归档路径")
    return updates


def indexes(updates, write):
    if not updates:
        print("周、年、总索引已是最新。")
        return
    if not write:
        for path, before, after in updates:
            print("\n".join(unified_diff((before or b"").decode().splitlines(),
                                        after.splitlines(), relative(path), "预期内容", lineterm="")))
        raise ValueError("索引待更新。整理笔记时使用 indexes --write")
    for path, before, after in updates:
        if (path.read_bytes() if path.exists() else None) != before:
            raise ValueError(f"{relative(path)} 已变化，停止写入，请重新核对")
        path.parent.mkdir(parents=True, exist_ok=True)
        if before is None:
            with path.open("xb") as f:
                f.write(after.encode("utf-8"))
        else:
            # Replace one complete index at a time, without truncating hand-written notes.
            temp = NamedTemporaryFile(dir=path.parent, delete=False)
            tmp = Path(temp.name)
            try:
                with temp:
                    temp.write(after.encode("utf-8"))
                tmp.chmod(path.stat().st_mode)
                tmp.replace(path)
            finally:
                tmp.unlink(missing_ok=True)
        print("已更新", relative(path))


def links(doc):
    """Inline destinations and ordinary [label][ref] links, excluding fenced code."""
    refs = {}
    for line in doc.visible:
        if m := re.match(r"^\[([^\]]+)\]:\s*(\S+)", line):
            refs[m[1].casefold()] = m[2].strip("<>")
    for i, line in enumerate(doc.visible, 1):
        for raw in re.findall(r"\[[^\]]*\]\((?:<([^>]+)>|([^\s)]+))", line):
            yield i, raw[0] or raw[1]
        for label, key in re.findall(r"\[([^\]]+)\]\[([^\]]*)\]", line):
            ref = (key or label).casefold()
            yield i, refs.get(ref, "")


def check_day(doc, targets, mapped):
    path = doc.path
    recall, points = doc.questions()
    if recall.name != "主动回忆":
        raise ValueError("#recall 应指向主动回忆")
    sections = [s for s in doc.sections if s.level == 2]
    evidence = [s for s in sections if s.name in EVIDENCE]
    if len(evidence) != 1:
        raise ValueError("需要一节学习证据")
    proof = evidence[0]
    if not any(re.sub(r"\[[^\]]*\]\([^)]*\)", "", line).strip(" ·*-|")
               for line in doc.visible[proof.start+1:proof.stop]):
        raise ValueError("学习证据为空，只有范围证据时写明依据")
    for n, start in points:
        stop = points[n][1] if n < len(points) else recall.stop
        if not any(dest.is_relative_to(LEARNING) and anchor and anchor != "recall"
                   for line, dest, anchor in targets if start < line <= stop):
            raise ValueError(f"第 {n} 题缺少核对章节链接")
    for s in sections:
        if s.name in EVIDENCE | {"主动回忆", "内容索引"}:
            continue
        if not any(line.strip() for line in doc.lines[s.start+1:s.stop]):
            raise ValueError(f"空章节 {s.name}")
        if not s.anchor:
            raise ValueError(f"{s.start+1} 正文缺少锚点 {s.name}")
        toc = doc.get("内容索引")
        if not any(dest == path and key == s.anchor and toc.start < line <= toc.stop
                   for line, dest, key in targets):
            raise ValueError(f"内容索引缺少 #{s.anchor}")
        if (path, s.anchor) not in mapped:
            raise ValueError(f"知识地图缺少 #{s.anchor}")


def lesson_paths():
    """Keep locally installed reader dependencies out of the classroom audit."""
    for directory, folders, files in os.walk(ROOT / "lessons"):
        if "node_modules" in folders:
            folders.remove("node_modules")
        for name in files:
            if name.endswith(".md"):
                yield Path(directory) / name


def check(docs, days, updates):
    errors = [f"{relative(path)} 索引与学习日不一致" for path, _, _ in updates]
    paths = [*ROOT.glob("*.md"), *MAP.rglob("*.md"), *LEARNING.rglob("*.md"),
             *lesson_paths(),
             *(ROOT / ".agents/skills").rglob("*.md")]
    for path in paths:
        if path not in docs:
            docs[path] = Document(path)
    targets = defaultdict(list)
    mapped = set()
    for path, doc in docs.items():
        seen = set()
        if sum(line == "$$" for line in doc.visible) % 2:
            errors.append(f"{relative(path)} 公式块未闭合")
        for i, raw in links(doc):
            url = urlsplit(raw)
            if url.scheme or url.netloc:
                continue
            dest = (path.parent / unquote(url.path)).resolve() if url.path else path
            key = unquote(url.fragment)
            where = f"{relative(path)}:{i}"
            if not raw or not dest.is_relative_to(ROOT) or not dest.is_file():
                errors.append(f"{where} 无效链接或未定义引用 {raw}")
            elif dest.is_relative_to(ROOT / "archive") and not (
                    path == ROOT / "README.md" and dest == ROOT / "archive/README.md" and not key):
                errors.append(f"{where} 现行课程不能引用停用的归档 {raw}")
            elif key and (dest not in docs or key not in docs[dest].anchors):
                errors.append(f"{where} 缺少显式锚点 {raw}")
            targets[path].append((i, dest, key))
            if path.is_relative_to(MAP) and dest.is_relative_to(LEARNING) and key:
                if (dest, key) in seen:
                    errors.append(f"{where} 重复知识索引 {raw}")
                seen.add((dest, key))
                mapped.add((dest, key))

    for d in days:
        path = day_file(d.day)
        try:
            check_day(docs[path], targets[path], mapped)
        except ValueError as e:
            errors.append(f"{relative(path)}: {e}")
    try:
        state = docs[STATE]
        course = Course(docs[PLAN])
        current_module(state, course)
        resume_step(state)
        docs[PLAN].get("overview")
        for item in reviews(state, course):
            try:
                docs[day_file(item.day)].recall(item.number)
            except (KeyError, ValueError):
                errors.append(f"题源不存在 {item.day} Q{item.number}")
    except (KeyError, ValueError) as e:
        errors.append(f"课程与接续: {e}")
    if errors:
        raise ValueError("\n".join(errors))
    count = sum(len(rows) for rows in targets.values())
    time = f"，{duration(days)}" if days else ""
    print(f"通过：{len(docs)} 份 Markdown，{count} 处本地链接，{len(days)} 个学习日{time}。")


def audit(cmd, write=False):
    docs = {}
    days = []
    for path in LEARNING.rglob("README.md"):
        depth = len(path.relative_to(LEARNING).parts)
        if depth < 4 and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", path.parent.name):
            continue
        docs[path] = Document(path)
        try:
            days.append(Day.parse(docs[path]))
        except ValueError as e:
            raise ValueError(f"{relative(path)}: {e}") from e
    updates = planned_indexes(days)
    if cmd == "indexes":
        indexes(updates, write)
    else:
        check(docs, days, updates)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="cmd", required=True)
    commands.add_parser("check", help="检查结构、链接、学习记录与索引")
    commands.add_parser("outline", help="按阶段浏览专题，标出当前接课位置")
    for cmd, hint in (("next", "接课位置、当前专题、下个专题与复习数量"), ("review", "按顺序查看到期题")):
        view = commands.add_parser(cmd, help=hint)
        view.add_argument("--on", type=date.fromisoformat, default=date.today(),
                          help="按指定本地日期预览，不推进复习")
        if cmd == "review":
            view.add_argument("--one", action="store_true", help="仅取第一道题及共用条件")
    commands.add_parser("module", help="按模块读取课程").add_argument("code")
    index = commands.add_parser("indexes", help="预览或更新周、年、总索引")
    mode = index.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="预览差异（默认）")
    mode.add_argument("--write", action="store_true", help="仅写入索引生成区")
    for cmd, help_text in (("find", "检索知识地图"), ("search", "检索各日正文和学习证据")):
        sub = commands.add_parser(cmd, help=help_text)
        sub.add_argument("term")
        sub.add_argument("--limit", type=int, default=10)
    for cmd, help_text in (("recall", "取回忆题或 --question 题号"), ("read", "按日期和锚点取原文")):
        sub = commands.add_parser(cmd, help=help_text)
        sub.add_argument("day", type=date.fromisoformat)
        if cmd == "read":
            sub.add_argument("anchor")
        else:
            sub.add_argument("--question", type=int)
    args = parser.parse_args()
    if args.cmd in ("check", "indexes"):
        audit(args.cmd, getattr(args, "write", False))
    elif args.cmd in ("next", "review", "outline"):
        classroom(args.cmd, getattr(args, "on", None), getattr(args, "one", False))
    elif args.cmd == "module":
        doc = Document(PLAN)
        print(doc.block(doc.get(args.code.lower())))
    elif args.cmd in ("find", "search"):
        if args.limit < 1:
            parser.error("--limit 至少为 1")
        found = False
        for i, line in enumerate(results(args.term, args.cmd == "search")):
            if i == args.limit:
                print("还有结果，可增大 --limit。")
                break
            print(line)
            found = True
        if not found:
            raise ValueError("地图未命中，可用 search 检索正文。" if args.cmd == "find" else "正文未命中。")
    else:
        path = day_file(args.day)
        if not path.is_file():
            raise ValueError(f"本期没有 {args.day} 的学习记录。")
        doc = Document(path)
        print(relative(doc.path))
        print(doc.recall(args.question) if args.cmd == "recall" else doc.block(doc.get(args.anchor)))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(str(error))
