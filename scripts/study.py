"""Read selected sections or check the repository. Python 3.10+, standard library only."""
import argparse
import re
import sys
from datetime import date
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
LEARNING = ROOT / "learning"
MAP = ROOT / "knowledge-map"
ANCHOR = re.compile(r'<a\s+(?:name|id)="([^"]+)"></a>')
LINK = re.compile(r'\[[^\]\n]*\]\(([^)\s]+)\)')
FENCE = re.compile(r"^~~~.*?^~~~\s*$|^```.*?^```\s*$", re.M | re.S)


def day_file(day):
    year, week, _ = day.isocalendar()
    return LEARNING / str(year) / f"W{week:02d}" / day.isoformat() / "README.md"


def content(path):
    return path.read_text(encoding="utf-8")


def section(text, name):
    """Stop at the next explicit anchor or second-level heading."""
    matches = list(ANCHOR.finditer(text))
    for i, marker in enumerate(matches):
        if marker[1] == name:
            end = matches[i+1].start() if i+1 < len(matches) else len(text)
            block = text[marker.end():end].strip()
            if block.startswith("### "):
                block = re.split(r"\n### ", block, maxsplit=1)[0]
            return re.split(r"\n## ", block, maxsplit=1)[0].removesuffix("---").strip()
    raise ValueError(f"找不到章节 #{name}")


def find(term):
    hits = 0
    for path in sorted(MAP.glob("*.md")):
        for line in content(path).splitlines():
            if term.casefold() in line.casefold() and "../learning/" in line:
                print(f"{path.relative_to(ROOT).as_posix()}  {line}")
                hits += 1
    if not hits:
        raise ValueError("地图未命中。可换用中英文同义词或检索 learning/ 正文。")


def check():
    errors = []
    docs = {}
    links = {}
    anchors = {}
    paths = [*ROOT.glob("*.md"), *MAP.rglob("*.md"), *LEARNING.rglob("*.md"),
             *(ROOT / ".agents/skills").rglob("*.md")]
    for path in paths:
        text = docs[path] = re.sub(r"`[^`\n]*`", "", FENCE.sub("", content(path)))
        names = ANCHOR.findall(text)
        anchors[path] = set(names)
        if len(names) != len(set(names)):
            errors.append(f"{path}: 锚点重复")
        if len(re.findall(r"^\$\$\s*$", text, re.M)) % 2:
            errors.append(f"{path}: 公式块未闭合")

    for path, text in docs.items():
        links[path] = set()
        for raw in LINK.findall(text):
            url = urlsplit(raw)
            if url.scheme or url.netloc:
                continue
            dest = (path.parent / unquote(url.path)).resolve() if url.path else path
            fragment = unquote(url.fragment)
            links[path].add((dest, fragment))
            if not dest.is_relative_to(ROOT) or not dest.is_file():
                errors.append(f"{path}: 无效路径 {raw}")
            elif fragment and fragment not in anchors.get(dest, set()):
                errors.append(f"{path}: 缺少显式锚点 {raw}")

    def rows(index, dest):
        for line in docs.get(index, "").splitlines():
            if line.startswith("|") and f"]({dest.relative_to(index.parent).as_posix()})" in line:
                yield [cell.strip() for cell in line.strip("|").split("|")]

    def check_row(index, dest, expected):
        matches = list(rows(index, dest))
        if len(matches) != 1 or matches[0][1:1+len(expected)] != expected:
            errors.append(f"{index}: 核对 {dest.parent.name} 的链接、数量或时长 {expected}")

    days = {}
    for path in sorted(LEARNING.rglob("README.md")):
        depth = len(path.relative_to(LEARNING).parts)
        if depth < 4 and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", path.parent.name):
            continue
        text = docs[path]
        try:
            day = date.fromisoformat(path.parent.name)
        except ValueError:
            errors.append(f"{path}: 日期无效")
            continue
        if day_file(day) != path or not text.startswith(f"# {day.isoformat()}"):
            errors.append(f"{path}: 标题日期或 ISO 年周不一致")
            continue
        if "recall" not in anchors[path] or "## 主动回忆" not in text:
            errors.append(f"{path}: 缺少主动回忆入口")
        if not re.search(r"^## 学习(?:证据|记录)", text, re.M):
            errors.append(f"{path}: 缺少学习证据")
        for name in anchors[path] - {"recall"}:
            if (path, name) not in links[path]:
                errors.append(f"{path}: 缺少页内导航 #{name}")
        time = re.search(r"有效学习(?:时长)?\s*(未知|(?:约 )?\d+ 分钟)", text.split("##", 1)[0])
        if not time:
            errors.append(f"{path}: 缺少有效学习分钟数或未知标记")
            continue
        days[path] = time[1]
        check_row(path.parents[1] / "README.md", path, [time[1]])

    total = LEARNING / "README.md"
    if not days:
        errors.append("未找到有效学习日")
    elif (max(days), "") not in links.get(total, set()):
        errors.append("学习总索引缺少最近学习日")
    for group in sorted({p.parents[i] for p in days for i in (1, 2)}):
        times = [t for p, t in days.items() if group in p.parents]
        known = [t for t in times if t != "未知"]
        minutes = sum(int(t.split()[-2]) for t in known)
        duration = ("约 " if any("约" in t for t in known) else "") + f"{minutes} 分钟"
        if not known:
            duration = "未知"
        if known and len(known) < len(times):
            duration += f"（另 {len(times)-len(known)} 天未知）"
        index = group.parent / "README.md"
        dest = group / "README.md"
        if group.parent == LEARNING:
            check_row(index, dest, [str(len(times)), duration])
        else:
            matches = list(rows(index, dest))
            if len(matches) != 1 or matches[0][-2:] != [str(len(times)), duration]:
                errors.append(f"{index}: 核对 {group.name}，应为 {len(times)} 天，{duration}")

    if errors:
        raise ValueError("\n".join(errors))
    print(f"通过：{len(docs)} 份 Markdown，{sum(map(len, links.values()))} 个本地链接目标"
          f"（按文件去重），{len(days)} 个学习日。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="cmd", required=True)
    commands.add_parser("check", help="检查显式锚点、行内链接、ISO 周和时长汇总")
    commands.add_parser("module", help="按模块读取课程依赖").add_argument("code")
    commands.add_parser("find", help="按知识地图检索").add_argument("term")
    for cmd in ("recall", "read"):
        sub = commands.add_parser(cmd)
        sub.add_argument("day", type=date.fromisoformat)
        if cmd == "read":
            sub.add_argument("anchor")
    args = parser.parse_args()
    if args.cmd == "check":
        check()
    elif args.cmd == "module":
        print(section(content(ROOT / "LEARNING-PLAN.md"), args.code.lower()))
    elif args.cmd == "find":
        find(args.term)
    else:
        path = day_file(args.day)
        print(path.relative_to(ROOT).as_posix())
        print(section(content(path), getattr(args, "anchor", "recall")))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(str(error))
