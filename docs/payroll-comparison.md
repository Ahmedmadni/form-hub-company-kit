# Payroll month comparison

The comparison tab reads two existing monthly snapshots. The default reference is the preceding calendar month, including year boundaries; it never creates or substitutes an empty prior month. Users may explicitly select another earlier saved month. A stored empty month is a known zero-row snapshot and is labelled separately from missing data.

Rows match only by trimmed employee ID. Membership labels describe inclusion in the selected payrolls, not hiring or termination. Name changes with a retained ID are flagged for identity review; equal names with different IDs are not automatically merged. Department, project, effective allocation, earnings and insurance-configuration changes are flagged without claiming an unproven business cause.

Net-pay and employer-cost bridges use integer halalas. Added and removed rows contribute their entire net/cost once. All other component changes apply only to continuing IDs. Manual advances and linked installments are separate. Rounding residuals are explicit. Both periods' center totals and their deltas must independently reconcile with employee totals; unsafe values, invalid calculations and unacknowledged employment review block comparison exports. The feature does not repair source payrolls or infer bank payment.

UI filters do not change totals or export scope. CSV exports for people, centers and the bridge include both periods, preserve absent amounts as blank and escape potentially executable text. Report scope `comparison` reuses measured official A4 pagination, includes all employees and shows both source periods/statuses. A known empty current payroll can have a valid comparison report even though it cannot be closed as a populated payroll. No payroll/register fields, database schema or stored month values are modified by selecting, analysing, filtering, exporting or printing a comparison.

Cost-center grouping uses saved labels. A label rename can produce two rows; users must review naming consistency before treating it as a real transfer. A redistribution between centers can have a positive and negative effect while total employer cost stays unchanged.

Verification covers additions/removals versus continuing components, manual/ledger deductions, missing and empty months, names/IDs, center transfers, rounding and source reconciliation, invalid/review/overflow cases, nonmutation, CSV text escaping, browser export/filter/print behavior and official PDFs for populated and empty-current comparisons. All test data is synthetic.
