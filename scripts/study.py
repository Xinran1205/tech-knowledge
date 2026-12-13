"""Read learning notes and maintain their indexes (Python 3.10+, standard library)."""
import argparse
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from difflib import unified_diff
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
        for item in self.sections:
            if item.anchor == key or item.name == key:
                return item
        raise ValueError(f"{relative(self.path)} 缺少章节 {key}")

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
    if not days:
        raise ValueError("没有有效学习日，停止生成索引")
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
        _, tail = right.split(END)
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
        raise ValueError("索引待更新。确认后使用 indexes --write")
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


def check(docs, days, updates):
    errors = [f"{relative(path)} 索引与学习日不一致" for path, _, _ in updates]
    paths = [*ROOT.glob("*.md"), *MAP.rglob("*.md"), *LEARNING.rglob("*.md"),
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
        item = state.get("下一步")
        if not any(re.sub(r"\[[^\]]*\]\([^)]*\)", "", line).strip(" ·*-|｜")
                   for line in state.visible[item.start+1:item.stop]):
            errors.append("下一步为空")
        if not any(item.start < i <= item.stop and p == day_file(max(d.day for d in days))
                   for i, p, _ in targets[STATE]):
            errors.append("下一步缺少最近正式记录")
        state.get("复习队列")
    except (KeyError, ValueError) as e:
        errors.append(f"LEARNING-STATE.md: {e}")
    if errors:
        raise ValueError("\n".join(errors))
    count = sum(len(rows) for rows in targets.values())
    print(f"通过：{len(docs)} 份 Markdown，{count} 处本地链接，{len(days)} 个学习日，{duration(days)}。")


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
    commands.add_parser("next", help="只读接课位置")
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
    elif args.cmd in ("next", "module"):
        doc = Document(STATE if args.cmd == "next" else PLAN)
        print(doc.block(doc.get("下一步" if args.cmd == "next" else args.code.lower())))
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
        doc = Document(day_file(args.day))
        print(relative(doc.path))
        print(doc.recall(args.question) if args.cmd == "recall" else doc.block(doc.get(args.anchor)))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(str(error))
