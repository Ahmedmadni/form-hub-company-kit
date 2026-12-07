#!/usr/bin/env python3
"""Real Chromium smoke checks for mobile forms, desktop tables, PDF and Excel."""
from __future__ import annotations

import io
import hashlib
import json
import os
from pathlib import Path
import sys
import time
import urllib.error
import urllib.request
import zipfile

from playwright.sync_api import sync_playwright, expect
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
    console_errors = []
    bad_responses = []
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
        mobile.on("console", lambda message: console_errors.append(message.text) if message.type == "error" else None)
        mobile.on("response", lambda response: bad_responses.append((response.status, response.url)) if response.status >= 400 else None)
        # Brand/workspace navigation and responsive landing-page rendering.
        mobile.goto(BASE, wait_until="domcontentloaded", timeout=45000)
        mobile.locator(".catalog-overview").first.wait_for(timeout=20000)
        mobile.evaluate("document.fonts.ready")
        assert mobile.evaluate("""() => {
            const loaded = [...document.fonts].filter(font => font.family.includes('IBM Plex Sans Arabic') && font.status === 'loaded');
            return loaded.length > 0 && getComputedStyle(document.body).fontFamily.includes('IBM Plex Sans Arabic');
        }"""), "Embedded IBM Arabic font was not loaded"
        assert mobile.locator('link[href*="fonts.googleapis.com"]').count() == 0
        assert mobile.get_by_role("heading", name="كل النماذج. مسار عمل أوضح.").is_visible()
        assert mobile.get_by_role("link", name="ابحث عن نموذج").is_visible()
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.screenshot(path=str(OUT / "mobile_professional_catalog.png"), full_page=True)
        print("PASS mobile professional workspace overview", flush=True)
        # Test-only Supabase HTTP fixtures: no production credentials or HR data.
        # Keep the imported historical month distinct from all employment boundary checks.
        # A wall-clock month can collide with December 2026 (or later test periods).
        fixture_month = "2026-11"
        cloud_register = {"version": 2, "roster": [], "months": {fixture_month: {"month": fixture_month, "daysInPeriod": "30", "employees": [], "residencyExpenses": [], "allocations": []}}, "lastMonth": fixture_month}
        import copy
        cloud_record = {"state": cloud_register, "version": 1}
        period_controls = {}
        audit_events = []
        audit_changes = {}
        close_snapshots = {}
        def governance():
            return {"version": cloud_record["version"], "controls": [{key: value for key, value in row.items() if key != "snapshot"} for row in period_controls.values()], "events": list(reversed(audit_events[-50:]))}
        def emit_event(action, month=None, reason="", changes=None, snapshot=None):
            event_id = len(audit_events) + 1
            audit_events.append({"id": event_id, "created_at": "2027-01-18T12:00:00Z", "actor_email": "tester@example.test", "action": action, "month": month, "version": cloud_record["version"], "reason": reason, "months": list((changes or {}).get("months", {}).keys()), "sections": [key for key in (changes or {}) if key != "months"]})
            audit_changes[event_id] = copy.deepcopy(changes or {})
            if snapshot is not None:
                close_snapshots[event_id] = copy.deepcopy(snapshot)
        def cloud_http(route):
            import json
            if route.request.url.endswith("/rpc/get_payroll_governance"):
                route.fulfill(status=200, json=governance())
            elif route.request.url.endswith("/rpc/set_payroll_period_status"):
                incoming = route.request.post_data_json
                if incoming["p_expected_version"] != cloud_record["version"]:
                    route.fulfill(status=409, json={"code": "40001"})
                    return
                period = incoming["p_month"]
                if len(incoming["p_reason"].strip()) < 3:
                    route.fulfill(status=400, json={"code": "P0001", "message": "payroll_reason_required"})
                    return
                previous = period_controls.get(period, {"status": "draft", "revision": 0})
                closed = incoming["p_close"]
                if (closed and previous["status"] == "closed") or (not closed and previous["status"] == "draft"):
                    route.fulfill(status=400, json={"code": "P0001", "message": "payroll_period_state_changed"})
                    return
                period_controls[period] = {"month": period, "status": "closed" if closed else "draft", "revision": previous["revision"] + (1 if closed else 0), "changed_at": "2027-01-18T12:00:00Z", "reason": incoming["p_reason"], "snapshot": copy.deepcopy(cloud_record["state"]["months"][period]) if closed else None}
                cloud_record["version"] += 1
                emit_event("close" if closed else "reopen", period, incoming["p_reason"], snapshot=cloud_record["state"] if closed else None)
                route.fulfill(status=200, json={"version": cloud_record["version"], "governance": governance()})
            elif route.request.url.endswith("/rpc/get_payroll_close_snapshot"):
                event_id = route.request.post_data_json["p_event_id"]
                route.fulfill(status=200, json={"register": close_snapshots[event_id]})
            elif route.request.url.endswith("/rpc/get_payroll_audit_change"):
                route.fulfill(status=200, json=audit_changes[route.request.post_data_json["p_event_id"]])
            elif route.request.url.endswith("/rpc/save_payroll_register"):
                incoming = route.request.post_data_json
                if incoming["p_expected_version"] != cloud_record["version"]:
                    route.fulfill(status=409, json={"code": "40001"})
                    return
                for period, control in period_controls.items():
                    if control["status"] == "closed" and incoming["p_state"]["months"].get(period) != control["snapshot"]:
                        route.fulfill(status=400, json={"code": "P0001", "message": "payroll_period_locked:" + period})
                        return
                old = cloud_record["state"]
                new = incoming["p_state"]
                changes = {}
                for period in set(old["months"]) | set(new["months"]):
                    if old["months"].get(period) != new["months"].get(period):
                        changes.setdefault("months", {})[period] = {"before": old["months"].get(period), "after": new["months"].get(period)}
                for key in ["roster", "departments", "advances", "advancePayments"]:
                    if old.get(key) != new.get(key):
                        changes[key] = {"before": old.get(key), "after": new.get(key)}
                cloud_record["state"] = copy.deepcopy(new)
                cloud_record["version"] += 1
                if changes:
                    emit_event("save", changes=changes)
                route.fulfill(status=200, json=cloud_record["version"])
            elif "/rest/v1/payroll_store" in route.request.url:
                route.fulfill(status=200, json=[cloud_record])
            else:
                route.fulfill(status=200, json={})
        mobile.route("**/test-supabase/**", cloud_http)
        mobile.goto(BASE + "/payroll", wait_until="domcontentloaded", timeout=45000)
        mobile.get_by_role("heading", name="الدخول إلى بيانات الموظفين والرواتب").wait_for(timeout=20000)
        assert mobile.get_by_label("رمز تهيئة بيانات الشركة", exact=True).count() == 0
        microsoft_button = mobile.get_by_role("button", name="تسجيل الدخول باستخدام Microsoft", exact=True)
        assert microsoft_button.is_visible()
        mobile.get_by_text("الدخول عبر Microsoft ينتظر تفعيل المزوّد من إعدادات المصادقة.", exact=True).wait_for(timeout=10000)
        assert not microsoft_button.is_enabled()
        assert mobile.get_by_label("البريد الإلكتروني", exact=True).input_value() == "a.elmadin@alostool.com.sa"
        mobile.get_by_role("button", name="حساب جديد؟ إنشاء حساب", exact=True).click()
        assert mobile.get_by_label("كلمة المرور", exact=True).get_attribute("autocomplete") == "new-password"
        assert mobile.get_by_role("button", name="التسجيل باستخدام Microsoft", exact=True).is_visible()
        mobile.get_by_role("button", name="لدي حساب بالفعل — تسجيل الدخول", exact=True).click()
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")

        mobile.goto(BASE + "/advances", wait_until="domcontentloaded")
        mobile.get_by_role("heading", name="الدخول إلى بيانات الموظفين والرواتب").wait_for()
        assert mobile.locator(".advances-workspace").count() == 0
        mobile.goto(BASE + "/payroll", wait_until="domcontentloaded")
        mobile.evaluate("""() => localStorage.setItem('form-hub-payroll-auth', JSON.stringify({
            access_token: 'synthetic-test-token', refresh_token: 'synthetic-refresh', expires_at: Date.now() + 3600000
        }))""")

        # Payroll workspace: import a synthetic FIN-PY-01 XLSX entirely in the browser.
        workbook_bytes = io.BytesIO()
        with zipfile.ZipFile(workbook_bytes, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("xl/workbook.xml", '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="مسير الرواتب" sheetId="1" r:id="rId1"/></sheets></workbook>')
            archive.writestr("xl/_rels/workbook.xml.rels", '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>')
            archive.writestr("xl/worksheets/sheet1.xml", '<worksheet><sheetData><row r="10"><c r="B10" t="inlineStr"><is><t>الرقم الوظيفي</t></is></c><c r="G10" t="inlineStr"><is><t>الجنسية / التأمينات</t></is></c></row><row r="11"><c r="B11" t="inlineStr"><is><t>TEST-01</t></is></c><c r="C11" t="inlineStr"><is><t>موظف تجريبي</t></is></c><c r="E11" t="inlineStr"><is><t>التشغيل</t></is></c><c r="G11" t="inlineStr"><is><t>سعودي - خاضع</t></is></c><c r="I11"><v>3000</v></c><c r="J11"><v>1000</v></c></row></sheetData></worksheet>')
        response = mobile.goto(BASE + "/payroll", wait_until="domcontentloaded", timeout=45000)
        assert response is not None and response.status < 400
        mobile.get_by_role("heading", name="مسير الرواتب ومراكز التكلفة").wait_for(timeout=20000)
        mobile.wait_for_function("""() => {
            const input = document.querySelector('input[aria-label="استيراد مسير أو نسخة احتياط"]');
            return Boolean(input) && Object.keys(input).some(key => key.startsWith('__reactFiber'));
        }""", timeout=30000)
        mobile.locator('input[aria-label="استيراد مسير أو نسخة احتياط"]').set_input_files(
            {"name": "FIN-PY-01.xlsx", "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "buffer": workbook_bytes.getvalue()})
        mobile.wait_for_timeout(1000)
        print("PAYROLL import notice:", mobile.locator(".payroll-notice").all_text_contents(), flush=True)
        mobile.get_by_text("استوردت 1 موظفًا", exact=False).wait_for(timeout=15000)
        mobile.get_by_role("button", name="الملخصات").click()
        mobile.locator(".payroll-metrics strong").first.wait_for(timeout=10000)
        assert mobile.locator(".payroll-summary-section").count() == 3
        with mobile.expect_download(timeout=15000) as payroll_csv:
            mobile.get_by_role("button", name="تصدير المسير CSV").click()
        csv_path = OUT / "payroll_synthetic.csv"
        payroll_csv.value.save_as(csv_path)
        assert "TEST-01" in csv_path.read_text(encoding="utf-8-sig")
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.screenshot(path=str(OUT / "mobile_payroll_summary.png"), full_page=True)
        print("PASS payroll XLSX import, cost summary and CSV", flush=True)
        # The session-only bank review must bind the official report and CSV to the same synthetic bytes.
        bank_bytes = f"month,employee_id,amount,reference\r\n{fixture_month},TEST-01,4000.00,TEST-REF-1\r\n".encode()
        bank_sha = hashlib.sha256(bank_bytes).hexdigest()
        mobile.get_by_role("button", name="مطابقة التحويل", exact=True).click()
        mobile.get_by_label("اختيار ملف مطابقة التحويل CSV", exact=True).set_input_files(
            {"name": "synthetic-bank.csv", "mimeType": "text/csv", "buffer": bank_bytes})
        mobile.locator('[data-bank-status="matched"]').wait_for(timeout=15000)
        assert mobile.locator('[data-bank-status="matched"]').count() == 1
        assert bank_sha in mobile.locator(".payroll-bank-fingerprint").inner_text()
        with mobile.expect_download(timeout=15000) as bank_csv:
            mobile.get_by_role("button", name="تصدير نتائج المطابقة CSV").click()
        bank_csv_path = OUT / "synthetic_bank_reconciliation.csv"
        bank_csv.value.save_as(bank_csv_path)
        assert bank_sha in bank_csv_path.read_text(encoding="utf-8-sig")
        mobile.get_by_role("button", name="معاينة على أوراق الشركة").click()
        bank_report = mobile.locator('.payroll-print-report [data-report-section="bank-reconciliation"]')
        bank_report.wait_for(timeout=15000)
        assert bank_sha in bank_report.inner_text()
        mobile.emulate_media(media="print")
        bank_pdf_path = OUT / "synthetic_bank_reconciliation.pdf"
        mobile.pdf(path=str(bank_pdf_path), prefer_css_page_size=True, print_background=True)
        bank_pdf = PdfReader(str(bank_pdf_path))
        assert len(bank_pdf.pages) == 1
        assert abs(float(bank_pdf.pages[0].mediabox.width) - 841.89) < 1
        assert abs(float(bank_pdf.pages[0].mediabox.height) - 595.28) < 1
        assert "FIN-PY-01" in bank_pdf.pages[0].extract_text()
        mobile.emulate_media(media="screen")
        mobile.get_by_role("button", name="إخفاء المعاينة الرسمية").click()
        mobile.screenshot(path=str(OUT / "mobile_bank_reconciliation.png"), full_page=True)
        print("PASS synthetic bank CSV fingerprint, matching, export and official A4 report", flush=True)
        # Monthly defaults survive reload, with editable employee-specific costs.
        mobile.get_by_role("button", name="المسير", exact=True).click()
        mobile.get_by_role("button", name="تعديل الموظف TEST-01", exact=True).click()
        mobile.get_by_label("التأمين الطبي لهذا الشهر", exact=True).fill("95")
        mobile.get_by_label("تذاكر الطيران لهذا الشهر", exact=True).fill("150")
        mobile.get_by_role("button", name="حفظ بند الموظف", exact=True).click()
        mobile.get_by_role("button", name="إضافة موظفي المسير الجدد إلى السجل").click()
        # Existing defaults require an explicit dated revision, rather than an overwrite.
        mobile.get_by_role("button", name="سجل الموظفين", exact=True).click()
        mobile.get_by_text("بيانات مؤرخة — TEST-01", exact=True).click()
        mobile.get_by_label("سريان بيانات TEST-01", exact=True).fill("2027-01")
        mobile.get_by_label("التأمين الطبي المؤرخ TEST-01", exact=True).fill("95")
        mobile.get_by_label("تذاكر الطيران المؤرخ TEST-01", exact=True).fill("150")
        mobile.get_by_label("سبب تغيير TEST-01", exact=True).fill("تحديث التكاليف للأشهر الجديدة")
        mobile.get_by_label("حفظ بيانات مؤرخة TEST-01", exact=True).click()
        mobile.get_by_text("حُفظ التغيير المؤرخ لإنشاء الأشهر الجديدة.", exact=False).wait_for()
        mobile.get_by_role("button", name="المسير", exact=True).click()
        mobile.get_by_label("شهر المسير", exact=True).fill("2027-01")
        mobile.get_by_role("button", name="تعديل الموظف TEST-01", exact=True).click()
        assert mobile.get_by_label("التأمين الطبي لهذا الشهر", exact=True).input_value() == "95"
        assert mobile.get_by_label("تذاكر الطيران لهذا الشهر", exact=True).input_value() == "150"
        mobile.get_by_label("التأمين الطبي لهذا الشهر", exact=True).fill("80")
        mobile.get_by_role("button", name="حفظ بند الموظف", exact=True).click()
        for _ in range(100):
            saved = cloud_record["state"]
            if saved["lastMonth"] == "2027-01" and saved["months"]["2027-01"]["employees"][0]["medical"] == "80":
                break
            mobile.wait_for_timeout(100)
        else:
            raise AssertionError("Edited medical cost not persisted to cloud API")

        mobile.reload(wait_until="domcontentloaded")
        mobile.get_by_role("heading", name="مسير الرواتب ومراكز التكلفة").wait_for()
        mobile.wait_for_function("() => document.querySelector('input[aria-label=\"شهر المسير\"]')?.value === '2027-01'")
        mobile.get_by_role("button", name="تعديل الموظف TEST-01", exact=True).click()
        assert mobile.get_by_label("التأمين الطبي لهذا الشهر", exact=True).input_value() == "80"
        mobile.get_by_label("التأمين الطبي لهذا الشهر", exact=True).fill("999")
        mobile.get_by_role("button", name="إلغاء التعديل", exact=True).click()
        mobile.get_by_role("button", name="تعديل الموظف TEST-01", exact=True).click()
        assert mobile.get_by_label("التأمين الطبي لهذا الشهر", exact=True).input_value() == "80"
        mobile.get_by_role("button", name="إلغاء التعديل", exact=True).click()
        mobile.get_by_role("button", name="+ إضافة موظف للمسير", exact=True).click()
        mobile.get_by_label("الرقم الوظيفي", exact=True).fill("TEST-02")
        mobile.get_by_label("اسم الموظف", exact=True).fill("موظف إضافي تجريبي")
        assert mobile.get_by_label("الإدارة / القسم", exact=True).evaluate("(node) => node.tagName") == "SELECT"
        mobile.get_by_role("button", name="إضافة إدارة أو قسم — الإدارة / القسم", exact=True).click()
        mobile.get_by_label("اسم إدارة أو قسم جديد — الإدارة / القسم", exact=True).fill("المالية")
        mobile.get_by_role("button", name="اختيار الإدارة أو القسم الجديد — الإدارة / القسم", exact=True).click()
        mobile.get_by_label("الأساسي", exact=True).fill("2000")
        mobile.get_by_label("الجنسية", exact=True).select_option("saudi")
        mobile.get_by_role("button", name="حفظ بند الموظف", exact=True).click()
        assert mobile.locator(".payroll-grid-row").count() == 2
        mobile.get_by_label("البحث في موظفي المسير", exact=True).fill("TEST-02")
        assert mobile.locator(".payroll-grid-row").count() == 1
        mobile.get_by_role("button", name="حذف الموظف TEST-02 من المسير", exact=True).click()
        mobile.get_by_label("البحث في موظفي المسير", exact=True).fill("")
        assert mobile.locator(".payroll-grid-row").count() == 1
        mobile.get_by_role("button", name="تراجع عن آخر حذف", exact=True).click()
        assert mobile.locator(".payroll-grid-row").count() == 2
        mobile.get_by_role("button", name="تعديل الموظف TEST-02", exact=True).click()
        mobile.get_by_label("الرقم الوظيفي", exact=True).fill("TEST-01")
        mobile.get_by_role("button", name="حفظ بند الموظف", exact=True).click()
        mobile.get_by_text("الرقم الوظيفي موجود بالفعل في مسير هذا الشهر.", exact=True).wait_for()
        mobile.get_by_role("button", name="إلغاء التعديل", exact=True).click()
        assert mobile.locator(".payroll-grid .payroll-column-labels th").count() == 31
        assert mobile.locator(".payroll-grid .payroll-column-groups th[scope=colgroup]").count() == 9
        assert mobile.locator(".payroll-grid-scroll").evaluate("(node) => node.scrollWidth > node.clientWidth")
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        print("PASS horizontal payroll rows, add, edit, cancel, search, delete, undo and duplicate protection", flush=True)
        # Import only explicit nationality, not the different salary present in the source workbook.
        nationality_bytes = io.BytesIO()
        with zipfile.ZipFile(workbook_bytes) as original, zipfile.ZipFile(nationality_bytes, "w", compression=zipfile.ZIP_DEFLATED) as updated:
            for name in original.namelist():
                content = original.read(name)
                if name == "xl/worksheets/sheet1.xml":
                    content = content.decode("utf-8").replace("سعودي - خاضع", "مقيم - غير خاضع").replace("<v>3000</v>", "<v>99999</v>").encode("utf-8")
                updated.writestr(name, content)
        mobile.get_by_label("ملف استيراد الجنسيات فقط", exact=True).set_input_files(
            {"name": "nationalities.xlsx", "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "buffer": nationality_bytes.getvalue()})
        mobile.get_by_text("طابقت جنسية 1 موظف", exact=False).wait_for()
        # Employer costs remain distinct from employee deductions across editing, residency and exports.
        mobile.get_by_role("button", name="تعديل الموظف TEST-01", exact=True).click()
        assert mobile.get_by_label("الجنسية", exact=True).input_value() == "non-saudi"
        assert mobile.get_by_label("الأساسي", exact=True).input_value() == "3000"
        mobile.get_by_label("تأمينات الشركة", exact=True).fill("120")
        mobile.get_by_label("تأمينات الموظف", exact=True).fill("50")
        mobile.get_by_label("مخصص نهاية الخدمة", exact=True).fill("25")
        mobile.get_by_label("مخصص الإجازة", exact=True).fill("35")
        mobile.get_by_role("button", name="حفظ بند الموظف", exact=True).click()
        mobile.get_by_role("button", name="الإقامات", exact=True).click()
        mobile.get_by_role("button", name="+ إضافة مصروف", exact=True).click()
        mobile.get_by_label("الرقم الوظيفي", exact=True).fill("TEST-01")
        mobile.get_by_label("مرجع السداد", exact=True).fill("SYNTHETIC-RES-01")
        mobile.get_by_label("المبلغ الفعلي", exact=True).fill("31")
        mobile.get_by_label("بداية التغطية", exact=True).fill("2027-01-01")
        mobile.get_by_label("نهاية التغطية", exact=True).fill("2027-01-31")
        assert mobile.locator(".payroll-residency-share strong").inner_text() == "31.00"
        mobile.get_by_role("button", name="المسير", exact=True).click()
        expected_costs = {"residency": "862.50", "medical": "80.00", "employerInsurance": "120.00",
                          "airfare": "150.00", "eosAccrual": "25.00", "leaveAccrual": "35.00"}
        assert mobile.locator(".payroll-cost-card").count() == 6
        for key, expected in expected_costs.items():
            assert mobile.locator(f'.payroll-cost-card[data-cost-key="{key}"] > strong').inner_text() == expected
        cost_row = mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"]')
        assert cost_row.locator('[data-payroll-key="employerExtras"]').inner_text() == "1,272.50"
        assert cost_row.locator('[data-payroll-key="net"]').inner_text() == "3,950.00"
        assert cost_row.locator('[data-payroll-key="companyCost"]').inner_text() == "5,272.50"
        assert mobile.locator('.payroll-grid tfoot [data-payroll-key="companyCost"]').inner_text() == "7,272.50"
        assert mobile.locator('.payroll-grid-row[data-employee-id="TEST-02"] [data-payroll-key="residency"]').inner_text() == "0.00"
        medical_color = cost_row.locator(".payroll-cost-medical").evaluate("(node) => getComputedStyle(node).backgroundColor")
        residency_color = cost_row.locator(".payroll-cost-residency").evaluate("(node) => getComputedStyle(node).backgroundColor")
        assert medical_color != residency_color
        mobile.get_by_role("button", name="عرض عمود التأمين الطبي", exact=True).click()
        mobile.wait_for_function("() => { const c = document.querySelector('thead [data-payroll-key=medical]').getBoundingClientRect(); const r = document.querySelector('.payroll-grid-scroll').getBoundingClientRect(); return c.left >= r.left && c.right <= r.right; }")
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.screenshot(path=str(OUT / "mobile_payroll_cost_details.png"), full_page=True)
        mobile.get_by_role("button", name="الملخصات", exact=True).click()
        assert mobile.locator(".payroll-cost-grand strong").inner_text() == "1,272.50"
        with mobile.expect_download(timeout=15000) as cost_csv:
            mobile.get_by_role("button", name="تصدير المسير CSV", exact=True).click()
        cost_csv_path = OUT / "payroll_cost_details.csv"
        cost_csv.value.save_as(cost_csv_path)
        import csv as csv_reader
        with cost_csv_path.open(encoding="utf-8-sig", newline="") as handle:
            exported = list(csv_reader.DictReader(handle))
        exported_employee = next(row for row in exported if row["الرقم الوظيفي"] == "TEST-01")
        assert float(exported_employee["الإقامة ورخص العمل للفترة"]) == 862.5
        assert float(exported_employee["التأمين الطبي لهذا الشهر"]) == 80
        assert float(exported_employee["تأمينات الشركة"]) == 120
        assert float(exported_employee["تكاليف ومخصصات إضافية"]) == 1272.5
        assert float(exported_employee["التكلفة بعد الغياب"]) == 5272.5
        for scope_index in range(3):
            with mobile.expect_download(timeout=15000) as summary_csv:
                mobile.locator(".payroll-summary-section").nth(scope_index).get_by_role("button", name="تصدير CSV", exact=True).click()
            summary_path = OUT / f"payroll_cost_summary_{scope_index}.csv"
            summary_csv.value.save_as(summary_path)
            with summary_path.open(encoding="utf-8-sig", newline="") as handle:
                summary_rows = list(csv_reader.DictReader(handle))
            assert sum(float(row["إجمالي التكاليف الأخرى"]) for row in summary_rows) == 1272.5
            assert sum(float(row["التكلفة بعد الغياب"]) for row in summary_rows) == 7272.5
        mobile.get_by_label("محتوى التقرير الرسمي",exact=True).select_option("costs")
        mobile.get_by_role("button",name="معاينة أوراق الشركة",exact=True).click(timeout=15000)
        mobile.emulate_media(media="print")
        assert mobile.locator(".payroll-cost-breakdown").is_hidden()
        assert mobile.locator('.payroll-print-report [data-report-section="costs"]').is_visible()
        assert mobile.locator('.payroll-print-report [data-report-section="costs"] tfoot td').last.inner_text()=="7,272.50"
        mobile.emulate_media(media="screen")
        mobile.get_by_role("button",name="إخفاء المعاينة الرسمية",exact=True).click()
        mobile.get_by_label("محتوى التقرير الرسمي",exact=True).select_option("payroll")
        mobile.screenshot(path=str(OUT / "mobile_payroll_cost_summary.png"), full_page=True)
        mobile.set_viewport_size({"width": 1440, "height": 1000})
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.screenshot(path=str(OUT / "desktop_payroll_cost_summary.png"), full_page=True)
        mobile.get_by_role("button", name="المسير", exact=True).click()
        mobile.get_by_role("button", name="عرض عمود التأمين الطبي", exact=True).click()
        mobile.wait_for_timeout(450)
        mobile.screenshot(path=str(OUT / "desktop_payroll_cost_details.png"), full_page=True)
        mobile.set_viewport_size({"width": 390, "height": 844})
        print("PASS distinct shaded monthly cost details, residency share, company vs employee insurance and CSV reconciliation", flush=True)
        # Department choices are shared by monthly drafts, defaults and cost allocations.
        mobile.get_by_role("button", name="تعديل الموظف TEST-02", exact=True).click()
        department = mobile.get_by_label("الإدارة / القسم", exact=True)
        assert department.input_value() == "المالية"
        assert "التشغيل" in department.locator("option").all_text_contents()
        department.select_option("التشغيل")
        mobile.get_by_role("button", name="إلغاء التعديل", exact=True).click()
        mobile.get_by_role("button", name="تعديل الموظف TEST-02", exact=True).click()
        assert mobile.get_by_label("الإدارة / القسم", exact=True).input_value() == "المالية"
        mobile.get_by_role("button", name="إضافة إدارة أو قسم — الإدارة / القسم", exact=True).click()
        mobile.get_by_label("اسم إدارة أو قسم جديد — الإدارة / القسم", exact=True).fill(" المالية ")
        mobile.get_by_role("button", name="اختيار الإدارة أو القسم الجديد — الإدارة / القسم", exact=True).click()
        assert mobile.get_by_label("الإدارة / القسم", exact=True).locator('option[value="المالية"]').count() == 1
        mobile.get_by_role("button", name="إضافة إدارة أو قسم — الإدارة / القسم", exact=True).click()
        mobile.get_by_label("اسم إدارة أو قسم جديد — الإدارة / القسم", exact=True).fill("قسم الاختبار")
        mobile.get_by_role("button", name="اختيار الإدارة أو القسم الجديد — الإدارة / القسم", exact=True).click()
        mobile.get_by_role("button", name="حفظ بند الموظف", exact=True).click()
        for _ in range(100):
            current = cloud_record["state"]["months"]["2027-01"]["employees"]
            if any(row["id"] == "TEST-02" and row["department"] == "قسم الاختبار" for row in current):
                break
            mobile.wait_for_timeout(100)
        else:
            raise AssertionError("New department was not saved with monthly employee")
        mobile.reload(wait_until="domcontentloaded")
        mobile.get_by_role("heading", name="مسير الرواتب ومراكز التكلفة").wait_for()
        mobile.get_by_role("button", name="تعديل الموظف TEST-01", exact=True).click()
        assert "قسم الاختبار" in mobile.get_by_label("الإدارة / القسم", exact=True).locator("option").all_text_contents()
        assert mobile.get_by_label("الإدارة / القسم", exact=True).input_value() == "التشغيل"
        mobile.get_by_role("button", name="إلغاء التعديل", exact=True).click()
        mobile.get_by_role("button", name="التوزيع", exact=True).click()
        mobile.get_by_role("button", name="+ إضافة نسبة توزيع", exact=True).click()
        mobile.get_by_label("الرقم الوظيفي", exact=True).fill("TEST-01")
        mobile.get_by_label("الإدارة / القسم للتوزيع 1", exact=True).select_option("المالية")
        mobile.get_by_role("button", name="الملخصات", exact=True).click()
        assert mobile.locator(".payroll-metrics strong").nth(5).inner_text() == "7,272.50"
        mobile.get_by_role("button", name="سجل الموظفين", exact=True).click()
        mobile.get_by_text("بيانات مؤرخة — TEST-01", exact=True).click()
        mobile.get_by_label("الإدارة / القسم المؤرخ TEST-01", exact=True).select_option("قسم الاختبار")
        mobile.get_by_label("سبب تغيير TEST-01", exact=True).fill("تحديث جهة العمل للأشهر الجديدة")
        mobile.get_by_label("حفظ بيانات مؤرخة TEST-01", exact=True).click()
        mobile.get_by_text("حُفظ التغيير المؤرخ لإنشاء الأشهر الجديدة.", exact=False).wait_for()
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.screenshot(path=str(OUT / "mobile_payroll_department_choices.png"), full_page=True)
        print("PASS department dropdowns, draft cancellation, duplicate prevention, custom persistence and allocation totals", flush=True)
        # Protected advance page, explicit monthly linking and live absence entry.
        mobile.get_by_role("link", name="إدارة السلف", exact=True).click()
        mobile.get_by_role("heading", name="إدارة السلف", exact=True).wait_for()
        mobile.get_by_label("موظف السلفة", exact=True).select_option("TEST-01")
        mobile.get_by_label("مرجع السلفة", exact=True).fill("TEST-ADV-01")
        mobile.get_by_label("تاريخ السلفة", exact=True).fill("2026-12-01")
        mobile.get_by_label("مبلغ السلفة", exact=True).fill("1000")
        mobile.get_by_label("قسط السلفة الشهري", exact=True).fill("300")
        mobile.get_by_label("بداية خصم السلفة", exact=True).fill("2027-01")
        mobile.get_by_role("button", name="حفظ السلفة", exact=True).click()
        mobile.get_by_text("سُجلت السلفة؛", exact=False).wait_for()
        assert mobile.locator('[data-advance-total="remaining"]').inner_text() == "1,000.00"
        mobile.get_by_role("button", name="تطبيق أقساط الشهر", exact=True).click()
        mobile.get_by_text("طُبقت أقساط السلف على المسير مرة واحدة.", exact=False).wait_for()
        assert mobile.locator('[data-advance-total="remaining"]').inner_text() == "700.00"
        assert not mobile.get_by_role("button", name="تطبيق أقساط الشهر", exact=True).is_enabled()
        mobile.get_by_role("link", name="عرض مسير الرواتب", exact=True).click()
        mobile.get_by_role("heading", name="مسير الرواتب ومراكز التكلفة").wait_for()
        row = mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"]')
        assert row.locator('[data-payroll-key="managedAdvances"]').inner_text() == "300.00"
        assert row.locator('[data-payroll-key="net"]').inner_text() == "3,650.00"
        mobile.get_by_label("أيام الغياب TEST-01", exact=True).fill("2")
        assert row.locator('[data-payroll-key="absenceDeduction"]').inner_text() == "266.67"
        assert row.locator('[data-payroll-key="net"]').inner_text() == "3,383.33"
        assert row.locator('[data-payroll-key="companyCost"]').inner_text() == "5,005.83"
        mobile.get_by_label("أيام الغياب TEST-01", exact=True).fill("31")
        mobile.get_by_label("تنبيهات مراجعة المسير", exact=True).get_by_text("أيام الغياب يجب", exact=False).wait_for()
        mobile.get_by_role("button", name="الملخصات", exact=True).click()
        assert not mobile.get_by_role("button", name="تصدير المسير CSV", exact=True).is_enabled()
        mobile.get_by_role("button", name="المسير", exact=True).click()
        mobile.get_by_label("أيام الغياب TEST-01", exact=True).fill("2")
        mobile.screenshot(path=str(OUT / "mobile_payroll_absence_days.png"), full_page=True)
        mobile.get_by_role("link", name="إدارة السلف", exact=True).click()
        mobile.get_by_role("heading", name="إدارة السلف", exact=True).wait_for()
        assert mobile.locator('[data-advance-total="remaining"]').inner_text() == "700.00"
        mobile.get_by_role("button", name="إلغاء ربط أقساط الشهر", exact=True).click()
        mobile.get_by_text("أُلغي ربط أقساط الشهر", exact=False).wait_for()
        assert mobile.locator('[data-advance-total="remaining"]').inner_text() == "1,000.00"
        mobile.get_by_label("سلفة السداد", exact=True).select_option(index=1)
        mobile.get_by_label("مرجع سداد السلفة", exact=True).fill("TEST-RECEIPT-01")
        mobile.get_by_label("تاريخ سداد السلفة", exact=True).fill("2027-01-15")
        mobile.get_by_label("مبلغ سداد السلفة", exact=True).fill("100")
        mobile.get_by_role("button", name="حفظ سند السداد", exact=True).click()
        mobile.get_by_text("حُفظ سند السداد", exact=False).wait_for()
        assert mobile.locator('[data-advance-total="remaining"]').inner_text() == "900.00"
        mobile.get_by_role("button", name="تطبيق أقساط الشهر", exact=True).click()
        mobile.get_by_text("طُبقت أقساط السلف على المسير مرة واحدة.", exact=False).wait_for()
        assert mobile.locator('[data-advance-total="remaining"]').inner_text() == "600.00"
        with mobile.expect_download(timeout=15000) as advance_csv:
            mobile.get_by_role("button", name="تصدير السلف CSV", exact=True).click()
        advance_csv_path = OUT / "advance_ledger_synthetic.csv"
        advance_csv.value.save_as(advance_csv_path)
        with advance_csv_path.open(encoding="utf-8-sig", newline="") as handle:
            loan_rows = list(csv_reader.DictReader(handle))
        assert float(loan_rows[0]["الرصيد المتبقي"]) == 600
        assert float(loan_rows[0]["خصومات المسيرات"]) == 300
        assert float(loan_rows[0]["سداد خارج المسير"]) == 100
        # Cancel a mistaken receipt with its reason retained, then add a distinct replacement.
        mobile.get_by_label("إلغاء سند TEST-RECEIPT-01", exact=True).click()
        mobile.get_by_label("تاريخ إلغاء السداد", exact=True).fill("2027-01-16")
        mobile.get_by_label("سبب إلغاء السداد", exact=True).fill("سند مكرر")
        mobile.get_by_role("button", name="تأكيد إلغاء السند", exact=True).click()
        mobile.get_by_text("أُلغي سند السداد مع الاحتفاظ ببياناته", exact=False).wait_for()
        assert mobile.locator('[data-advance-total="remaining"]').inner_text() == "700.00"
        assert mobile.locator('[data-advance-total="payroll"]').inner_text() == "300.00"
        assert not mobile.get_by_label("إلغاء سند TEST-RECEIPT-01", exact=True).is_enabled()
        mobile.reload(wait_until="domcontentloaded")
        mobile.get_by_role("heading", name="إدارة السلف", exact=True).wait_for()
        assert mobile.locator('[data-advance-total="remaining"]').inner_text() == "700.00"
        assert "سند مكرر" in mobile.locator('[data-receipt-reference="TEST-RECEIPT-01"]').inner_text()
        mobile.get_by_label("سلفة السداد", exact=True).select_option(index=1)
        mobile.get_by_label("مرجع سداد السلفة", exact=True).fill("TEST-RECEIPT-02")
        mobile.get_by_label("تاريخ سداد السلفة", exact=True).fill("2027-01-17")
        mobile.get_by_label("مبلغ سداد السلفة", exact=True).fill("100")
        mobile.get_by_role("button", name="حفظ سند السداد", exact=True).click()
        mobile.get_by_text("حُفظ سند السداد", exact=False).wait_for()
        assert mobile.locator('[data-advance-total="remaining"]').inner_text() == "600.00"
        assert mobile.locator('[data-statement-balance]').inner_text() == "600.00"
        assert mobile.get_by_role("table", name="حركات السلفة", exact=True).locator("tbody tr").count() == 4
        with mobile.expect_download(timeout=15000) as statement_csv:
            mobile.get_by_role("button", name="تصدير كشف الحركة CSV", exact=True).click()
        statement_path = OUT / "advance_statement_synthetic.csv"
        statement_csv.value.save_as(statement_path)
        with statement_path.open(encoding="utf-8-sig", newline="") as handle:
            movement_rows = list(csv_reader.DictReader(handle))
        assert len(movement_rows) == 4
        assert "سند مكرر" in next(row["الملاحظة"] for row in movement_rows if row["مرجع الحركة"] == "TEST-RECEIPT-01")
        assert next(row["الملاحظة"] for row in movement_rows if row["مرجع الحركة"] == "TEST-RECEIPT-02") == "سداد مسجل"
        print("PASS receipt cancellation reason/date, retained history, reload, unchanged payroll and loan statement CSV", flush=True)
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.screenshot(path=str(OUT / "mobile_advance_management.png"), full_page=True)
        mobile.set_viewport_size({"width": 1440, "height": 1000})
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.screenshot(path=str(OUT / "desktop_advance_management.png"), full_page=True)
        mobile.set_viewport_size({"width": 390, "height": 844})
        mobile.get_by_role("link", name="عرض مسير الرواتب", exact=True).click()
        mobile.get_by_role("heading", name="مسير الرواتب ومراكز التكلفة").wait_for()
        assert mobile.get_by_label("أيام الغياب TEST-01", exact=True).input_value() == "2"
        assert mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"] [data-payroll-key="managedAdvances"]').inner_text() == "300.00"
        print("PASS protected advance ledger, idempotent monthly posting, reversal, cash repayment, CSV, preserved ledger and automatic absence deductions", flush=True)
        # Period closure is read-only in both workspaces; the server rejects bypass attempts.
        mobile.get_by_label("سبب إقفال المسير أو إعادة فتحه", exact=True).fill("إقفال بعد المراجعة")
        mobile.get_by_role("button", name="إقفال مسير الشهر", exact=True).click()
        mobile.get_by_text("أُقفل الشهر وحُفظت نسخته على الخادم.", exact=True).wait_for()
        assert mobile.locator("[data-period-status]").inner_text() == "مقفل"
        assert not mobile.get_by_label("أيام الغياب TEST-01", exact=True).is_enabled()
        assert not mobile.get_by_label("أيام احتساب الغياب", exact=True).is_enabled()
        assert not mobile.get_by_role("button", name="استيراد Excel / JSON", exact=True).is_enabled()
        # Read-only review tools must remain usable without unlocking financial inputs.
        closed_search = mobile.get_by_role("searchbox", name="البحث في موظفي المسير", exact=True)
        closed_search.fill("NO-SUCH-SYNTHETIC-EMPLOYEE")
        expect(mobile.locator(".payroll-grid-row")).to_have_count(0)
        closed_search.fill("TEST-01")
        expect(mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"]')).to_have_count(1)
        closed_search.fill("")
        assert not mobile.get_by_role("button", name="+ إضافة موظف للمسير", exact=True).is_enabled()
        assert not mobile.get_by_role("button", name="إضافة موظفي المسير الجدد إلى السجل", exact=True).is_enabled()
        assert not mobile.get_by_role("button", name="تعديل الموظف TEST-01", exact=True).is_enabled()
        assert not mobile.get_by_role("button", name="حذف الموظف TEST-01 من المسير", exact=True).is_enabled()
        mobile.get_by_role("button", name="عرض عمود التأمين الطبي", exact=True).click()
        mobile.wait_for_function("() => { const c = document.querySelector('thead [data-payroll-key=medical]').getBoundingClientRect(); const r = document.querySelector('.payroll-grid-scroll').getBoundingClientRect(); return c.left >= r.left && c.right <= r.right; }")
        assert cloud_record["state"]["months"]["2027-01"]["employees"][0]["absenceDays"] == "2"
        print("PASS closed payroll search and column navigation without enabling financial edits", flush=True)
        first_close_id = next(event["id"] for event in audit_events if event["action"] == "close")
        tampered = copy.deepcopy(cloud_record["state"])
        tampered["months"]["2027-01"]["employees"][0]["absenceDays"] = "9"
        blocked = mobile.evaluate("""async payload => {
            const response = await fetch('/test-supabase/rest/v1/rpc/save_payroll_register', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
            return {status:response.status, value:await response.json()};
        }""", {"p_state": tampered, "p_expected_version": cloud_record["version"]})
        assert blocked["status"] == 400 and "payroll_period_locked" in blocked["value"]["message"]
        assert cloud_record["state"]["months"]["2027-01"]["employees"][0]["absenceDays"] == "2"
        mobile.get_by_role("link", name="إدارة السلف", exact=True).click()
        mobile.get_by_role("heading", name="إدارة السلف", exact=True).wait_for()
        assert not mobile.get_by_role("button", name="إلغاء ربط أقساط الشهر", exact=True).is_enabled()
        mobile.get_by_text("المسير المحدد مقفل.", exact=False).wait_for()
        mobile.get_by_role("link", name="عرض مسير الرواتب", exact=True).click()
        mobile.get_by_role("heading", name="مسير الرواتب ومراكز التكلفة").wait_for()
        assert mobile.locator("[data-period-status]").inner_text() == "مقفل"
        mobile.get_by_text("سجل التعديلات والإقفالات", exact=True).click()
        with mobile.expect_download(timeout=15000) as closure_download:
            mobile.get_by_label("تنزيل نسخة الإقفال " + str(first_close_id), exact=True).click()
        closure_path = OUT / "payroll_closure_synthetic.json"
        closure_download.value.save_as(closure_path)
        saved_closure = __import__("json").loads(closure_path.read_text())
        assert saved_closure["months"]["2027-01"]["employees"][0]["absenceDays"] == "2"
        absence_change_id = next(event["id"] for event in audit_events if "2027-01" in audit_changes[event["id"]].get("months", {}) and audit_changes[event["id"]]["months"]["2027-01"]["before"] and audit_changes[event["id"]]["months"]["2027-01"]["before"]["employees"] and audit_changes[event["id"]]["months"]["2027-01"]["before"]["employees"][0]["absenceDays"] == "0" and audit_changes[event["id"]]["months"]["2027-01"]["after"] and audit_changes[event["id"]]["months"]["2027-01"]["after"]["employees"] and audit_changes[event["id"]]["months"]["2027-01"]["after"]["employees"][0]["absenceDays"] == "2")
        with mobile.expect_download(timeout=15000) as changes_download:
            mobile.get_by_label("تصدير تفاصيل التعديل " + str(absence_change_id), exact=True).click()
        changes_path = OUT / "payroll_audit_synthetic.csv"
        changes_download.value.save_as(changes_path)
        with changes_path.open(encoding="utf-8-sig", newline="") as handle:
            changed_fields = list(csv_reader.DictReader(handle))
        assert any("أيام الغياب" in row["الحقل"] and row["القيمة السابقة"] == "0" and row["القيمة اللاحقة"] == "2" for row in changed_fields)
        mobile.get_by_label("سبب إقفال المسير أو إعادة فتحه", exact=True).fill("تصحيح بيانات تجريبي")
        mobile.get_by_role("button", name="إعادة فتح المسير", exact=True).click()
        mobile.get_by_text("أُعيد فتح الشهر وسُجل السبب.", exact=False).wait_for()
        assert mobile.get_by_label("أيام الغياب TEST-01", exact=True).is_enabled()
        mobile.get_by_label("أيام الغياب TEST-01", exact=True).fill("1")
        mobile.get_by_label("سبب إقفال المسير أو إعادة فتحه", exact=True).fill("إقفال النسخة المصححة")
        mobile.get_by_role("button", name="إقفال مسير الشهر", exact=True).click()
        mobile.get_by_text("أُقفل الشهر وحُفظت نسخته على الخادم.", exact=True).wait_for()
        assert period_controls["2027-01"]["revision"] == 2
        assert close_snapshots[first_close_id]["months"]["2027-01"]["employees"][0]["absenceDays"] == "2"
        assert cloud_record["state"]["months"]["2027-01"]["employees"][0]["absenceDays"] == "1"
        mobile.screenshot(path=str(OUT / "mobile_payroll_period_closed.png"), full_page=True)
        mobile.set_viewport_size({"width": 1440, "height": 1000})
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.screenshot(path=str(OUT / "desktop_payroll_period_closed.png"), full_page=True)
        mobile.set_viewport_size({"width": 390, "height": 844})
        print("PASS period closure/reopen, versioned snapshots, direct bypass rejection, read-only loan links and before/after audit CSV", flush=True)

        mobile.get_by_role("button", name="سجل الموظفين", exact=True).click()
        mobile.get_by_label("حالة TEST-01", exact=True).select_option("inactive")
        mobile.get_by_label("شهر المسير", exact=True).fill("2027-02")
        mobile.get_by_role("button", name="المسير", exact=True).click()
        assert mobile.locator(".payroll-grid-row").count() == 0
        print("PASS active defaults, employee costs, month history and reload", flush=True)
        # Dated revisions seed only newly created months; archived months stay unchanged.
        mobile.get_by_role("button", name="سجل الموظفين", exact=True).click()
        mobile.get_by_label("حالة TEST-01", exact=True).select_option("active")
        mobile.get_by_text("بيانات مؤرخة — TEST-01", exact=True).click()
        mobile.get_by_label("سريان بيانات TEST-01", exact=True).fill("2027-03")
        mobile.get_by_label("مباشرة TEST-01", exact=True).fill("2027-02-15")
        mobile.get_by_label("انتهاء TEST-01", exact=True).fill("2027-04-10")
        mobile.get_by_label("الراتب الأساسي المؤرخ TEST-01", exact=True).fill("4500")
        mobile.get_by_label("التأمين الطبي المؤرخ TEST-01", exact=True).fill("100")
        mobile.get_by_label("تذاكر الطيران المؤرخ TEST-01", exact=True).fill("250")
        mobile.get_by_label("الإدارة / القسم المؤرخ TEST-01", exact=True).select_option("المالية")
        mobile.get_by_label("المشروع المؤرخ TEST-01", exact=True).fill("NEW-SITE")
        mobile.get_by_label("سبب تغيير TEST-01", exact=True).fill("زيادة وتكلفة ونقل للمشروع")
        mobile.get_by_label("حفظ بيانات مؤرخة TEST-01", exact=True).click()
        mobile.get_by_text("حُفظ التغيير المؤرخ لإنشاء الأشهر الجديدة.", exact=False).wait_for()
        mobile.get_by_role("button", name="المسير", exact=True).click()
        assert mobile.locator(".payroll-grid-row").count() == 0
        mobile.get_by_label("شهر المسير", exact=True).fill("2027-03")
        dated_row = mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"]')
        assert dated_row.locator('[data-payroll-key="basic"]').inner_text() == "4500"
        assert dated_row.locator('[data-payroll-key="medical"]').inner_text() == "100"
        assert dated_row.locator('[data-payroll-key="airfare"]').inner_text() == "250"
        assert dated_row.locator('[data-payroll-key="project"]').inner_text() == "NEW-SITE"
        mobile.get_by_label("شهر المسير", exact=True).fill("2027-01")
        assert mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"] [data-payroll-key="basic"]').inner_text() == "3000"
        assert mobile.locator("[data-period-status]").inner_text() == "مقفل"
        mobile.get_by_label("شهر المسير", exact=True).fill("2027-04")
        mobile.get_by_label("مراجعة إعداد الشهر", exact=True).wait_for()
        assert not mobile.get_by_role("button", name="إقفال مسير الشهر", exact=True).is_enabled()
        assert mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"] [data-payroll-key="basic"]').inner_text() == "4500"
        mobile.get_by_label("مراجعة إعداد TEST-01", exact=True).check()
        mobile.get_by_label("سبب إقفال المسير أو إعادة فتحه", exact=True).fill("مراجعة فترة الانتهاء")
        mobile.get_by_role("button", name="إقفال مسير الشهر", exact=True).click()
        mobile.get_by_text("أُقفل الشهر وحُفظت نسخته على الخادم.", exact=True).wait_for()
        mobile.get_by_label("شهر المسير", exact=True).fill("2027-05")
        assert mobile.locator(".payroll-grid-row").count() == 0
        mobile.get_by_label("شهر المسير", exact=True).fill("2026-12")
        assert mobile.locator(".payroll-grid-row").count() == 0
        # The previously imported historical snapshot must still be preserved.
        mobile.get_by_label("شهر المسير", exact=True).fill(fixture_month)
        expect(mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"] [data-payroll-key="basic"]')).to_have_text("3000")
        mobile.get_by_label("شهر المسير", exact=True).fill("2027-02")
        assert mobile.locator(".payroll-grid-row").count() == 0
        mobile.get_by_role("button", name="سجل الموظفين", exact=True).click()
        mobile.get_by_text("بيانات مؤرخة — TEST-01", exact=True).click()
        for _ in range(100):
            if cloud_record["state"]["lastMonth"] == "2027-02":
                break
            mobile.wait_for_timeout(100)
        else:
            raise AssertionError("Dated employee history was not saved before reload")
        mobile.reload(wait_until="domcontentloaded")
        mobile.get_by_role("heading", name="مسير الرواتب ومراكز التكلفة").wait_for()
        mobile.get_by_role("button", name="سجل الموظفين", exact=True).click()
        mobile.get_by_text("بيانات مؤرخة — TEST-01", exact=True).click()
        assert mobile.get_by_label("مباشرة TEST-01", exact=True).input_value() == "2027-02-15"
        assert mobile.get_by_label("انتهاء TEST-01", exact=True).input_value() == "2027-04-10"
        mobile.screenshot(path=str(OUT / "mobile_employee_effective_history.png"), full_page=True)
        mobile.set_viewport_size({"width":1440,"height":1000})
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.screenshot(path=str(OUT / "desktop_employee_effective_history.png"), full_page=True)
        mobile.set_viewport_size({"width":390,"height":844})
        print("PASS dated salary/cost/assignment changes, preserved archived months, employment boundaries and explicit partial-period review", flush=True)


        # Employee-specific automatic insurance and official company A4 reports.
        mobile.get_by_label("شهر المسير", exact=True).fill("2027-03")
        mobile.get_by_role("button", name="المسير", exact=True).click()
        mobile.get_by_role("button", name="تعديل الموظف TEST-01", exact=True).click()
        mobile.get_by_label("طريقة التأمينات TEST-01", exact=True).select_option("percentage")
        mobile.get_by_label("الأجر الخاضع للاشتراك TEST-01", exact=True).fill("5000")
        mobile.get_by_label("حصة الموظف % TEST-01", exact=True).fill("9.75")
        mobile.get_by_label("حصة الشركة % TEST-01", exact=True).fill("11.75")
        mobile.get_by_label("سلف يدوية خارج السجل", exact=True).fill("50")
        mobile.get_by_label("جزاءات", exact=True).fill("25")
        mobile.get_by_label("خصومات أخرى", exact=True).fill("15")
        assert not mobile.get_by_role("button", name="طباعة التقرير الرسمي / PDF", exact=True).is_enabled()
        mobile.get_by_role("button", name="حفظ بند الموظف", exact=True).click()
        mobile.get_by_label("أيام الغياب TEST-01", exact=True).fill("2")
        row=mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"]')
        assert row.locator('[data-payroll-key="employeeInsurance"]').inner_text().startswith("487.50")
        assert row.locator('[data-payroll-key="employerInsurance"]').inner_text().startswith("587.50")
        assert row.locator('[data-payroll-key="absenceDeduction"]').inner_text()=="366.67"
        assert row.locator('[data-payroll-key="net"]').inner_text()=="4,555.83"
        for _ in range(100):
            saved=cloud_record["state"]["months"]["2027-03"]["employees"][0]
            if saved.get("insurance",{}).get("wage")=="5000" and saved["absenceDays"]=="2": break
            mobile.wait_for_timeout(100)
        else: raise AssertionError("Automatic insurance did not persist")
        mobile.reload(wait_until="domcontentloaded")
        mobile.get_by_role("heading", name="مسير الرواتب ومراكز التكلفة").wait_for()
        mobile.get_by_role("button", name="المسير", exact=True).click()
        assert mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"] [data-payroll-key="net"]').inner_text()=="4,555.83"
        mobile.get_by_label("محتوى التقرير الرسمي", exact=True).select_option("all")
        mobile.get_by_role("button", name="معاينة أوراق الشركة", exact=True).click(timeout=15000)
        sheets=mobile.locator(".payroll-print-report .payroll-report-sheet")
        assert sheets.count()==7
        assert mobile.locator('.payroll-print-report [data-report-section="deductions"] tbody tr').count()==1
        assert mobile.locator('.payroll-print-report [data-report-section="deductions"] tfoot').inner_text().endswith("4,555.83")
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.screenshot(path=str(OUT / "mobile_official_payroll_report.png"),full_page=True)
        mobile.set_viewport_size({"width":1440,"height":1000})
        sheets.first.screenshot(path=str(OUT / "official_payroll_earnings.png"))
        sheets.nth(1).screenshot(path=str(OUT / "official_payroll_deductions.png"))
        mobile.emulate_media(media="print")
        assert mobile.locator(".payroll-workspace").is_hidden()
        assert sheets.first.is_visible()
        assert sheets.evaluate_all("els=>els.every(sheet=>{const body=sheet.querySelector('.payroll-report-content'); return body.querySelector('table').getBoundingClientRect().bottom<=body.getBoundingClientRect().bottom+2})")
        official_pdf=OUT / "official_payroll_synthetic.pdf"
        mobile.pdf(path=str(official_pdf),prefer_css_page_size=True,print_background=True)
        report=PdfReader(str(official_pdf))
        assert len(report.pages)==sheets.count(), (len(report.pages),sheets.count())
        assert report.pages[0].extract_text().count("5,500.00")>=2
        assert report.pages[1].extract_text().count("4,555.83")>=2
        for printed in report.pages:
            assert abs(float(printed.mediabox.width)-841.89)<1
            assert abs(float(printed.mediabox.height)-595.28)<1
            content=printed.extract_text()
            assert "ALOSTOOL.COM.SA" in content and "FIN-PY-01" in content, content[-500:]
        mobile.emulate_media(media="screen")
        # Many long synthetic names: verify measured continuation pages and totals only once per section.
        mobile.get_by_role("button", name="إخفاء المعاينة الرسمية", exact=True).click()
        original_policy_month=json.loads(json.dumps(cloud_record["state"]["months"]["2027-03"]))
        synthetic={**cloud_record["state"]["months"]["2027-03"]}
        synthetic["employees"]=[{**saved,"id":f"REPORT-{i:03}","name":f"موظف تجريبي لقياس التقرير الطويل رقم {i} "*3} for i in range(35)]
        synthetic["allocations"]=[]
        synthetic["rosterSources"]=[]
        synthetic["rosterReview"]=[]
        synthetic.pop("advanceDeductions",None)
        mobile.get_by_label("استيراد مسير أو نسخة احتياط",exact=True).set_input_files({"name":"synthetic-report.json","mimeType":"application/json","buffer":json.dumps({"version":1,"data":synthetic},ensure_ascii=False).encode()})
        mobile.get_by_text("تم استيراد نسخة العمل. راجع التنبيهات قبل تصدير التقارير.",exact=True).wait_for()
        mobile.locator(".payroll-grid-row").nth(34).wait_for()
        mobile.get_by_label("محتوى التقرير الرسمي",exact=True).select_option("payroll")
        mobile.get_by_role("button",name="معاينة أوراق الشركة",exact=True).click(timeout=15000)
        assert mobile.locator('.payroll-print-report [data-report-section="deductions"] tbody tr').count()==35
        assert mobile.locator('.payroll-print-report [data-report-section="deductions"] tfoot').count()==1
        assert mobile.locator('.payroll-print-report [data-report-section="deductions"]').count()>1
        assert mobile.locator('.payroll-print-report .payroll-report-sheet').evaluate_all("els=>els.every(sheet=>{const body=sheet.querySelector('.payroll-report-content');return body.querySelector('table').getBoundingClientRect().bottom<=body.getBoundingClientRect().bottom+2})")
        mobile.emulate_media(media="print")
        long_pdf=OUT / "official_payroll_long_synthetic.pdf"
        mobile.pdf(path=str(long_pdf),prefer_css_page_size=True,print_background=True)
        assert len(PdfReader(str(long_pdf)).pages)==mobile.locator('.payroll-print-report .payroll-report-sheet').count()
        mobile.emulate_media(media="screen")
        mobile.set_viewport_size({"width":390,"height":844})
        print("PASS automatic insurance, deductions, reload and official multi-page landscape A4 reports with repeated letterhead",flush=True)


        # Dated company policies: scheduled points, frozen snapshots, explicit preview/application and day exceptions.
        mobile.get_by_role("button",name="إخفاء المعاينة الرسمية",exact=True).click()
        original_policy_month.pop("advanceDeductions",None)
        mobile.get_by_label("استيراد مسير أو نسخة احتياط",exact=True).set_input_files({"name":"restore-policy-sample.json","mimeType":"application/json","buffer":json.dumps({"version":1,"data":original_policy_month},ensure_ascii=False).encode()})
        mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"]').wait_for()
        expect(mobile.locator(".payroll-grid-row")).to_have_count(1)
        mobile.get_by_role("button",name="سجل الموظفين",exact=True).click()
        mobile.get_by_text("بيانات مؤرخة — TEST-01",exact=True).click()
        mobile.get_by_label("سريان بيانات TEST-01",exact=True).fill("2027-05")
        mobile.get_by_label("انتهاء TEST-01",exact=True).fill("2027-12-31")
        mobile.get_by_label("طريقة التأمينات TEST-01",exact=True).select_option("percentage")
        mobile.get_by_label("الأجر الخاضع للاشتراك TEST-01",exact=True).fill("5000")
        mobile.get_by_label("حصة الموظف % TEST-01",exact=True).fill("9.75")
        mobile.get_by_label("حصة الشركة % TEST-01",exact=True).fill("11.75")
        mobile.get_by_label("سبب تغيير TEST-01",exact=True).fill("استمرار العمل وإعداد الاشتراك للأشهر الجديدة")
        mobile.get_by_role("button",name="حفظ بيانات مؤرخة TEST-01",exact=True).click()
        mobile.get_by_role("button",name="السياسات",exact=True).click()
        mobile.get_by_label("شهر سريان السياسة",exact=True).fill("2027-05")
        mobile.get_by_label("أيام الغياب في السياسة",exact=True).fill("26")
        mobile.get_by_label("إقامة ورخص غير السعودي في السياسة",exact=True).fill("900")
        mobile.get_by_label("سبب حفظ السياسة",exact=True).fill("سياسة تكلفة للأشهر الجديدة")
        mobile.get_by_role("button",name="حفظ السياسة المؤرخة",exact=True).click()
        expect(mobile.get_by_label("أيام احتساب الغياب",exact=True)).to_have_value("30")
        mobile.get_by_label("شهر المسير",exact=True).fill("2027-05")
        mobile.get_by_role("button",name="المسير",exact=True).click()
        expect(mobile.locator(".payroll-grid-row")).to_have_count(0)
        mobile.get_by_label("شهر المسير",exact=True).fill("2027-07")
        expect(mobile.get_by_label("أيام احتساب الغياب",exact=True)).to_have_value("26")
        mobile.get_by_label("أيام الغياب TEST-01",exact=True).fill("2")
        row=mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"]')
        assert row.locator('[data-payroll-key="residency"]').inner_text()=="900.00"
        assert row.locator('[data-payroll-key="absenceDeduction"]').inner_text()=="423.08"
        assert row.locator('[data-payroll-key="net"]').inner_text()=="4,589.42"
        assert row.locator('[data-payroll-key="companyCost"]').inner_text()=="6,914.42"
        mobile.get_by_role("button",name="السياسات",exact=True).click()
        mobile.get_by_role("button",name="تحرير سياسة 2027-05",exact=True).click()
        mobile.get_by_label("أيام الغياب في السياسة",exact=True).fill("30")
        mobile.get_by_label("إقامة ورخص غير السعودي في السياسة",exact=True).fill("1000")
        mobile.get_by_label("سبب حفظ السياسة",exact=True).fill("تصحيح سياسة التكلفة المرجعية")
        mobile.get_by_role("button",name="حفظ السياسة المؤرخة",exact=True).click()
        expect(mobile.get_by_label("أيام احتساب الغياب",exact=True)).to_have_value("26")
        mobile.get_by_label("سبب تطبيق السياسة على المسير",exact=True).fill("تطبيق التصحيح بعد مراجعة الفروق")
        mobile.get_by_role("button",name="معاينة أثر السياسة على المسير",exact=True).click()
        assert mobile.locator('[data-policy-total="cost"] td').last.inner_text()=="156.41"
        assert mobile.locator('[data-policy-total="net"] td').last.inner_text()=="56.41"
        assert mobile.locator(".payroll-policy-preview-table").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        mobile.screenshot(path=str(OUT / "mobile_cost_policy_preview.png"),full_page=True)
        assert mobile.locator(".payroll-policy-actions").evaluate("el=>el.getBoundingClientRect().top>=document.querySelector('.payroll-policy-preview-table').getBoundingClientRect().bottom")
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.get_by_role("button",name="إلغاء المعاينة",exact=True).click()
        expect(mobile.get_by_label("أيام احتساب الغياب",exact=True)).to_have_value("26")
        mobile.get_by_role("button",name="معاينة أثر السياسة على المسير",exact=True).click()
        mobile.get_by_role("button",name="تأكيد تطبيق السياسة على هذا الشهر",exact=True).click()
        expect(mobile.get_by_label("أيام احتساب الغياب",exact=True)).to_have_value("30")
        mobile.get_by_role("button",name="المسير",exact=True).click()
        row=mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"]')
        assert row.locator('[data-payroll-key="residency"]').inner_text()=="1,000.00"
        assert row.locator('[data-payroll-key="net"]').inner_text()=="4,645.83"
        for _ in range(100):
            persisted=cloud_record["state"]["months"].get("2027-07",{})
            if persisted.get("costPolicy",{}).get("nonSaudiResidencyCost")=="1000.00" and persisted.get("daysInPeriod")=="30":break
            mobile.wait_for_timeout(100)
        else:raise AssertionError("Applied policy was not saved before the import-protection test")
        blocked_policy_import=json.loads(json.dumps(cloud_record["state"]["months"]["2027-07"]))
        for key in ["costPolicy","policyChangeReason","policyOverrideReason","advanceDeductions"]:blocked_policy_import.pop(key,None)
        mobile.get_by_label("استيراد مسير أو نسخة احتياط",exact=True).set_input_files({"name":"old-policy-month.json","mimeType":"application/json","buffer":json.dumps({"version":1,"data":blocked_policy_import},ensure_ascii=False).encode()})
        expect(mobile.locator(".payroll-notice")).to_have_text("لا تحذف تاريخ السياسات أو نسخة سياسة شهر محفوظ باستيراد نسخة قديمة؛ استخدم تطبيق السياسة بسبب ومعاينة.")
        expect(mobile.get_by_label("أيام احتساب الغياب",exact=True)).to_have_value("30")
        assert mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"] [data-payroll-key="residency"]').inner_text()=="1,000.00"
        mobile.get_by_label("أيام احتساب الغياب",exact=True).fill("26")
        assert not mobile.get_by_role("button",name="طباعة التقرير الرسمي / PDF",exact=True).is_enabled()
        mobile.get_by_label("سبب استثناء أيام الاحتساب",exact=True).fill("اعتماد أساس ستة وعشرين يومًا لهذا الشهر")
        expect(mobile.get_by_role("button",name="طباعة التقرير الرسمي / PDF",exact=True)).to_be_enabled(timeout=15000)
        for _ in range(100):
            current=cloud_record["state"]["months"].get("2027-07",{})
            if current.get("costPolicy",{}).get("nonSaudiResidencyCost")=="1000.00" and current.get("policyOverrideReason") and cloud_record["state"].get("costPolicies",[{}])[0].get("nonSaudiResidencyCost")=="1000.00":break
            mobile.wait_for_timeout(100)
        else:raise AssertionError("Policy source and reasons did not persist")
        mobile.reload(wait_until="domcontentloaded")
        mobile.get_by_role("heading",name="مسير الرواتب ومراكز التكلفة").wait_for()
        expect(mobile.get_by_label("أيام احتساب الغياب",exact=True)).to_have_value("26")
        assert mobile.get_by_label("سبب استثناء أيام الاحتساب",exact=True).input_value()
        mobile.get_by_label("سبب إقفال المسير أو إعادة فتحه",exact=True).fill("مراجعة السياسة والاستثناء")
        mobile.get_by_role("button",name="إقفال مسير الشهر",exact=True).click()
        mobile.get_by_text("أُقفل الشهر وحُفظت نسخته على الخادم.",exact=True).wait_for()
        mobile.get_by_role("button",name="السياسات",exact=True).click()
        assert not mobile.get_by_role("button",name="معاينة أثر السياسة على المسير",exact=True).is_enabled()
        mobile.screenshot(path=str(OUT / "mobile_cost_policy_history.png"),full_page=True)
        mobile.get_by_label("محتوى التقرير الرسمي",exact=True).select_option("payroll")
        mobile.get_by_role("button",name="معاينة أوراق الشركة",exact=True).click(timeout=15000)
        heading=mobile.locator(".payroll-print-report .payroll-report-heading").first
        assert "2027-05" in heading.inner_text() and "1,000.00" in heading.inner_text() and "أيام السياسة: 30" in heading.inner_text()
        mobile.set_viewport_size({"width":1440,"height":1000})
        mobile.locator(".payroll-print-report .payroll-report-sheet").nth(1).screenshot(path=str(OUT / "official_cost_policy_deductions.png"))
        mobile.emulate_media(media="print")
        policy_pdf=OUT / "official_policy_synthetic.pdf"
        mobile.pdf(path=str(policy_pdf),prefer_css_page_size=True,print_background=True)
        policy_pages=PdfReader(str(policy_pdf)).pages
        assert len(policy_pages)==3
        assert all("2027-05" in page.extract_text() and "1,000.00" in page.extract_text() for page in policy_pages)
        mobile.emulate_media(media="screen")
        mobile.get_by_role("button",name="إخفاء المعاينة الرسمية",exact=True).click()
        mobile.get_by_label("شهر سريان السياسة",exact=True).fill("2027-08")
        mobile.get_by_label("أيام الغياب في السياسة",exact=True).fill("30")
        mobile.get_by_label("إقامة ورخص غير السعودي في السياسة",exact=True).fill("950")
        mobile.get_by_label("سبب حفظ السياسة",exact=True).fill("سياسة جديدة لفترة لاحقة")
        mobile.get_by_role("button",name="حفظ السياسة المؤرخة",exact=True).click()
        mobile.get_by_label("شهر المسير",exact=True).fill("2027-08")
        mobile.get_by_role("button",name="المسير",exact=True).click()
        assert mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"] [data-payroll-key="residency"]').inner_text()=="950.00"
        mobile.get_by_label("شهر المسير",exact=True).fill("2027-03")
        assert mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"] [data-payroll-key="net"]').inner_text()=="4,555.83"
        assert mobile.locator('.payroll-grid-row[data-employee-id="TEST-01"] [data-payroll-key="residency"]').inner_text()=="862.50"
        mobile.get_by_label("شهر المسير",exact=True).fill("2027-04")
        expect(mobile.locator("[data-period-status]")).to_have_text("مقفل")
        mobile.set_viewport_size({"width":390,"height":844})
        print("PASS dated cost policies, frozen month sources, explicit financial preview, reasoned day overrides, reload and policy-aware PDF",flush=True)


        # Read-only comparison fixtures preserve all earlier audit, policy and loan records.
        mobile.get_by_label("شهر المسير",exact=True).fill("2027-03")
        for _ in range(100):
            if cloud_record["state"]["lastMonth"]=="2027-03" and "2027-08" in cloud_record["state"]["months"]:break
            mobile.wait_for_timeout(100)
        else:raise AssertionError("Existing policy months were not saved before comparison setup")
        # Create the synthetic months through a complete register import, not inferred roster defaults.
        comparison_register=json.loads(json.dumps(cloud_record["state"]))
        def comparison_employee(**changes):
            row={"id":"COMPARE-1","name":"موظف مقارنة","jobTitle":"فني","department":"D","project":"P","nationality":"non-saudi","basic":"3000","housing":"1000","transport":"0","otherAllowance":"0","overtime":"0","employeeInsurance":"0","employerInsurance":"0","absenceDays":"1","advances":"0","penalties":"0","otherDeduction":"0","medical":"0","airfare":"0","eosAccrual":"0","leaveAccrual":"0"}
            row.update(changes);return row
        old_staff=comparison_employee(id="COMPARE-OLD",name="صف سابق",basic="2000",housing="0",absenceDays="0",nationality="saudi",department="OLD")
        new_staff=comparison_employee(id="COMPARE-NEW",name="صف حالي",basic="1000",housing="0",absenceDays="0",nationality="saudi",department="NEW")
        changed_staff=comparison_employee(basic="3300",overtime="100",employeeInsurance="100",employerInsurance="80",absenceDays="2",advances="50",penalties="10",otherDeduction="5",medical="50",airfare="30",eosAccrual="20",leaveAccrual="10")
        def comparison_month(period,people):return {"month":period,"daysInPeriod":"30","residencyPolicy":"nationality-monthly","employees":people,"allocations":[],"residencyExpenses":[]}
        comparison_register["months"]["2028-01"]=comparison_month("2028-01",[comparison_employee(),old_staff])
        comparison_register["months"]["2028-02"]=comparison_month("2028-02",[changed_staff,new_staff])
        comparison_register["months"]["2028-02"]["advanceDeductions"]=[{"advanceId":"COMPARE-LOAN","employeeId":"COMPARE-1","amount":"100"}]
        comparison_register["months"]["2028-04"]=comparison_month("2028-04",[comparison_employee()])
        comparison_register["months"]["2028-05"]=comparison_month("2028-05",[])
        comparison_register["roster"].extend({"active":True,"employee":row} for row in [comparison_employee(),old_staff,new_staff])
        comparison_register.setdefault("advances",[]).append({"id":"COMPARE-LOAN","employeeId":"COMPARE-1","reference":"COMPARE-L1","issueDate":"2028-01-01","startMonth":"2028-02","amount":"100","installment":"100","status":"active","kind":"advance"})
        comparison_register["lastMonth"]="2028-02"
        mobile.get_by_label("استيراد مسير أو نسخة احتياط",exact=True).set_input_files({"name":"comparison-register.json","mimeType":"application/json","buffer":json.dumps(comparison_register,ensure_ascii=False).encode()})
        mobile.get_by_text("استعيد سجل الموظفين والمسيرات الشهرية.",exact=True).wait_for()
        for _ in range(100):
            if cloud_record["state"]["lastMonth"]=="2028-02" and len(cloud_record["state"]["months"]["2028-02"]["employees"])==2:break
            mobile.wait_for_timeout(100)
        else:raise AssertionError("Comparison fixtures were not saved")
        comparison_before=json.dumps(cloud_record["state"],sort_keys=True)
        comparison_version=cloud_record["version"]
        mobile.get_by_role("button",name="المقارنة",exact=True).click()
        expect(mobile.get_by_label("شهر المقارنة",exact=True)).to_have_value("2028-01")
        expect(mobile.locator(".payroll-comparison-people tbody tr")).to_have_count(3)
        def comparison_number(text):return float(text.replace(",","").translate({0x061c:None,0x200e:None,0x200f:None,0x2212:"-"}))
        assert comparison_number(mobile.locator('[data-comparison-total="net"] td').last.inner_text())==-1018.34
        assert comparison_number(mobile.locator('[data-comparison-total="cost"] td').last.inner_text())==-563.34
        assert comparison_number(mobile.locator('[data-comparison-bridge="manualAdvances"] td').first.inner_text())==-50
        assert comparison_number(mobile.locator('[data-comparison-bridge="managedAdvances"] td').first.inner_text())==-100
        mobile.get_by_label("بحث في المقارنة",exact=True).fill("COMPARE-1")
        expect(mobile.locator(".payroll-comparison-people tbody tr")).to_have_count(1)
        with mobile.expect_download() as comparison_download:
            mobile.get_by_role("button",name="تصدير فروق الموظفين CSV",exact=True).click()
        comparison_csv_path=OUT / "payroll_comparison_people.csv"
        comparison_download.value.save_as(comparison_csv_path)
        with comparison_csv_path.open(encoding="utf-8-sig",newline="") as handle:
            comparison_rows=list(csv_reader.DictReader(handle))
        assert len(comparison_rows)==3
        assert round(sum(float(row["فرق الصافي"]) for row in comparison_rows),2)==-1018.34
        assert round(sum(float(row["فرق التكلفة"]) for row in comparison_rows),2)==-563.34
        mobile.get_by_role("button",name="تفصيل فروق COMPARE-1",exact=True).click()
        assert mobile.locator(".payroll-comparison-details").is_visible()
        mobile.get_by_role("button",name="إغلاق التفصيل",exact=True).click()
        mobile.get_by_label("بحث في المقارنة",exact=True).fill("")
        mobile.screenshot(path=str(OUT / "mobile_payroll_comparison.png"),full_page=True)
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.get_by_role("button",name="معاينة المقارنة على أوراق الشركة",exact=True).click()
        expect(mobile.get_by_role("button",name="طباعة التقرير الرسمي / PDF",exact=True)).to_be_enabled(timeout=15000)
        comparison_sheets=mobile.locator(".payroll-print-report .payroll-report-sheet")
        assert comparison_sheets.count()>=4
        assert mobile.locator('.payroll-print-report [data-report-section="comparison-employees"] tbody tr').count()==3
        mobile.set_viewport_size({"width":1440,"height":1000})
        mobile.locator('.payroll-print-report [data-report-section="comparison-bridge"]').first.screenshot(path=str(OUT / "official_payroll_comparison_bridge.png"))
        mobile.emulate_media(media="print")
        comparison_pdf=OUT / "official_comparison_synthetic.pdf"
        mobile.pdf(path=str(comparison_pdf),prefer_css_page_size=True,print_background=True)
        comparison_pages=PdfReader(str(comparison_pdf)).pages
        assert len(comparison_pages)==comparison_sheets.count()
        assert all("2028-02" in page.extract_text() and "2028-01" in page.extract_text() and "ALOSTOOL.COM.SA" in page.extract_text() for page in comparison_pages)
        mobile.emulate_media(media="screen")
        mobile.get_by_role("button",name="إخفاء المعاينة الرسمية",exact=True).click()
        mobile.wait_for_timeout(700)
        assert json.dumps(cloud_record["state"],sort_keys=True)==comparison_before
        assert cloud_record["version"]==comparison_version
        mobile.get_by_label("شهر المسير",exact=True).fill("2028-04")
        expect(mobile.get_by_label("شهر المقارنة",exact=True)).to_have_value("2028-03")
        expect(mobile.get_by_role("button",name="تصدير فروق الموظفين CSV",exact=True)).to_be_disabled()
        assert mobile.get_by_text("لا يوجد مسير محفوظ للشهر المرجعي. اختر شهرًا موجودًا؛ لن تُفترض قيم صفرية لبيانات مفقودة.",exact=True).is_visible()
        assert "2028-03" not in cloud_record["state"]["months"]
        mobile.get_by_label("شهر المقارنة",exact=True).select_option("2028-01")
        expect(mobile.get_by_role("button",name="تصدير فروق الموظفين CSV",exact=True)).to_be_enabled()
        mobile.get_by_label("شهر المسير",exact=True).fill("2028-05")
        expect(mobile.get_by_label("شهر المقارنة",exact=True)).to_have_value("2028-04")
        expect(mobile.locator('.payroll-comparison-stats strong').nth(2)).to_have_text("1")
        expect(mobile.get_by_role("button",name="تصدير فروق الموظفين CSV",exact=True)).to_be_enabled()
        mobile.get_by_role("button",name="معاينة المقارنة على أوراق الشركة",exact=True).click()
        expect(mobile.get_by_role("button",name="طباعة التقرير الرسمي / PDF",exact=True)).to_be_enabled(timeout=15000)
        mobile.emulate_media(media="print")
        empty_comparison_pdf=OUT / "official_comparison_empty_current_synthetic.pdf"
        mobile.pdf(path=str(empty_comparison_pdf),prefer_css_page_size=True,print_background=True)
        empty_comparison_pages=PdfReader(str(empty_comparison_pdf)).pages
        assert len(empty_comparison_pages)==mobile.locator(".payroll-print-report .payroll-report-sheet").count()
        assert all("2028-05" in page.extract_text() and "2028-04" in page.extract_text() for page in empty_comparison_pages)
        mobile.emulate_media(media="screen")
        mobile.set_viewport_size({"width":390,"height":844})
        print("PASS read-only monthly comparison, exact membership/component bridges, unfiltered CSV/PDF, missing baseline and empty-current reports",flush=True)


        # Review diagnostics are read-only; advisories do not become policy rules.
        mobile.get_by_label("شهر المسير",exact=True).fill("2028-02")
        mobile.get_by_role("button",name="المراجعة",exact=True).click()
        expect(mobile.locator('[data-review-count="blocking"]')).to_have_text("0")
        expect(mobile.locator('[data-review-count="advisory"]')).to_have_text("1")
        expect(mobile.get_by_role("button",name="إقفال مسير الشهر",exact=True)).to_be_enabled()
        for _ in range(100):
            if cloud_record["state"]["lastMonth"]=="2028-02":break
            mobile.wait_for_timeout(100)
        else:raise AssertionError("Review source month not saved")
        review_before=json.dumps(cloud_record["state"],sort_keys=True)
        review_version=cloud_record["version"]
        mobile.get_by_label("نوع ملاحظات المسير",exact=True).select_option("blocking")
        expect(mobile.locator('[data-review-finding]')).to_have_count(0)
        with mobile.expect_download() as review_download:
            mobile.get_by_role("button",name="تصدير ملاحظات المسير CSV",exact=True).click()
        review_csv_path=OUT / "payroll_review_findings.csv"
        review_download.value.save_as(review_csv_path)
        with review_csv_path.open(encoding="utf-8-sig",newline="") as handle:review_rows=list(csv_reader.DictReader(handle))
        assert len(review_rows)==1 and review_rows[0]["الرقم الوظيفي"]=="COMPARE-1"
        assert review_rows[0]["النوع"]=="مراجعة استرشادية"
        mobile.get_by_label("نوع ملاحظات المسير",exact=True).select_option("all")
        mobile.screenshot(path=str(OUT / "mobile_payroll_review.png"),full_page=True)
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        mobile.get_by_role("button",name="معاينة تقرير المراجعة على أوراق الشركة",exact=True).click()
        expect(mobile.get_by_role("button",name="طباعة التقرير الرسمي / PDF",exact=True)).to_be_enabled(timeout=15000)
        mobile.set_viewport_size({"width":1440,"height":1000})
        mobile.locator('.payroll-print-report [data-report-section="review-findings"]').first.screenshot(path=str(OUT / "official_payroll_review_findings.png"))
        mobile.emulate_media(media="print")
        review_pdf=OUT / "official_review_synthetic.pdf"
        mobile.pdf(path=str(review_pdf),prefer_css_page_size=True,print_background=True)
        review_pages=PdfReader(str(review_pdf)).pages
        assert len(review_pages)==mobile.locator(".payroll-print-report .payroll-report-sheet").count()==2
        assert all("2028-02" in page.extract_text() and "ALOSTOOL.COM.SA" in page.extract_text() for page in review_pages)
        mobile.emulate_media(media="screen")
        mobile.get_by_role("button",name="إخفاء المعاينة الرسمية",exact=True).click()
        mobile.wait_for_timeout(700)
        assert json.dumps(cloud_record["state"],sort_keys=True)==review_before
        assert cloud_record["version"]==review_version
        mobile.locator('[data-review-finding="mixed-advances:COMPARE-1"]').get_by_role("button",name="فتح موضع المراجعة",exact=True).click()
        expect(mobile.get_by_label("البحث في موظفي المسير",exact=True)).to_have_value("COMPARE-1")
        mobile.get_by_role("button",name="تعديل الموظف COMPARE-1",exact=True).click()
        mobile.get_by_role("button",name="المراجعة",exact=True).click()
        expect(mobile.get_by_role("button",name="تصدير ملاحظات المسير CSV",exact=True)).to_be_disabled()
        expect(mobile.get_by_role("button",name="طباعة التقرير الرسمي / PDF",exact=True)).to_be_disabled()
        mobile.get_by_role("button",name="المسير",exact=True).click()
        mobile.get_by_role("button",name="إلغاء التعديل",exact=True).click()
        mobile.get_by_label("شهر المسير",exact=True).fill("2028-05")
        mobile.get_by_role("button",name="المراجعة",exact=True).click()
        expect(mobile.locator('[data-review-count="blocking"]')).to_have_text("1")
        expect(mobile.get_by_role("button",name="إقفال مسير الشهر",exact=True)).to_be_disabled()
        mobile.get_by_label("محتوى التقرير الرسمي",exact=True).select_option("payroll")
        expect(mobile.get_by_role("button",name="طباعة التقرير الرسمي / PDF",exact=True)).to_be_disabled()
        mobile.get_by_role("button",name="معاينة تقرير المراجعة على أوراق الشركة",exact=True).click()
        expect(mobile.get_by_role("button",name="طباعة التقرير الرسمي / PDF",exact=True)).to_be_enabled(timeout=15000)
        mobile.emulate_media(media="print")
        blocked_review_pdf=OUT / "official_review_empty_synthetic.pdf"
        mobile.pdf(path=str(blocked_review_pdf),prefer_css_page_size=True,print_background=True)
        blocked_review_pages=PdfReader(str(blocked_review_pdf)).pages
        assert len(blocked_review_pages)==mobile.locator(".payroll-print-report .payroll-report-sheet").count()==2
        assert all("2028-05" in page.extract_text() for page in blocked_review_pages)
        mobile.emulate_media(media="screen")
        mobile.set_viewport_size({"width":390,"height":844})
        print("PASS payroll review diagnostics, advisory/close distinction, unfiltered CSV/PDF, unchanged cloud state, row navigation, edit guard and diagnostic print with blockers",flush=True)

        response = mobile.goto(BASE + "/workflows", wait_until="domcontentloaded", timeout=45000)
        assert response is not None and response.status < 400
        mobile.get_by_role("heading", name="ابدأ من النموذج المناسب").wait_for(timeout=20000)
        assert mobile.get_by_role("link", name="فتح مكتبة النماذج").is_visible()
        assert mobile.get_by_role("button", name="بدء المرحلة في المحاكاة").count() == 0
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
        print("PASS retired workflow URL points to standalone forms", flush=True)
        paths = [
            "subcontractor-certificate",
            "project-cost-variance",
            "boq-quantity-survey",
            "client-interim-certificate",
            "change-order-evaluation",
            "supplier-three-way-match",
            "stock-count-adjustment",
            "equipment-daily-log",
            "leave-request",
            "administrative-decision",
            "debit-credit-note",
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
                # Focused mobile row editor must preserve the table and A4 output.
                primary_table = mobile.locator(".smart-editor .smart-table").first
                primary_table.get_by_role("button", name="تحرير بند واحد").click()
                assert mobile.locator(".smart-editor .form-table").first.locator("tbody tr").count() == 1
                assert primary_table.locator(".smart-row-stepper select").input_value() == "0"
                primary_table.get_by_role("button", name="البند التالي").click()
                assert primary_table.locator(".smart-row-stepper select").input_value() == "1"
                primary_table.get_by_role("button", name="البند السابق").click()
                assert primary_table.locator(".smart-row-stepper select").input_value() == "0"
                primary_table.get_by_role("button", name="نسخ البند 1").click()
                assert primary_table.locator(".smart-row-stepper select option").count() == 3
                assert primary_table.locator(".smart-row-stepper select").input_value() == "1"
                assert mobile.locator(".smart-editor .form-table").first.locator("tbody tr input").nth(6).input_value() == "2000"
                primary_table.get_by_role("button", name="حذف البند 2").click()
                assert primary_table.locator(".smart-row-stepper select option").count() == 2
                primary_table.get_by_role("button", name="عرض جميع البنود").click()
                assert mobile.locator(".smart-editor .form-table").first.locator("tbody tr").count() == 2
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
                print("PDF start: page count", mobile.locator("[data-pdf-page]").count(), flush=True)
                try:
                    with mobile.expect_download(timeout=55000) as pdf_info:
                        mobile.get_by_role("button", name="تنزيل PDF لاستكماله إلكترونيًا").click()
                except Exception:
                    print("PDF UI alerts:", mobile.locator('[role="alert"]').all_text_contents(), flush=True)
                    print("PDF button state:", mobile.get_by_role("button", name="تنزيل PDF لاستكماله إلكترونيًا").count(), flush=True)
                    print("PDF browser console errors:", repr(console_errors[-20:]), flush=True)
                    print("PDF HTTP failures:", repr(bad_responses[-15:]), flush=True)
                    mobile.screenshot(path=str(OUT / "pdf_export_failure.png"), full_page=True)
                    raise
                pdf_path = OUT / "subcontractor_export.pdf"
                pdf_info.value.save_as(pdf_path)
                assert_a4_pdf(pdf_path)
                # Real Chromium keyboard navigation, skipping the read-only subtotal.
                first_table = mobile.locator(".smart-editor .form-table").first
                first_table.locator('input[data-table-row="0"][data-table-col="0"]').press("Enter")
                mobile.wait_for_function("""() =>
                    document.activeElement?.getAttribute('data-table-row') === '0' &&
                    document.activeElement?.getAttribute('data-table-col') === '1'
                """, timeout=5000)
                first_table.locator('input[data-table-row="0"][data-table-col="5"]').press("Tab")
                mobile.wait_for_function("""() =>
                    document.activeElement?.getAttribute('data-table-row') === '0' &&
                    document.activeElement?.getAttribute('data-table-col') === '7'
                """, timeout=5000)
                first_table.locator('input[data-table-row="0"][data-table-col="7"]').press("Tab")
                mobile.wait_for_function("""() =>
                    document.activeElement?.getAttribute('data-table-row') === '1' &&
                    document.activeElement?.getAttribute('data-table-col') === '0'
                """, timeout=5000)
                # Simulate the native browser paste event with a real TSV clipboard payload.
                direct_paste = "حفر جديد\tم³\t١٠٠\t٠\t٢٥\t٥\nنقل إضافي\tم³\t10\t0\t2\t3"
                accepted = first_table.locator('input[data-table-row="0"][data-table-col="0"]').evaluate("""(input, data) => {
                    const clipboard = new DataTransfer();
                    clipboard.setData('text/plain', data);
                    const event = new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true });
                    input.dispatchEvent(event);
                    return event.defaultPrevented;
                }""", direct_paste)
                assert accepted, "Clipboard multi-row paste was not recognized"
                mobile.get_by_label("معاينة بنود Excel قبل الإضافة").wait_for(state="visible", timeout=10000)
                # Before confirmation nothing from clipboard may overwrite the table.
                assert first_table.locator('input[data-table-row="0"][data-table-col="6"]').input_value() == "2000"
                assert mobile.get_by_text("125", exact=True).count() >= 1
                mobile.get_by_role("button", name="تأكيد تحديث الخلايا").click()
                mobile.wait_for_function("""() =>
                    document.querySelector('.smart-editor .form-table input[data-table-row="0"][data-table-col="6"]')?.value === '125'
                """, timeout=10000)
                assert first_table.locator('input[data-table-row="1"][data-table-col="6"]').input_value() == "6"
                # Append a new row with reordered headings; do not overwrite existing rows.
                primary_table.get_by_role("button", name="لصق بنود من Excel").click()
                header = "الوحدة\tالبند / وصف العمل\tسعر الوحدة (ر.س)\tالكمية التراكمية الموثقة\tالكمية السابقة الموثقة\tكمية العقد"
                new_line = "م³\tنقل جديد\t5\t10\t0\t100"
                mobile.get_by_role("textbox", name="بيانات البنود المنسوخة من Excel").fill("حفر إضافي\tم³\t100\t0\t25\t-5")
                mobile.get_by_text("توجد قيمة سالبة", exact=False).wait_for(timeout=10000)
                assert first_table.locator("tbody tr").count() == 2, "Preview must not commit rows"
                mobile.get_by_role("textbox", name="بيانات البنود المنسوخة من Excel").fill(header + "\n" + new_line)
                assert mobile.get_by_text("تم التعرف على عناوين أعمدة Excel", exact=False).count() >= 1
                assert first_table.locator("tbody tr").count() == 2
                mobile.get_by_role("button", name="تأكيد إضافة البنود").click()
                mobile.wait_for_function("""() =>
                    document.querySelector('.smart-editor .form-table input[data-table-row="2"][data-table-col="6"]')?.value === '50'
                """, timeout=10000)
                assert first_table.locator("tbody tr").count() == 3
                mobile.screenshot(path=str(OUT / "mobile_excel_paste.png"), full_page=True)
                print("PASS mobile keyboard and Excel TSV paste", flush=True)
            elif form_id == "project-cost-variance":
                mobile.screenshot(path=str(OUT / "mobile_cost_variance.png"), full_page=True)
            elif form_id == "leave-request":
                mobile.screenshot(path=str(OUT / "mobile_hr.png"), full_page=True)
            elif form_id == "debit-credit-note":
                mobile.locator(".smart-editor details").evaluate_all("(nodes) => nodes.forEach(n => n.open = true)")
                line = mobile.locator(".smart-editor .form-table tbody tr").first
                amount = line.locator("input").nth(3)
                assert amount.get_attribute("readonly") is None, "Value-only credit note must permit manual amount"
                line.locator("input").first.fill("فرق سعر بعد الفاتورة")
                amount.fill("600")
                mobile.wait_for_function("""() =>
                    Array.from(document.querySelectorAll('.smart-summary-values strong'))
                      .some(node => node.textContent?.includes('600'))
                """, timeout=10000)
                mobile.locator('.smart-editor [data-field="note_vat_rate"]').fill("15")
                mobile.wait_for_function("""() =>
                    Array.from(document.querySelectorAll('.smart-summary-values strong'))
                      .some(node => node.textContent?.includes('690'))
                """, timeout=10000)
                # Adding both quantity and price replaces manual value with a
                # live computed value rather than preserving the stale 600.
                line.locator("input").nth(1).fill("2")
                line.locator("input").nth(2).fill("100")
                assert amount.get_attribute("readonly") is not None
                mobile.wait_for_function("""() =>
                    document.querySelector('.smart-editor .form-table tbody tr input[data-table-col="3"]')?.value === '200'
                """, timeout=10000)
                mobile.screenshot(path=str(OUT / "mobile_credit_note_integrity.png"), full_page=True)
            if form_id in {"client-interim-certificate", "change-order-evaluation", "supplier-three-way-match", "stock-count-adjustment"}:
                mobile.locator(".smart-editor details").evaluate_all("(nodes) => nodes.forEach(n => n.open = true)")
                assert mobile.locator(".smart-editor .form-table").count() >= 1
                if form_id in {"client-interim-certificate", "supplier-three-way-match"}:
                    assert mobile.get_by_role("button", name="استيراد مرجع للمقارنة").is_visible()
                with mobile.expect_download(timeout=60000) as control_pdf:
                    mobile.get_by_role("button", name="تنزيل PDF لاستكماله إلكترونيًا").click()
                target = OUT / (form_id + "_draft.pdf")
                control_pdf.value.save_as(target)
                assert_a4_pdf(target)
                with mobile.expect_download(timeout=20000) as control_xlsx:
                    mobile.get_by_role("button", name="تنزيل Excel للبنود").click()
                xlsx_target = OUT / (form_id + "_items.xlsx")
                control_xlsx.value.save_as(xlsx_target)
                with zipfile.ZipFile(xlsx_target) as workbook:
                    assert workbook.testzip() is None
            print("PASS mobile", form_id, flush=True)
        desktop = browser.new_page(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        desktop.on("pageerror", lambda err: errors.append(str(err)))
        desktop.goto(BASE, wait_until="domcontentloaded", timeout=45000)
        desktop.locator(".catalog-overview").first.wait_for(timeout=15000)
        desktop.screenshot(path=str(OUT / "desktop_professional_catalog.png"), full_page=True)
        assert desktop.evaluate("document.documentElement.scrollWidth <= innerWidth + 8")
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
