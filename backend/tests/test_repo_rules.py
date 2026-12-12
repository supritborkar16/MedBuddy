"""Project rules that used to live as prose in CLAUDE.md, checked mechanically instead."""
import re
from pathlib import Path

from app import batches

ROOT = Path(__file__).resolve().parents[2]
MOBILE = ROOT / "mobile" / "src"
BACKEND = ROOT / "backend" / "app"
TS_COMMENT = re.compile(r"/\*.*?\*/|//[^\n]*", re.S)
PY_COMMENT = re.compile(r'""".*?"""|#[^\n]*', re.S)


def code_lines(folder: Path, *globs: str):
    """Source lines with comments and docstrings blanked out (newlines kept, so line numbers stay right)."""
    for g in globs:
        for f in folder.rglob(g):
            pattern = PY_COMMENT if f.suffix == ".py" else TS_COMMENT
            # shortcut: a '//' inside a string (a URL) also blanks the rest of that line; fine for these checks.
            code = pattern.sub(lambda m: "\n" * m.group().count("\n"), f.read_text(encoding="utf-8"))
            for n, line in enumerate(code.splitlines(), 1):
                yield f"{f.relative_to(ROOT)}:{n}", line


def test_app_never_calls_anything_safe():
    hits = [where for where, line in code_lines(MOBILE, "*.ts", "*.tsx")
            if re.search(r"\bsafe\b|\bsafety\b", line, re.I) and "SafeArea" not in line]
    hits += [where for where, line in code_lines(BACKEND, "*.py") if re.search(r"\bsafe\b", line, re.I)]
    assert not hits, f"user-facing 'safe'/'safety' wording (batch checks say NO_ALERT_FOUND_IN_CHECKED_SOURCES): {hits}"


def test_no_interaction_checker_in_the_app():
    # Moved to the medbuddy-interactions project on 4 Dec 2026; MedBuddy is a tracker only.
    hits = [where for where, line in [*code_lines(MOBILE, "*.ts", "*.tsx"), *code_lines(BACKEND, "*.py")]
            if re.search(r"interaction|check_outcome|duplicate.ingredient", line, re.I)]
    assert not hits, hits



def test_no_streaks():
    # 10 Dec 2026: a dose "streak" turns medicine into a game to keep winning; the timeline shows taken / missed only.
    hits = [where for where, line in [*code_lines(MOBILE, "*.ts", "*.tsx"), *code_lines(BACKEND, "*.py")] if re.search(r"streak", line, re.I)]
    assert not hits, hits

def test_batch_outcomes_match_between_api_and_app():
    ts = (MOBILE / "lib" / "api.ts").read_text(encoding="utf-8")
    union = re.search(r"type BatchStatus = ([^;]+);", ts).group(1)
    assert set(re.findall(r"'(\w+)'", union)) == {batches.ALERT_FOUND, batches.NO_ALERT, batches.NOT_CHECKED} \
        == {"ALERT_FOUND", "NO_ALERT_FOUND_IN_CHECKED_SOURCES", "NOT_CHECKED"}
    on_phone = (MOBILE / "lib" / "core" / "batches.ts").read_text(encoding="utf-8")
    assert set(re.findall(r"export const \w+ = '(\w+)'", on_phone)) == set(re.findall(r"'(\w+)'", union))


def test_only_the_network_files_go_online():
    # Offline plan: health data never leaves the phone. api.ts goes in Phase 6; updates.ts (Phase 7) checks GitHub.
    allowed = {MOBILE / "lib" / "api.ts", MOBILE / "lib" / "updates.ts"}
    hits = [where for where, line in code_lines(MOBILE, "*.ts", "*.tsx")
            if re.search(r"\bfetch\(|XMLHttpRequest|WebSocket\(", line)
            and ROOT / where.rsplit(":", 1)[0] not in allowed]
    assert not hits, f"only api.ts / updates.ts may use the network: {hits}"


def opening_tags(src: str, names: str):
    """Yield (line number, text) of each <Pressable ...> style opening tag, braces balanced so `=>` doesn't end it."""
    for m in re.finditer(rf"<({names})\b", src):
        depth, i = 0, m.end()
        while i < len(src) and not (src[i] == ">" and depth == 0 and src[i - 1] != "="):
            depth += {"{": 1, "}": -1}.get(src[i], 0)
            i += 1
        yield src.count("\n", 0, m.start()) + 1, src[m.start():i]


def test_every_interactive_element_has_a_test_id():
    missing = []
    for f in MOBILE.rglob("*.tsx"):
        for n, tag in opening_tags(f.read_text(encoding="utf-8"), "Pressable|TouchableOpacity|TextInput|Switch"):
            # {...props} forwards the caller's testID; a scrim is the tap-outside-to-close backdrop.
            if "testID" not in tag and "{...props}" not in tag and "st.scrim" not in tag:
                missing.append(f"{f.relative_to(ROOT)}:{n}")
    assert not missing, f"add a testID (agent-device targets elements by id): {missing}"


def test_e2e_flows_follow_the_replay_rules():
    problems = []
    for f in sorted((ROOT / "mobile" / "e2e" / "flows").glob("*.ad")):
        lines = [ln for ln in f.read_text(encoding="utf-8").splitlines() if ln.strip() and not ln.startswith("#")]
        if lines[0] != "context platform=android":
            problems.append(f"{f.name}: first line must be 'context platform=android'")
        for prev, line in zip(lines, lines[1:]):
            # Replays resolve a target once, so each press/fill needs a wait just before it.
            if re.match(r"(press|fill) ", line) and not re.match(r"wait |scroll .*--until", prev):
                problems.append(f"{f.name}: no wait before `{line}`")
    assert not problems, problems
