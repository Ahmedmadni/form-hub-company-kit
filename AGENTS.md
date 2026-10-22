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

- Fillable PDFs are built in the browser (src/lib/fillable-pdf.ts): the on-screen letterhead sheet is captured as page art and AcroForm fields are placed over every `data-field` / `data-radio` element. Why: one layout source for screen, print and PDF; new form fields only need those attributes.
