/** Only empty controls become PDF widgets; completed entries stay in page artwork. */
export function getPdfFieldState(root: HTMLElement) {
  const completedText = new Set<string>();
  const completedRadios = new Set<string>();
  const completedCheckboxes = new Set<string>();
  root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-field]").forEach((el) => {
    if (el.dataset["field"] && el.value.trim().length > 0) completedText.add(el.dataset["field"]);
  });
  root.querySelectorAll<HTMLInputElement>("[data-radio]").forEach((el) => {
    if (el.dataset["radio"] && el.checked) completedRadios.add(el.dataset["radio"]);
  });
  root.querySelectorAll<HTMLInputElement>("[data-checkbox]").forEach((el) => {
    if (el.dataset["checkbox"] && el.checked) completedCheckboxes.add(el.dataset["checkbox"]);
  });
  return { completedText, completedRadios, completedCheckboxes };
}