import type { FormDef, FormField } from "@/lib/forms";

const level = (name: string, label: string, labelEn: string): FormField => ({
  name,
  label,
  labelEn,
  type: "select",
  full: true,
  options: ["غير مطلوب", "1 - أساسي", "2 - متوسط", "3 - متقدم", "4 - ممتاز"],
  optionsEn: ["Not required", "1 - Basic", "2 - Intermediate", "3 - Advanced", "4 - Excellent"],
});

export function deepenInterviewEvaluation(form: FormDef): FormDef {
  if (form.id !== "interview-evaluation") return form;
  return {
    ...form,
    sections: form.sections.map((section) => section.title === "اللغة والمهارات الفنية" ? {
      ...section,
      fields: [
        ...section.fields.filter((field) => !["english_level", "arabic_level"].includes(field.name)),
        level("english_reading", "الإنجليزية — قراءة", "English — reading"),
        level("english_writing", "الإنجليزية — كتابة", "English — writing"),
        level("english_speaking", "الإنجليزية — محادثة", "English — speaking"),
        level("arabic_level", "مستوى العربية", "Arabic level"),
      ],
    } : section),
  };
}
