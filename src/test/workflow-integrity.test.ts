import { describe, expect, it } from "vitest";
import { forms } from "@/lib/forms";
import { workflows } from "@/lib/workflows";

describe("workflow integrity", () => {
  const formIds = new Set(forms.map((form) => form.id));

  it("references only existing forms", () => {
    for (const workflow of workflows) {
      for (const step of workflow.steps) {
        expect(formIds.has(step.formId), `${workflow.id}:${step.id} -> ${step.formId}`).toBe(true);
      }
    }
  });

  it("references only existing prerequisite and conditional steps", () => {
    for (const workflow of workflows) {
      const ids = new Set(workflow.steps.map((step) => step.id));
      for (const step of workflow.steps) {
        for (const prerequisite of step.requires) expect(ids.has(prerequisite)).toBe(true);
        if (step.when) expect(ids.has(step.when.step)).toBe(true);
      }
    }
  });

  it("keeps each stage owned by a reader-visible department", () => {
    for (const workflow of workflows) {
      for (const step of workflow.steps) expect(step.readers).toContain(step.owner);
    }
  });
});
