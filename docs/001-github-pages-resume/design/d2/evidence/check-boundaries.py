"""Compare D1 and D2 against the reviewer’s pagination completion conditions."""
import hashlib
import json
from pathlib import Path
import shutil
import sys

import pymupdf

CAREER = ("경력", "(더미) 2024.03–2024.12", "삼성 공식 온라인 파트너스 쇼핑몰",
          "쇼핑몰 실시간 라이브 방송 자동화 프로그램 개발")
PROJECTS = ("대표 프로젝트", "(더미) 권한 기반 사내 문서 검색·질의 서비스",
            "(더미) 사내 규정과 업무 매뉴얼에서 열람 가능한 최신 문서를 찾아")
SECOND = ("(더미) B2B SaaS 고객 문의 분류·배정 에이전트", "(더미) SaaS 문의를 분류하고")
TARGETS = {"career": CAREER, "projects": PROJECTS, "second": SECOND}
HEIGHTS = range(150, 241, 2)
MODES = ("base", "0", "8", "24")
PUBLIC_LINKS = {
    "https://seoyoung-like.github.io/blueseo-resume/projects/sample-policy-rag/",
    "https://seoyoung-like.github.io/blueseo-resume/projects/sample-support-triage/",
}


def inspect(file, labels):
    with pymupdf.open(file) as pdf:
        positions = {}
        page_fingerprints = []
        starts = []
        links = set()
        for page in pdf:
            assert abs(page.rect.width - 595.28) < 2 and abs(page.rect.height - 841.89) < 2, file
            text = page.get_text()
            assert text.strip() and "\ufffd" not in text, file
            assert all(term not in text for term in ("수동 페이지 시작", "인쇄 / PDF 저장")), file
            starts.append(text.splitlines()[0])
            page_fingerprints.append(hashlib.sha256("".join(text.split()).encode()).hexdigest())
            links.update(link.get("uri") for link in page.get_links())
            for block in page.get_text("dict")["blocks"]:
                for line in block.get("lines", []):
                    value = "".join(span["text"] for span in line["spans"])
                    for key, label in enumerate(labels):
                        if value.startswith(label) and key not in positions:
                            positions[key] = (page.number + 1, round(line["bbox"][1], 3))
        assert set(positions) == set(range(len(labels))), (file, positions, labels)
        assert starts[0] == "(더미) 홍길동" and links == PUBLIC_LINKS, file
        return {
            "pages": [positions[i][0] for i in range(len(labels))],
            "top_pt": [positions[i][1] for i in range(len(labels))],
            "page_text_sha256": page_fingerprints,
            "page_starts": starts,
        }


def sweep(root, section):
    labels = TARGETS[section]
    modes = {}
    for gap in MODES:
        rows = []
        for height in HEIGHTS:
            row = inspect(root / f"{section}-{gap}-sweep-{height}.pdf", labels)
            rows.append({"fixture_height_mm": height, **row})
        modes[gap] = {
            "splits": [r["fixture_height_mm"] for r in rows if len(set(r["pages"])) > 1],
            "rows": rows,
        }
    differences = [
        h for h, base, edited in zip(HEIGHTS, modes["base"]["rows"], modes["0"]["rows"])
        if base["page_text_sha256"] != edited["page_text_sha256"]
    ]
    return {"modes": modes, "base_to_0_differences_mm": differences}


def manual(root, section):
    cases = {}
    for gap in ("0", "8", "24"):
        steady = inspect(root / f"{section}-{gap}-steady-0.pdf", TARGETS[section])
        forced = inspect(root / f"{section}-{gap}-break-0.pdf", TARGETS[section])
        cases[gap] = {"steady": steady, "forced": forced}
    return cases


def distance(left, right):
    return round((right - left) * 25.4 / 72, 3)


def verify(revised):
    for section, sweep_stats in revised["sweeps"].items():
        assert not sweep_stats["base_to_0_differences_mm"], (section, "base and 0mm page text")
        for gap in MODES:
            assert not sweep_stats["modes"][gap]["splits"], (section, gap, sweep_stats["modes"][gap]["splits"])
    for section, cases in revised["manual"].items():
        label = TARGETS[section][0]
        origin = cases["0"]
        for gap, values in cases.items():
            forced = values["forced"]
            assert forced["page_starts"] == ["(더미) 홍길동", label], (section, gap, forced)
            assert set(forced["pages"]) == {2}, (section, gap, forced)
            for mode, scenario in values.items():
                deltas = [distance(old, new) for old, new in zip(origin[mode]["top_pt"], scenario["top_pt"])]
                assert all(abs(delta - int(gap)) <= .25 for delta in deltas), (section, gap, mode, deltas)
                scenario["deltas_mm"] = deltas


def edition(root):
    return {
        "sweeps": {section: sweep(root, section) for section in ("career", "projects")},
        "manual": {section: manual(root, section) for section in TARGETS},
    }


def main():
    baseline_root, revised_root = map(Path, sys.argv[1:3])
    destination = Path(__file__).resolve().parent
    results = {"pymupdf": pymupdf.__version__, "baseline": edition(baseline_root), "revised": edition(revised_root)}
    (destination / "pagination.json").write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    verify(results["revised"])
    (destination / "pagination.json").write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    samples = destination / "pdf-cases"
    samples.mkdir(exist_ok=True)
    for name in [
        "profile-base-steady-0", "career-0-steady-0", "career-8-steady-0", "career-24-steady-0",
        "career-0-break-0", "career-24-break-0", "projects-0-break-0", "projects-24-break-0",
        "second-0-break-0", "career-base-sweep-194", "career-0-sweep-194", "career-24-sweep-194",
    ]:
        shutil.copyfile(revised_root / (name + ".pdf"), samples / (name + ".pdf"))
    for revision, state in results.items():
        if isinstance(state, dict):
            for section, stats in state["sweeps"].items():
                print(revision, section, {gap: len(row["splits"]) for gap, row in stats["modes"].items()},
                      "base/0 different:", len(stats["base_to_0_differences_mm"]))
    print("Verified positional differences, no empty pages, public links, and nine forced-break scenarios.")


if __name__ == "__main__":
    main()

