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
- Form definitions own detailed sections and page placement; the shared form route renders data on the first page and attachments, signatures, and review panels on the second. Why: all form types retain a consistent branded document layout.
- Signer capacity is an editable text field with a suggested default, while approval headings identify stages rather than binding offices. Why: each document can be signed by the appropriate authorized person without changing its definition.
- Official letterhead uses extracted tyre artwork asset pointers with separate live logo and contact text. Why: preserve the original graphics while keeping identity and contact information legible in screen, print and PDF.
- Letterhead artwork is rendered inside clipping frames that remove transparent vertical source margins; footer artwork and contact text share row dimensions. Why: align visible artwork rather than the padded source image in screen, print and PDF.
