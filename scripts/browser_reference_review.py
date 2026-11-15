#!/usr/bin/env python3
"""Exercise local BOQ reference export, integrity checks, and explicit transfer in Chromium."""
from __future__ import annotations

import json
import os
from pathlib import Path
import time
import urllib.error
import urllib.request

from playwright.sync_api import sync_playwright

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
    raise RuntimeError("Vite server unavailable")


def open_form(page, form_id: str) -> None:
    response = page.goto(BASE + "/forms/" + form_id, wait_until="domcontentloaded", timeout=45000)
    assert response is not None and response.status < 400
    page.locator(".smart-editor").wait_for(timeout=30000)
    page.wait_for_function("""() => {
      const input = document.querySelector('.smart-editor input');
      return Boolean(input) && Object.keys(input).some(key => key.startsWith('__reactFiber'));
    }""", timeout=60000)
    page.locator(".smart-editor details").evaluate_all("nodes => nodes.forEach(node => node.open = true)")


def field(page, name: str):
    return page.locator('.smart-editor [data-field="' + name + '"]')


def download_reference(page, name: str) -> Path:
    with page.expect_download(timeout=20000) as download_info:
        page.get_by_role("button", name="تنزيل مرجع JSON").click()
    path = OUT / name
    download_info.value.save_as(path)
    data = json.loads(path.read_text(encoding="utf-8"))
    assert data["schema"] == "alostool-project-reference"
    assert len(data["checksum"]) == 64
    return path


def main() -> None:
    wait_for_server()
    errors: list[str] = []
    with sync_playwright() as play:
        browser = play.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        page = browser.new_page(viewport={"width": 1280, "height": 900}, accept_downloads=True)
        page.on("pageerror", lambda error: errors.append(str(error)))
        open_form(page, "boq-quantity-survey")
        for name, value in {
            "project_id": "P-1", "contract_reference": "C-1", "period_start": "2026-11-01",
            "period_end": "2026-11-15", "boq_item_ref": "B-1", "contract_quantity": "100",
            "unit_rate": "20", "approved_quantity_ref": "MEAS-1",
        }.items():
            field(page, name).fill(value)
        page.locator('.smart-editor input[data-radio="measurement_unit"][data-option="م³"]').click()
        survey_inputs = page.locator(".smart-editor .form-table").first.locator("tbody tr").first.locator("input")
        survey_inputs.nth(0).fill("قطاع A")
        survey_inputs.nth(1).fill("10")
        survey_inputs.nth(2).fill("5")
        page.wait_for_function("""() => document.querySelector('.smart-editor [data-field="prior_quantity_total"]')?.value === '10'""")
        valid = download_reference(page, "reference_survey_valid.json")
        assert json.loads(valid.read_text(encoding="utf-8"))["values"]["project_id"] == "P-1"

        field(page, "project_id").fill("P-2")
        wrong_project = download_reference(page, "reference_survey_wrong_project.json")
        assert json.loads(wrong_project.read_text(encoding="utf-8"))["values"]["project_id"] == "P-2"

        open_form(page, "subcontractor-certificate")
        for name, value in {
            "project_id": "P-1", "subcontract_reference": "C-1", "period_start": "2026-11-01",
            "period_end": "2026-11-15",
        }.items():
            field(page, name).fill(value)
        item = page.locator(".smart-editor .form-table").first.locator("tbody tr").first.locator("input")
        item.nth(0).fill("حفر")
        item.nth(1).fill("م³")
        item.nth(7).fill("B-1")

        picker = page.locator('.reference-review input[type="file"]')
        tampered = OUT / "reference_survey_tampered.json"
        changed = json.loads(valid.read_text(encoding="utf-8"))
        changed["values"]["boq_item_ref"] = "B-2"
        tampered.write_text(json.dumps(changed, ensure_ascii=False), encoding="utf-8")
        picker.set_input_files(tampered)
        page.get_by_role("status").filter(has_text="تغير محتوى الملف").wait_for(timeout=10000)
        assert page.locator('.reference-review select[aria-label="مرجع الحصر للنقل"] option').count() == 1

        picker.set_input_files(wrong_project)
        picker.set_input_files(valid)
        sources = page.locator('.reference-review select[aria-label="مرجع الحصر للنقل"]')
        page.wait_for_function("""() => document.querySelectorAll('.reference-review select[aria-label="مرجع الحصر للنقل"] option').length === 3""")
        sources.select_option(index=1)
        page.locator('.reference-review [role="alert"]').get_by_text("المشروع أو العقد مختلف", exact=False).wait_for(timeout=10000)
        assert page.get_by_role("button", name="تطبيق نقل الحصر بعد المراجعة").count() == 0
        assert item.nth(2).input_value() == ""

        sources.select_option(index=2)
        page.get_by_text("كمية العقد: «» ← «100»", exact=False).wait_for(timeout=10000)
        apply = page.get_by_role("button", name="تطبيق نقل الحصر بعد المراجعة")
        assert apply.is_disabled()
        page.get_by_label("راجعت الأصل والمشروع والعقد والبند والوحدة والفروقات المعروضة").check()
        apply.click()
        page.wait_for_function("""() => {
          const inputs = document.querySelectorAll('.smart-editor .form-table tbody tr input');
          return inputs[2]?.value === '100' && inputs[3]?.value === '10' &&
                 inputs[4]?.value === '15' && inputs[5]?.value === '20' && inputs[6]?.value === '100';
        }""", timeout=10000)
        references = page.locator(".smart-editor .form-table").nth(1).locator("tbody tr").first.locator("input")
        assert references.nth(0).input_value() == "B-1"
        assert references.nth(1).input_value() == "MEAS-1"
        page.get_by_text("أثر النقل في الجلسة الحالية").wait_for(timeout=10000)
        assert not errors, errors
        print("PASS browser reference integrity, mismatch rejection, confirmation, and BOQ transfer", flush=True)
        browser.close()


if __name__ == "__main__":
    main()
