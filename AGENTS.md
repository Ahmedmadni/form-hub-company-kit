<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Fillable PDFs are built in the browser (src/lib/fillable-pdf.ts): each `data-pdf-page` A4 sheet is captured separately, with AcroForm fields over `data-field`, `data-radio`, and `data-checkbox` elements. Repeated text fields share the same PDF value. Why: one layout source for screen, print and multi-page PDF.
- PDF export captures completed text and choices as fixed browser-rendered artwork and creates widgets only for empty controls, using shared state classification in src/lib/pdf-field-state.ts. Why: preserve Arabic shaping and exact entered content while leaving unfinished cells fillable.
- Form definitions own domain sections and signoff chains; the shared route measures blocks by available A4 space, with reference settlement sections broken into field rows and fixed table rows while keeping signature panels whole. Why: sections use remaining space without splitting individual rows or crossing the letterhead footer.
- Signer capacity remains an editable text field with a suggested role, while headings show the form-specific signoff responsibility. Why: each document communicates its signature chain without binding the signer identity.
- Export temporarily captures native date inputs as text and restores them afterward. Why: browser date-format hints must not become permanent PDF artwork.
- Domain specifications retain base policy approvals when they provide no specialized approvals; supporting documents are detected by checkbox fields, not page numbers. Why: replacing domain content must not silently discard signoff chains or attachments.
- Official letterhead uses extracted tyre artwork asset pointers with separate live logo and contact text. Why: preserve the original graphics while keeping identity and contact information legible in screen, print and PDF.
- Letterhead artwork is rendered inside clipping frames that remove transparent vertical source margins; footer artwork and contact text share row dimensions. Why: align visible artwork rather than the padded source image in screen, print and PDF.
- Complete reference forms own their definition in a dedicated browser-safe module; structured tables and panels reuse the shared field renderer and recursive localization/derived-field handling. Why: preserve fixed reference rows, interactive checks and editable signoffs without a second export layout.
- Choice controls use per-renderer group names while retaining stable PDF field identifiers. Why: hidden pagination measurements must not uncheck the visible document's radio choices.
- Form editors are keyed by form ID and section navigation targets only visible sheets. Why: entries must not carry into another template, and hidden measurements must not receive navigation.
- Catalog organization supports departments and functional topics using the same filtered results. Why: alternate grouping must not change search results or domain definitions.
- Project finance cross-document review uses explicitly imported, validated browser-only JSON references and session-only transfer audits; stable project/contract/item/unit identities gate transfer. Why: independent forms cannot infer shared accounting truth from local document numbers or descriptions.

- Payroll cost policies are copied into newly created months; editing a scheduled point must not recalculate a saved month. Applying a policy to an existing open month requires an explicit financial preview and reason, and a deviation in policy days needs a reason before printing/closing. Why: policy history and monthly snapshots explain the source of costs without rewriting prior payroll.

- Payroll comparison reads two existing monthly snapshots and matches only employee IDs. Never create a missing reference month, infer employment events from membership or mix added/removed full amounts with continuing-employee component deltas. Net/cost bridges and each period's cost-center totals must reconcile in integer halalas before export. Why: explain differences without fabricating a baseline or changing payroll history.

- Payroll review is diagnostic and read-only. Advisory findings must not become assumed legal rules or silently change deductions. Ordinary payroll finalization requires safe integer-halalah reconciliation of employee and center totals; the explicitly labelled diagnostic report may print blockers. Why: explain unresolved data without confusing a review report with a completed payroll.

- The production close RPC must verify company-cost reconciliation before writing a close snapshot or audit record. Keep the validator private, preserve access and version checks, and cover both frozen monthly fees and document-based residency. Why: direct requests must honor the same financial guard as the UI.

- Bank-file reconciliation is read-only, session-only and matches employee IDs and integer halalas. A supplied CSV and an equal grand total do not prove a bank payment; duplicated or unexpected transfer lines must remain explicit exceptions. Why: prevent a prepared payroll or user-provided file from being mislabeled as settlement evidence.
- Bind the diagnostic bank report and CSV to the exact uploaded bytes with a SHA-256 fingerprint and source filename, while retaining the file only in memory. Why: reviewers can identify the copy used for the comparison without mistaking a fingerprint for bank authentication.

- Client certificate quantities and unit rates accept up to three decimal places; each period and cumulative line amount is rounded to halalas before aggregation. Documented deductions and VAT accept two places. Reject incomplete, excess-precision or unsafe values from derived totals instead of silently rounding source inputs. Why: the report totals must reproduce its visible BOQ lines and source amounts exactly.
