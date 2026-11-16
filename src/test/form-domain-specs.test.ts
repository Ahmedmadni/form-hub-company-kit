import { describe, expect, it } from "vitest";
import { forms } from "@/lib/forms";
import { applyDomainSpec, domainSpecIds } from "@/lib/form-domain-specs";
import { deepenInterviewEvaluation } from "@/lib/hr-interview-spec";
import { additionalFormIds } from "@/lib/additional-forms";
import { constructionForms } from "@/lib/construction-forms";
import { projectFinanceForms } from "@/lib/project-finance-forms";
import { operationalControlForms } from "@/lib/operational-control-forms";
import { catalogTopics } from "@/lib/catalog";

describe("domain-specific form definitions", () => {
  it("covers every catalog form with a dedicated domain definition", () => {
    const catalogIds = new Set(catalogTopics.flatMap((topic) => topic.formIds));
    // Six HR forms carry their detailed definition in the base catalog with curated localization instead of a domain spec.
    const baseDefined = ["leave-request", "business-trip", "employee-onboarding", "overtime-request", "clearance", "salary-certificate", ...additionalFormIds, ...constructionForms.map((form) => form.id), ...projectFinanceForms.map((form) => form.id), ...operationalControlForms.map((form) => form.id)];
    expect(forms).toHaveLength(79);
    expect(domainSpecIds).toHaveLength(55);
    expect(new Set(domainSpecIds).size).toBe(55);
    expect(new Set([...domainSpecIds, ...baseDefined])).toEqual(catalogIds);
    for (const form of forms) {
      const specialized = applyDomainSpec(form);
      expect(specialized.sections.length).toBeGreaterThanOrEqual(2);
      expect(specialized.sections.flatMap((section) => section.fields).length).toBeGreaterThanOrEqual(6);
    }
  });

  it("does not fall back to the old generic request/detail template", () => {
    // Forms with a domain spec must be fully specialized; the six base-defined HR forms keep their curated template.
    for (const form of forms.filter((item) => domainSpecIds.includes(item.id))) {
      const specialized = applyDomainSpec(form);
      const fields = specialized.sections.flatMap((section) => section.fields);
      expect(specialized.sections.map((section) => section.title)).not.toContain("بيانات الطلب");
      expect(specialized.sections.map((section) => section.title)).not.toContain("البيانات التكميلية والتوثيق");
      expect(fields.some((field) => /^detail_(1|2|3|4|10|11|20|21)$/.test(field.name))).toBe(false);
    }
  });

  it("makes interview evaluation candidate-centric instead of using a generic priority field", () => {
    const form = applyDomainSpec(forms.find((item) => item.id === "interview-evaluation")!);
    const fields = form.sections.flatMap((section) => section.fields);
    const names = new Set(fields.map((field) => field.name));
    const labels = fields.map((field) => field.label).join(" ");
    expect(names.has("priority")).toBe(false);
    expect(names.has("highest_education")).toBe(true);
    expect(names.has("certifications")).toBe(true);
    expect(names.has("english_level")).toBe(true);
    expect(names.has("total_experience")).toBe(true);
    expect(names.has("relevant_experience")).toBe(true);
    expect(names.has("communication")).toBe(true);
    expect(names.has("teamwork")).toBe(true);
    expect(names.has("problem_solving")).toBe(true);
    expect(names.has("adaptability")).toBe(true);
    expect(names.has("recommendation")).toBe(true);
    expect(labels).toContain("أعلى مؤهل علمي");
    expect(labels).toContain("مستوى اللغة الإنجليزية");
    expect(labels).toContain("سنوات الخبرة ذات الصلة");
    expect(labels).toContain("المهارات الفنية المرتبطة بالوظيفة");
  });

  it("adds separate English reading, writing and speaking levels", () => {
    const form = deepenInterviewEvaluation(applyDomainSpec(forms.find((item) => item.id === "interview-evaluation")!));
    const fields = form.sections.flatMap((section) => section.fields);
    expect(fields.map((field) => field.name)).toEqual(expect.arrayContaining(["english_reading", "english_writing", "english_speaking"]));
  });

  it("keeps HR English labels available on the same specialized fields", () => {
    const base = forms.find((item) => item.id === "interview-evaluation")!;
    const form = applyDomainSpec(base);
    const englishLabels = form.sections.flatMap((section) => section.fields.map((field) => field.labelEn));
    expect(englishLabels).toContain("Highest education");
    expect(englishLabels).toContain("English level");
    expect(englishLabels).toContain("Relevant years of experience");
    expect(englishLabels).toContain("Communication");
  });
});
