# Bank-file source trace

The bank review accepts a user-prepared UTF-8 CSV with `month,employee_id,amount,reference`. Matching uses employee ID and integer halalas. A bank export with only names or IBANs needs an explicit, checked employee-ID mapping outside this tool; names are never matched automatically. Equal grand totals can conceal offsetting employee differences.

On import, the browser computes SHA-256 from the exact file bytes and retains the source filename, digest and parsed lines in component state only. The official A4 diagnostic report and CSV include the fingerprint. It identifies the copy used, not its origin, approval, execution, or receipt. The user must obtain independent bank confirmation. A change to the payroll month, employee ID/name or net pay invalidates the loaded comparison until reimport.

The file and digest are not uploaded or written to the payroll register. Synthetic unit and Chromium checks cover the digest, CSV export and the branded A4 report. The previous close-reconciliation migration remains a separate production deployment step.
