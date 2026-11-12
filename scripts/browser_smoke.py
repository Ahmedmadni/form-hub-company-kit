#!/usr/bin/env python3
"""Real Chromium smoke checks for mobile forms, desktop tables, PDF and Excel."""
from __future__ import annotations

import io
import os
from pathlib import Path
import sys
import time
import urllib.error
import urllib.request
import zipfile

from playwright.sync_api import sync_playwright
from pypdf import PdfReader

BASE = os.environ.get("FORM_HUB_BASE_URL", "http://127.0.0.1:4173").rstrip("/")
OUT = Path("browser-smoke-artifacts")
OUT.mkdir(exist_ok=True)


def wait_for_server() -> None:
    for _ in range(90):
        try:
            with urllib.request.urlopen(BASE, timeout=2) as response:
                if response.status < 500:
                    return
        except (urllib.error.URLError, OSError, TimeoutError):
            pass
        time.sleep(1)
    raise RuntimeError("Vite dev server not available: " + BASE)


def assert_a4_pdf(download_path: Path) -> None:
    data = download_path.read_bytes()
    assert data[:5] == b"%PDF-", f"PDF header invalid: {data[:30]!r}"
    pdf = PdfReader(io.BytesIO(data))
    assert len(pdf.pages) >= 1
    saw_widget = False
    for page in pdf.pages:
        width = float(page.mediabox.width)
        height = float(page.mediabox.height)
        assert abs(width - 595.28) < 1, width
        assert abs(height - 841.89) < 1, height
        for annot in page.get("/Annots", []):
            widget = annot.get_object()
            if widget.get("/Subtype") != "/Widget":
                continue
            saw_widget = True
            rect = [float(value) for value in widget["/Rect"]]
            assert 0 <= rect[0] <= rect[2] <= width + 2, rect
            assert -2 <= rect[1] <= rect[3] <= height + 2, rect
    assert saw_widget, "No remaining fillable PDF widgets found"


def main() -> None:
    wait_for_server()
    errors = []
    with sync_playwright() as play:
        browser = play.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        mobile = browser.new_page(
            viewport={"width": 390, "height": 844},
            device_scale_factor=1,
            is_mobile=True,
            has_touch=True,
            accept_downloads=True,
        )
        mobile.on("pageerror", lambda err: errors.append(str(err)))
        paths = [
            "subcontractor-certificate",
            "project-cost-variance",
            "boq-quantity-survey",
            "equipment-daily-log",
            "leave-request",
            "administrative-decision",
        ]
        for form_id in paths:
            response = mobile.goto(BASE + "/forms/" + form_id, wait_until="domcontentloaded", timeout=45000)
            assert response is not None and response.status < 400, (form_id, response.status if response else None)
            mobile.locator(".smart-editor").wait_for(timeout=30000)
            mobile.locator("[data-pdf-page]").first.wait_for(timeout=30000)
            mobile.locator(".form-preview-controls").wait_for(timeout=30000)
            # Server-rendered inputs appear before React event handlers are attached.
            # Wait for hydration or fills can change pixels but not application state.
            mobile.wait_for_function("""() => {
                const input = document.querySelector('.smart-editor input');
                return Boolean(input) && Object.keys(input).some(key => key.startsWith('__reactFiber'));
            }""", timeout=60000)
            mobile.wait_for_timeout(200)
            assert mobile.locator(".smart-editor").is_visible(), form_id
            assert mobile.locator(".document-sheet").count() >= 1, form_id
            assert mobile.locator(".smart-editor-progress").count() == 1, form_id
            screen = mobile.evaluate("({ doc: document.documentElement.scrollWidth, inner: innerWidth })")
            assert screen["doc"] <= screen["inner"] + 8, (form_id, screen)
            if form_id == "subcontractor-certificate":
                mobile.locator(".smart-editor details").evaluate_all("(nodes) => nodes.forEach(n => n.open = true)")
                inputs = mobile.locator(".smart-editor .form-table").first.locator("tbody tr").first.locator("input")
                assert inputs.count() >= 7
                for index, value in enumerate(["حفر", "م³", "200", "20", "60", "50"]):
                    inputs.nth(index).fill(value)
                mobile.wait_for_timeout(450)
                current = [inputs.nth(i).input_value() for i in range(inputs.count())]
                if len(current) < 7 or current[6] != "2000":
                    print("DIAGNOSTIC subcontractor input values:", repr(current), flush=True)
                    print("DIAGNOSTIC column titles:", mobile.locator(".smart-editor .form-table").first.locator("th").all_text_contents(), flush=True)
                    print("DIAGNOSTIC summaries:", mobile.locator(".smart-summary").all_text_contents(), flush=True)
                    print("DIAGNOSTIC table rows:", mobile.locator(".smart-editor .form-table").first.locator("tbody tr").evaluate_all("(rows) => rows.map(row => Array.from(row.querySelectorAll('input')).map(i => i.value))"), flush=True)
                    direct = mobile.evaluate("""async () => {
                        const math = await import('/src/lib/form-calculations.ts');
                        const t = document.querySelector('.smart-editor .form-table');
                        const cols = Array.from(t.querySelectorAll('th')).map(h => h.textContent).slice(1, -1);
                        const lines = Array.from(t.querySelectorAll('tbody tr')).map(tr =>
                            Array.from(tr.querySelectorAll('input')).map(i => i.value));
                        return {
                            completed: math.completeItemRow(cols, lines[0]),
                            totals: math.deriveFormValues('subcontractor-certificate', {items: lines})
                        };
                    }""")
                    print("DIAGNOSTIC direct math:", repr(direct), flush=True)
                    mobile.screenshot(path=str(OUT / "mobile_subcontractor_failure.png"), full_page=True)
                assert len(current) >= 7 and current[6] == "2000", "Incremental subcontractor amount not shown"
                assert inputs.nth(6).get_attribute("readonly") is not None
                mobile.locator(".smart-summary").get_by_text("2000", exact=False).first.wait_for(timeout=10000)
                mobile.screenshot(path=str(OUT / "mobile_subcontractor.png"), full_page=True)
                # Every table must create a real XLSX ZIP with a numeric computed amount.
                with mobile.expect_download(timeout=20000) as download_info:
                    mobile.get_by_role("button", name="تنزيل Excel للبنود").click()
                downloaded = download_info.value
                assert downloaded.suggested_filename.endswith(".xlsx")
                xlsx_path = OUT / "subcontractor_export.xlsx"
                downloaded.save_as(xlsx_path)
                with zipfile.ZipFile(xlsx_path) as workbook:
                    assert workbook.testzip() is None
                    lines = workbook.read("xl/worksheets/sheet2.xml").decode("utf8")
                    assert ">2000</v>" in lines

                # Mobile fit/actual preview toggles cannot alter true print dimensions.
                mobile.get_by_role("button", name="الحجم الحقيقي 100%").click()
                assert mobile.locator(".form-pages").evaluate("(node) => getComputedStyle(node).transform") == "none"
                mobile.get_by_role("button", name="ملاءمة الشاشة").click()
                assert mobile.locator(".form-pages").evaluate("(node) => getComputedStyle(node).transform") != "none"
                mobile.emulate_media(media="print")
                width = mobile.locator("[data-pdf-page]").first.evaluate("(node) => node.getBoundingClientRect().width")
                assert 780 < width < 810, width
                assert mobile.locator(".form-pages").evaluate("(node) => getComputedStyle(node).transform") == "none"
                mobile.emulate_media(media="screen")

                # PDF must be real, multi-page-capable A4 and preserve blank input widgets.
                mobile.get_by_role("button", name="تنزيل PDF لاستكماله إلكترونيًا").wait_for(state="visible")
                mobile.wait_for_function(
                    "() => !document.querySelector('button[disabled]') || !!document.querySelector('.form-section-navigation')",
                    timeout=10000,
                )
                with mobile.expect_download(timeout=120000) as pdf_info:
                    mobile.get_by_role("button", name="تنزيل PDF لاستكماله إلكترونيًا").click()
                pdf_path = OUT / "subcontractor_export.pdf"
                pdf_info.value.save_as(pdf_path)
                assert_a4_pdf(pdf_path)
            elif form_id == "project-cost-variance":
                mobile.screenshot(path=str(OUT / "mobile_cost_variance.png"), full_page=True)
            elif form_id == "leave-request":
                mobile.screenshot(path=str(OUT / "mobile_hr.png"), full_page=True)
            print("PASS mobile", form_id, flush=True)
        desktop = browser.new_page(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        desktop.on("pageerror", lambda err: errors.append(str(err)))
        desktop.goto(BASE + "/forms/project-cost-variance", wait_until="domcontentloaded", timeout=45000)
        desktop.locator(".smart-editor").wait_for(timeout=30000)
        desktop.screenshot(path=str(OUT / "desktop_cost_variance.png"), full_page=True)
        assert desktop.locator(".document-sheet").count() >= 1
        assert desktop.locator(".form-preview-controls").is_visible()
        print("PASS desktop project-cost-variance", flush=True)
        browser.close()
    assert not errors, "Javascript page errors: " + repr(errors)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("BROWSER SMOKE FAILURE: " + repr(error), file=sys.stderr)
        raise
));
            }""", timeout=60000)
            mobile.wait_for_timeout(200)
            assert mobile.locator(".smart-editor").is_visible(), form_id
            assert mobile.locator(".document-sheet").count() >= 1, form_id
            assert mobile.locator(".smart-editor-progress").count() == 1, form_id
            screen = mobile.evaluate("({ doc: document.documentElement.scrollWidth, inner: innerWidth })")
            assert screen["doc"] <= screen["inner"] + 8, (form_id, screen)
            if form_id == "subcontractor-certificate":
                mobile.locator(".smart-editor details").evaluate_all("(nodes) => nodes.forEach(n => n.open = true)")
                inputs = mobile.locator(".smart-editor .form-table").first.locator("tbody tr").first.locator("input")
                assert inputs.count() >= 7
                for index, value in enumerate(["حفر", "م³", "200", "20", "60", "50"]):
                    inputs.nth(index).fill(value)
                mobile.wait_for_timeout(450)
                current = [inputs.nth(i).input_value() for i in range(inputs.count())]
                if len(current) < 7 or current[6] != "2000":
                    print("DIAGNOSTIC subcontractor input values:", repr(current), flush=True)
                    print("DIAGNOSTIC column titles:", mobile.locator(".smart-editor .form-table").first.locator("th").all_text_contents(), flush=True)
                    print("DIAGNOSTIC summaries:", mobile.locator(".smart-summary").all_text_contents(), flush=True)
                    print("DIAGNOSTIC table rows:", mobile.locator(".smart-editor .form-table").first.locator("tbody tr").evaluate_all("(rows) => rows.map(row => Array.from(row.querySelectorAll('input')).map(i => i.value))"), flush=True)
                    direct = mobile.evaluate("""async () => {
                        const math = await import('/src/lib/form-calculations.ts');
                        const t = document.querySelector('.smart-editor .form-table');
                        const cols = Array.from(t.querySelectorAll('th')).map(h => h.textContent).slice(1, -1);
                        const lines = Array.from(t.querySelectorAll('tbody tr')).map(tr =>
                            Array.from(tr.querySelectorAll('input')).map(i => i.value));
                        return {
                            completed: math.completeItemRow(cols, lines[0]),
                            totals: math.deriveFormValues('subcontractor-certificate', {items: lines})
                        };
                    }""")
                    print("DIAGNOSTIC direct math:", repr(direct), flush=True)
                    mobile.screenshot(path=str(OUT / "mobile_subcontractor_failure.png"), full_page=True)
                assert len(current) >= 7 and current[6] == "2000", "Incremental subcontractor amount not shown"
                assert inputs.nth(6).get_attribute("readonly") is not None
                mobile.locator(".smart-summary").get_by_text("2000", exact=False).first.wait_for(timeout=10000)
                mobile.screenshot(path=str(OUT / "mobile_subcontractor.png"), full_page=True)
                # Every table must create a real XLSX ZIP with a numeric computed amount.
                with mobile.expect_download(timeout=20000) as download_info:
                    mobile.get_by_role("button", name="تنزيل Excel للبنود").click()
                downloaded = download_info.value
                assert downloaded.suggested_filename.endswith(".xlsx")
                xlsx_path = OUT / "subcontractor_export.xlsx"
                downloaded.save_as(xlsx_path)
                with zipfile.ZipFile(xlsx_path) as workbook:
                    assert workbook.testzip() is None
                    lines = workbook.read("xl/worksheets/sheet2.xml").decode("utf8")
                    assert ">2000</v>" in lines

                # Mobile fit/actual preview toggles cannot alter true print dimensions.
                mobile.get_by_role("button", name="الحجم الحقيقي 100%").click()
                assert mobile.locator(".form-pages").evaluate("(node) => getComputedStyle(node).transform") == "none"
                mobile.get_by_role("button", name="ملاءمة الشاشة").click()
                assert mobile.locator(".form-pages").evaluate("(node) => getComputedStyle(node).transform") != "none"
                mobile.emulate_media(media="print")
                width = mobile.locator("[data-pdf-page]").first.evaluate("(node) => node.getBoundingClientRect().width")
                assert 780 < width < 810, width
                assert mobile.locator(".form-pages").evaluate("(node) => getComputedStyle(node).transform") == "none"
                mobile.emulate_media(media="screen")

                # PDF must be real, multi-page-capable A4 and preserve blank input widgets.
                mobile.get_by_role("button", name="تنزيل PDF لاستكماله إلكترونيًا").wait_for(state="visible")
                mobile.wait_for_function(
                    "() => !document.querySelector('button[disabled]') || !!document.querySelector('.form-section-navigation')",
                    timeout=10000,
                )
                with mobile.expect_download(timeout=120000) as pdf_info:
                    mobile.get_by_role("button", name="تنزيل PDF لاستكماله إلكترونيًا").click()
                pdf_path = OUT / "subcontractor_export.pdf"
                pdf_info.value.save_as(pdf_path)
                assert_a4_pdf(pdf_path)
            elif form_id == "project-cost-variance":
                mobile.screenshot(path=str(OUT / "mobile_cost_variance.png"), full_page=True)
            elif form_id == "leave-request":
                mobile.screenshot(path=str(OUT / "mobile_hr.png"), full_page=True)
            print("PASS mobile", form_id, flush=True)
        desktop = browser.new_page(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        desktop.on("pageerror", lambda err: errors.append(str(err)))
        desktop.goto(BASE + "/forms/project-cost-variance", wait_until="domcontentloaded", timeout=45000)
        desktop.locator(".smart-editor").wait_for(timeout=30000)
        desktop.screenshot(path=str(OUT / "desktop_cost_variance.png"), full_page=True)
        assert desktop.locator(".document-sheet").count() >= 1
        assert desktop.locator(".form-preview-controls").is_visible()
        print("PASS desktop project-cost-variance", flush=True)
        browser.close()
    assert not errors, "Javascript page errors: " + repr(errors)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("BROWSER SMOKE FAILURE: " + repr(error), file=sys.stderr)
        raise
