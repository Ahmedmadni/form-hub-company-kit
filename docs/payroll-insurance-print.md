# Automatic deductions and official payroll reports

## Employee insurance

Existing payroll months and employee baselines retain their manual contribution amounts. There is no automatic nationality-based rate conversion.

In a monthly employee edit, choose **آلي — الأجر المسجل × النسبة**, enter the registered contribution wage and each party's rate, then save the employee. For future months, make the same change in the roster's dated employee editor with an effective month and reason. Existing months are not rebuilt.

Each contribution is independently rounded to halalas using integer arithmetic. The wage accepts two decimal places and rates four. Zero is an explicit valid share; blank is incomplete. This is an employee-specific calculation, not a statutory classification engine: confirm registered wages, applicable rates and month against the GOSI record. Rates vary by the applicable insurance system and phased changes. Reference checked 18 November 2026: https://awareness.gosi.gov.sa/businessJourney.html

Absence reduces pay using the existing company-policy base (basic + housing + transport + other allowances) divided by the selected period days; overtime is excluded from that base. It does not reduce the registered GOSI wage. Manual deductions and linked advance installments are separately summed once. Employee insurance is a deduction; employer insurance is added only to employer cost. Loan deductions are not a second reduction of labor cost.

The server validates insurance inputs and contribution consistency on register saves and closes, including dated revisions. Malformed configuration, stale manually changed contribution fields and out-of-range/overprecision rates are rejected. Closed periods and before/after audits retain their existing protections. The migration creates private validators and does not update payroll state.

## Official reports

The print controls offer payroll/earnings/insurance, employee costs, department/project summaries or the complete report. Reports use the existing form letterhead artwork, logo, contacts and IBM font on landscape A4. Each page repeats its title, period, draft/closed status, contacts and page number. Browser print can save PDF.

Each section is independently paginated using measured row heights, reserving header and total space. Totals appear once at the end of that section. A row that cannot fit a sheet blocks report readiness rather than being clipped. Open unsaved employee edits, invalid calculations and unacknowledged month reviews block printing. Closed status does not assert bank payment. Reports always include the full month, not only the current search results. Summary groups are separate views of the same payroll and must not be added together.

Validation includes financial examples combining absence, both insurance parties, manual and ledger deductions; Arabic digits and exact half-halala rounding; dated-month persistence; live browser reload; A4 PDF size, page count, repeated contacts, row bounds and a 35-employee long-name fixture. All fixtures are synthetic.
