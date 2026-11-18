# Dated company cost policies

Company policies now version period days and the combined monthly residency/work-permit amount for non-Saudi employees. Saudi residency/work-permit cost stays zero. These are company-supplied settings, not a regulatory rate engine. Employee-specific medical, airfare, accrual and insurance settings continue to use dated employee revisions.

`costPolicies` is optional register metadata keyed by effective month. New months take a copy of the latest applicable point in `costPolicy`. Correcting that point does not change a saved month. Legacy months without a snapshot retain the frozen 862.50 nationality policy or their documented-expense method. No policy or employee values are seeded in production.

Existing open months require an explicit before/after preview and application reason. The snapshot must match the latest currently applicable saved policy on application. A retained old snapshot remains valid after a global correction. Policy entries cannot be silently removed by an old backup or another page; existing snapshots cannot be removed to fall back to legacy amounts. Closed-month protections remain in force. All policy changes are included in the existing before/after audit, including changes that do not touch a month.

The month may override policy days, but printing and closing require an explanation. Incomplete draft explanations can be saved. Applying a policy resets days to its reference value and clears the previous override, while preserving the change in the server audit. Actual residency documents remain references and are not added again above the fixed monthly amount.

The policy tab offers schedule/correct, history and a financial preview for absence deductions, net pay and employer cost. A preview expires when its source month or policy list changes. Each official printed page shows its policy source, applicable fee/method and reasons. A saved month is not automatically rebuilt, and creating a policy does not change employee membership.

PostgreSQL validation covers shape, precision, date/duplicate checks, history retention, stale/forged snapshots, reasoned application and close, helper permissions and policy audit capture. Unit and browser fixtures reconcile nationality cost and allocations, freeze existing months, apply corrections explicitly, test day overrides and reload, and retain the official multi-page print checks.
