#!/usr/bin/env python3
"""Full-catalog Chromium audit: phone layout, printable A4 bounds and table continuations.

No customer data: use only synthetic locally entered rows. Screenshots and JSON
reports contain no employee or project information.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import sys
import time
import urllib.error
import urllib.request

from playwright.sync_api import sync_playwright

BASE = os.environ.get("FORM_HUB_BASE_URL", "http://127.0.0.1:4173").rstrip("/")
ARTIFACTS = Path("browser-smoke-artifacts")
ARTIFACTS.mkdir(parents=True, exist_ok=True)


def wait_for_server() -> None:
    for _ in range(90):
        try:
            with urllib.request.urlopen(BASE, timeout=2) as response:
                if response.status < 500:
                    return
        except (urllib.error.URLError, OSError, TimeoutError):
            pass
        time.sleep(1)
    raise RuntimeError("Form Hub test server did not start: " + BASE)


# Document blocks may never spill past the printable body, even if they
# logically move to a later A4 page. Border rounding tolerance is 2px.
MEASURE_PAGES = """() => Array.from(document.querySelectorAll('.form-pages [data-pdf-page]')).map((page, i) => {
    const body = page.querySelector('.document-body');
    const meta = body?.querySelector('.form-meta');
    const blocks = Array.from(body?.querySelectorAll(':scope > [data-document-block]') ?? []);
    const bodyRect = body.getBoundingClientRect();
    const cssTransform = getComputedStyle(page.closest('.form-pages')).transform;
    const isScaled = cssTransform !== 'none';
    const scale = isScaled ? new DOMMatrixReadOnly(cssTransform).a : 1;
    const normalize = (rect) => ({
        top: (rect.top - bodyRect.top) / scale,
        bottom: (rect.bottom - bodyRect.top) / scale,
        height: rect.height / scale
    });
    const max = bodyRect.height / scale;
    const overflow = blocks.filter((block) => normalize(block.getBoundingClientRect()).bottom > max + 2);
    const wide = Array.from(page.querySelectorAll('table')).filter((table) => {
        const r = table.getBoundingClientRect();
        const parent = table.closest('.form-grid')?.getBoundingClientRect();
        return parent && (r.left < parent.left - 2 || r.right > parent.right + 2);
    });
    const veryTall = blocks.filter((block) => normalize(block.getBoundingClientRect()).height > max + 2);
    return {
        page: i + 1,
        printableBodyHeight: Math.round(max),
        blocks: blocks.length,
        blockOverflow: overflow.length,
        oversizedBlocks: veryTall.length,
        horizontalOverflowTables: wide.length,
        firstOverflowBottom: overflow[0] ? Math.round(normalize(overflow[0].getBoundingClientRect()).bottom) : null,
        firstOversizeHeight: veryTall[0] ? Math.round(normalize(veryTall[0].getBoundingClientRect()).height) : null
    };
})"""


def main() -> None:
    wait_for_server()
    report: dict[str, object] = {"forms": [], "stress": [], "errors": []}
    with sync_playwright() as play:
        browser = play.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        page = browser.new_page(
            viewport={"width": 390, "height": 844},
            device_scale_factor=1, is_mobile=True, has_touch=True,
        )
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))

        page.goto(BASE, wait_until="domcontentloaded", timeout=45000)
        ids = page.evaluate("""async () => {
            const mod = await import('/src/lib/forms.ts');
            return mod.forms.map(form => form.id);
        }""")
        assert len(ids) == 79 and len(set(ids)) == 79, f"Expected 79 unique forms, got {len(ids)}"
        print("AUDIT starting", len(ids), "forms", flush=True)
        for index, form_id in enumerate(ids):
            response = page.goto(BASE + "/forms/" + form_id, wait_until="domcontentloaded", timeout=45000)
            assert response and response.status < 400, (form_id, response.status if response else None)
            page.locator(".smart-editor").wait_for(timeout=25000)
            page.locator(".form-preview-controls").wait_for(timeout=25000)
            page.locator("[data-pdf-page]").first.wait_for(timeout=25000)
            page.wait_for_function("""() => {
                const input = document.querySelector('.smart-editor input');
                return !!input && Object.keys(input).some(key => key.startsWith('__reactFiber'));
            }""", timeout=25000)
            page.wait_for_function("""() => {
                const controls = Array.from(document.querySelectorAll('button'));
                return controls.some(button => button.textContent.includes('تنزيل PDF') && !button.disabled);
            }""", timeout=30000)
            dims = page.evaluate("""() => ({
                viewport: innerWidth,
                scrollWidth: document.documentElement.scrollWidth,
                pages: document.querySelectorAll('.form-pages [data-pdf-page]').length,
                editorFields: document.querySelectorAll('.smart-editor input, .smart-editor select, .smart-editor textarea').length
            })""")
            assert dims["pages"] >= 1, (form_id, dims)
            assert dims["editorFields"] >= 1, (form_id, dims)
            assert dims["scrollWidth"] <= dims["viewport"] + 8, (form_id, "horizontal document overflow", dims)
            measurements = page.evaluate(MEASURE_PAGES)
            item = {"id": form_id, **dims, "measurements": measurements}
            report["forms"].append(item)
            if index % 15 == 0:
                print("AUDIT", index + 1, "/", len(ids), form_id, "pages", dims["pages"], flush=True)

        # Preserve the full-catalog results before the more expensive stress tests.
        (ARTIFACTS / "all_79_a4_audit.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        initial_issues = [(form["id"], item) for form in report["forms"]
            for item in form["measurements"]
            if item["blockOverflow"] or item["oversizedBlocks"] or item["horizontalOverflowTables"]]
        print("AUDIT all 79 baseline complete; layout problems:", len(initial_issues),
              "examples:", repr(initial_issues[:8]), flush=True)

        # Stress test reusing real editor controls, not injecting React state.
        # 30 table rows is the documented editor limit; pagination must retain
        # every row on paper without clipping the A4 body or table columns.
        for form_id in ["subcontractor-certificate", "project-cost-variance", "boq-quantity-survey", "purchase-order", "client-interim-certificate", "supplier-three-way-match", "stock-count-adjustment"]:
            page.goto(BASE + "/forms/" + form_id, wait_until="domcontentloaded", timeout=45000)
            page.locator(".smart-editor").wait_for(timeout=30000)
            page.locator(".smart-editor details").evaluate_all("(nodes) => nodes.forEach(n => n.open = true)")
            page.locator(".smart-editor .form-table").first.wait_for(state="visible", timeout=30000)
            page.wait_for_function("""() => {
                const input = document.querySelector('.smart-editor .form-table input');
                return !!input && Object.keys(input).some(key => key.startsWith('__reactFiber'));
            }""", timeout=30000)
            print("STRESS starting", form_id, flush=True)
            # A fresh form starts in Arabic. Click the actual localized control
            # in the same editor table whose rows are checked below.
            editor_table = page.locator(".smart-editor .smart-table").first
            add = editor_table.get_by_role("button", name="إضافة سطر", exact=True)
            for _ in range(28):
                add.click()
            rows = editor_table.locator(".form-table tbody tr")
            assert rows.count() == 30, (form_id, rows.count())
            assert add.is_disabled(), (form_id, "add row must be disabled at 30 rows")
            # Fill the label only; blank quantitative fields can remain blank in a draft.
            # This ensures every row prints, without suggesting financial validation.
            for row in range(30):
                rows.nth(row).locator("input").first.fill("بند اختبار " + str(row + 1))
            page.wait_for_function("""() => {
                const count = document.querySelectorAll('.document-measure [data-document-block] .form-table tbody tr').length;
                return count >= 30;
            }""", timeout=30000)
            page.wait_for_function("""() => Array.from(document.querySelectorAll('button')).some(
                button => button.textContent.includes('تنزيل PDF') && !button.disabled
            )""", timeout=30000)
            measurements = page.evaluate(MEASURE_PAGES)
            primary_column = {
                "subcontractor-certificate": "البند / وصف العمل",
                "project-cost-variance": "بند التكلفة",
                "client-interim-certificate": "رقم بند BOQ",
                "supplier-three-way-match": "كود الصنف",
                "stock-count-adjustment": "رمز الصنف",
            }.get(form_id)
            if primary_column:
                paper_rows = page.locator(
                    '.form-pages [data-pdf-page] .form-table:has(td[data-column="' +
                    primary_column + '"]) tbody tr'
                ).count()
            else:
                paper_rows = page.locator(".form-pages [data-pdf-page] .form-table tbody tr").count()
            stress = {
                "id": form_id,
                "editorRows": rows.count(),
                "paperRows": paper_rows,
                "pages": len(measurements),
                "measurements": measurements,
            }
            report["stress"].append(stress)
            if any(m["blockOverflow"] or m["oversizedBlocks"] or m["horizontalOverflowTables"] for m in measurements) or paper_rows != 30:
                page.screenshot(path=str(ARTIFACTS / ("overflow_" + form_id + ".png")), full_page=True)
            print("STRESS", form_id, "pages", len(measurements), "rows", paper_rows, flush=True)

        report["errors"] = errors
        browser.close()

    (ARTIFACTS / "all_79_a4_audit.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    problems = []
    for form in report["forms"]:
        for m in form["measurements"]:
            if m["blockOverflow"] or m["oversizedBlocks"] or m["horizontalOverflowTables"]:
                problems.append((form["id"], m))
    for stress in report["stress"]:
        if stress["paperRows"] != 30:
            problems.append((stress["id"], "Missing paper rows", stress["paperRows"]))
        for m in stress["measurements"]:
            if m["blockOverflow"] or m["oversizedBlocks"] or m["horizontalOverflowTables"]:
                problems.append((stress["id"], m))
    assert not errors, "Browser runtime errors: " + str(errors[:10])
    assert not problems, "A4 page overflow/row-loss: " + repr(problems[:35])
    print("PASS all 79 forms and 7 long-table stresses", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("FULL-CATALOG AUDIT FAILURE:", repr(exc), file=sys.stderr)
        raise
