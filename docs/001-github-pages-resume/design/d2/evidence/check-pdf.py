"""Verify the design mockup PDFs and rasterize their pages for review."""
from pathlib import Path
import hashlib
import json
import re

import pymupdf

ROOT = Path(__file__).resolve().parent
REPORT = ROOT / "pdf-measurements.json"
LINKS = {
    "https://seoyoung-like.github.io/blueseo-resume/projects/sample-policy-rag/",
    "https://seoyoung-like.github.io/blueseo-resume/projects/sample-support-triage/",
}
CAREER = "삼성 공식 온라인 파트너스 쇼핑몰"
FIRST_BULLET = "쇼핑몰 실시간 라이브 방송 자동화 프로그램 개발"
PROJECTS = [
    "(더미) 권한 기반 사내 문서 검색·질의 서비스",
    "(더미) B2B SaaS 고객 문의 분류·배정 에이전트",
]
SCREEN_TEXT = ["홈(이력서)", "기본 PDF 다운로드", "PDF로 저장", "인쇄 편집", "임시저장", "수동 페이지 시작"]


def normalize(text):
    return re.sub(r"\s+", "", text.replace("•", ""))


def positions(page):
    lines = []
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            lines.append(("".join(span["text"] for span in line["spans"]), line["bbox"]))
    return lines


def inspect(filename, expected_text, page_count, long=False, raster=False):
    pdf = ROOT / filename
    output = {"sha256": hashlib.sha256(pdf.read_bytes()).hexdigest(), "pages": []}
    with pymupdf.open(pdf) as document:
        assert len(document) == page_count, (filename, len(document), page_count)
        texts = [page.get_text() for page in document]
        combined = "\n".join(texts)
        assert all(text.strip() for text in texts), filename + " blank page"
        assert not any(x in combined for x in SCREEN_TEXT), filename + " screen elements"
        assert not "\ufffd" in combined, filename + " replacement characters"
        assert all(combined.count(title) == 1 for title in PROJECTS), filename + " project title prefix/count"
        assert "(더미) (더미)" not in combined, filename + " duplicate prefix"
        assert combined.count("(더미) 홍길동") == 1, filename + " resume multiplicity"
        assert combined.startswith("(더미) 홍길동"), filename + " profile reading order"
        if not long:
            assert normalize(combined) == normalize(expected_text), filename + " normalized web/PDF text and reading order"
        link_targets = set()
        for page in document:
            index = page.number
            width, height = page.rect.width, page.rect.height
            assert abs(width - 595.28) < 2 and abs(height - 841.89) < 2, filename + " paper size"
            lines = positions(page)
            drawn_left = min(box[0] for _, box in lines)
            assert abs(drawn_left - 14 * 72 / 25.4) < .15, filename + " left margin"
            assert max(box[2] for _, box in lines) < width - 14 * 72 / 25.4 + .5
            assert max(box[3] for _, box in lines) < height - 14 * 72 / 25.4 + .5
            assert min(box[1] for _, box in lines) >= 14 * 72 / 25.4 - .5
            urls = sorted({link.get("uri") for link in page.get_links()})
            link_targets.update(urls)
            output["pages"].append({
                "width_pt": round(width, 3), "height_pt": round(height, 3),
                "leftmost_text_pt": round(drawn_left, 3),
                "first_text": texts[index].splitlines()[0], "links": urls,
            })
            for label, value in (("career", CAREER), ("first_bullet", FIRST_BULLET),
                                 ("forced_project", PROJECTS[1]), ("long_first", "긴 경력 검수 01"),
                                 ("long_last", "긴 경력 검수 36")):
                match = next((box for text, box in lines if value in text), None)
                if match:
                    output[label] = {"page": index + 1, "y_pt": round(match[1], 3)}
            if raster:
                page.get_pixmap(matrix=pymupdf.Matrix(1.35, 1.35), alpha=False).save(
                    ROOT / "screens" / (pdf.stem + "-p" + str(index + 1) + ".png")
                )
        assert link_targets == LINKS, (filename, link_targets)
        assert output["career"]["page"] == output["first_bullet"]["page"]
        if long:
            assert output["career"]["page"] == 2
            assert output["long_first"]["page"] == 2 and output["long_last"]["page"] == 3
        elif page_count == 2:
            assert output["forced_project"]["page"] == 2
            assert output["pages"][1]["first_text"] == PROJECTS[1]
    return output


def contrast(first, second):
    def luminance(color):
        values = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        linear = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in values]
        return sum(c * weight for c, weight in zip(linear, (.2126, .7152, .0722)))

    low, high = sorted([luminance(first), luminance(second)])
    return round((high + .05) / (low + .05), 2)


def main():
    text = (ROOT / "resume-web-text.txt").read_text(encoding="utf-8")
    baseline = inspect("resume-default.pdf", text, 1, raster=True)
    report = {"pymupdf": pymupdf.__version__, "default": baseline, "edited": {}}
    editor_browser_print = inspect("resume-editor-browser-print.pdf", text, 1)
    assert editor_browser_print["career"] == baseline["career"]
    assert editor_browser_print["forced_project"] == baseline["forced_project"]
    report["editor_browser_print"] = editor_browser_print
    for suffix in ("", "-chrome", "-msedge"):
        filename = f"resume-edited{suffix}.pdf"
        edited = inspect(filename, text, 2, raster=not suffix)
        delta_pt = edited["career"]["y_pt"] - baseline["career"]["y_pt"]
        delta_mm = delta_pt * 25.4 / 72
        assert abs(delta_mm - 8) <= .12, (filename, delta_mm)
        edited["career_delta_mm"] = round(delta_mm, 3)
        report["edited"][suffix.lstrip("-") or "chromium"] = edited
    report["long"] = inspect("resume-long.pdf", text, 3, long=True, raster=True)
    pairs = {
        "body_on_white": ("#0f172a", "#ffffff", 4.5),
        "secondary_on_white": ("#475569", "#ffffff", 4.5),
        "link_focus_and_button_on_white": ("#1d4ed8", "#ffffff", 4.5),
        "focus_on_workspace": ("#1d4ed8", "#e9eff7", 3),
        "control_outline_on_white": ("#64748b", "#ffffff", 3),
        "disabled_text_on_canvas": ("#475569", "#f8fafc", 4.5),
        "failure_text_on_light_red": ("#991b1b", "#fef2f2", 4.5),
    }
    report["contrast"] = {}
    for name, (foreground, background, threshold) in pairs.items():
        ratio = contrast(foreground, background)
        assert ratio >= threshold, name
        report["contrast"][name] = ratio
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Verified six PDFs and seven contrast combinations.")


if __name__ == "__main__":
    main()
