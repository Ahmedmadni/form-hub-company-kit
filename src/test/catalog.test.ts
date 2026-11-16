import { describe, expect, it } from "vitest";
import { categories, forms } from "@/lib/forms";
import {
  bilingualHRCount, catalogTopics, categoryCount, filterCatalog,
  normalizeCatalogText, topicCount, topicForForm, topicsForCategory,
} from "@/lib/catalog";

describe("Company library taxonomy and search", () => {
  it("classifies every form in exactly one department and one functional topic", () => {
    const ids = new Set(forms.map((form) => form.id));
    const categoryIds = new Set(categories.map((category) => category.id));
    const taggedIds = catalogTopics.flatMap((topic) => [...topic.formIds]);
    expect(categories).toHaveLength(12);
    expect(forms).toHaveLength(79);
    expect(new Set(taggedIds).size).toBe(forms.length);
    expect(taggedIds.length).toBe(forms.length);
    expect(catalogTopics.map((topic) => topic.id).length).toBe(new Set(catalogTopics.map((topic) => topic.id)).size);
    for (const topic of catalogTopics) {
      expect(categoryIds.has(topic.category)).toBe(true);
      expect(topic.label.length).toBeGreaterThan(3);
      expect(topic.formIds.length).toBeGreaterThan(0);
      for (const id of topic.formIds) {
        expect(ids.has(id)).toBe(true);
        expect(forms.find((form) => form.id === id)?.category).toBe(topic.category);
        expect(topicForForm(id)?.id).toBe(topic.id);
      }
    }
    for (const category of categories) {
      expect(topicsForCategory(category.id).length).toBeGreaterThan(0);
      expect(categoryCount(category.id)).toBe(forms.filter((form) => form.category === category.id).length);
    }
    expect(categoryCount("all")).toBe(forms.length);
  });

  it("normalizes Arabic variants, marks, numerals and code search", () => {
    expect(normalizeCatalogText("إِنْهَاء")).toBe(normalizeCatalogText("انهاء"));
    expect(normalizeCatalogText("مُوَافَقَة")).toBe(normalizeCatalogText("موافقه"));
    expect(normalizeCatalogText("HR-RQ-٠٧")).toBe("hr rq 07");
    expect(filterCatalog({ query: "HR-RQ-٠٧" }).map((form) => form.id)).toContain("recruitment-requisition");
  });

  it("searches Arabic, English, numeric codes, departments and topic synonyms", () => {
    expect(filterCatalog({ query: "warning" }).map((form) => form.id)).toContain("written-warning");
    expect(filterCatalog({ query: "مقابله" }).map((form) => form.id)).toContain("interview-evaluation");
    expect(filterCatalog({ query: "interview" }).map((form) => form.id)).toContain("interview-evaluation");
    expect(filterCatalog({ query: "انهاء" }).map((form) => form.id)).toContain("termination-notice");
    expect(filterCatalog({ query: "fin pr 01" }).map((form) => form.id)).toContain("payment-request");
    expect(filterCatalog({ query: "عداد ساعات حفار" }).map((form) => form.id)).toContain("equipment-daily-log");
    expect(filterCatalog({ query: "حفر قياس" }).map((form) => form.id)).toContain("excavation-daily-measurement");
    expect(filterCatalog({ query: "قلاب ترحيل" }).map((form) => form.id)).toContain("hauling-daily-log");
    expect(filterCatalog({ query: "مستخلص مقاول" }).map((form) => form.id)).toContain("subcontractor-certificate");
    expect(filterCatalog({ query: "حصر كميات" }).map((form) => form.id)).toContain("boq-quantity-survey");
    expect(filterCatalog({ query: "موازنة انحراف" }).map((form) => form.id)).toContain("project-cost-variance");
    expect(filterCatalog({ query: "هذا الطلب غير موجود" })).toHaveLength(0);
  });

  it("combines category/topic/query filters without losing result order or mutating forms", () => {
    const all = filterCatalog({});
    expect(all).toHaveLength(79);
    const disciplinary = filterCatalog({ category: "hr", topic: "hr-disciplinary" });
    expect(disciplinary.map((form) => form.id).sort()).toEqual(
      ["written-warning", "disciplinary-hearing", "dismissal-review"].sort(),
    );
    expect(filterCatalog({ category: "finance", topic: "hr-disciplinary" })).toHaveLength(0);
    expect(filterCatalog({ category: "hr", topic: "hr-exit", query: "termination" }).length).toBeGreaterThan(0);
    expect(topicCount("hr-exit")).toBe(7);
    expect(bilingualHRCount()).toBe(23);
    expect(filterCatalog({ sort: "name" })).toHaveLength(79);
    const byCode = filterCatalog({ sort: "code" });
    expect(byCode.every((form, index) => index === 0 || byCode[index - 1]!.code.localeCompare(form.code, "en") <= 0)).toBe(true);
    expect(forms.map((form) => form.id)).toEqual(all.map((form) => form.id));
  });
});
