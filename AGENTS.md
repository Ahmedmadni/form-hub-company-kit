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
- Form definitions own detailed sections and page placement; the shared form route renders data on the first page and attachments, signatures, and review panels on the second. Why: all form types retain a consistent branded document layout.
