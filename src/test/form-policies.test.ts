import { describe, expect, it } from "vitest";
import { forms } from "@/lib/forms";
import { formPolicies, policyForForm } from "@/lib/form-policies";
import { workflows, workflowsForForm } from "@/lib/workflows";

describe("Independent form-by-form process routes", () => {
  it("defines a different explicit process contract for every one of the 47 forms", () => {
    expect(forms).toHaveLength(47);
    expect(Object.keys(formPolicies)).toHaveLength(forms.length);
    for (const form of forms) {
      const route = policyForForm(form.id);
      expect(route).toBeDefined();
      expect(route?.owner).toBeTruthy();
      expect(route?.readers).toContain(route?.owner);
      expect(route?.evidence.length).toBeGreaterThan(0);
      expect(route?.outcomes.length).toBeGreaterThan(0);
      expect(route?.approvals.length).toBeGreaterThan(0);
      expect(route?.approvals.map((item) => item.id)).toEqual(
        route?.approvals.map((_, index) => `stage_${index + 1}`),
      );
      const actualApprovals = form.sections.filter((section) => section.approval);
      expect(actualApprovals.map((section) => section.title)).toEqual(route?.approvals.map((review) => review.title));
      const allFields = form.sections.flatMap((section) => section.fields.map((field) => field.name));
      expect(new Set(allFields).size).toBe(allFields.length);
    }
  });

  it("does not force all forms through the same fixed number of approvals", () => {
    const lengths = new Set(Object.values(formPolicies).map((policy) => policy.approvals.length));
    expect([...lengths].sort()).toEqual([1, 2, 3]);
    expect(policyForForm("salary-certificate")?.approvals).toHaveLength(1);
    expect(policyForForm("material-issue")?.approvals).toHaveLength(2);
    expect(policyForForm("asset-transfer")?.approvals).toHaveLength(3);
    expect(policyForForm("meeting-minutes")?.approvals).toHaveLength(1);
  });

  it("does not demand finance review for unrelated technical or routine forms", () => {
    for (const id of ["vehicle-inspection", "meeting-minutes", "service-request", "material-issue", "asset-technical-report", "cargo-delivery"]) {
      const titles = policyForForm(id)!.approvals.map((approval) => approval.title).join(" ");
      expect(titles).not.toContain("المالية");
      expect(titles).not.toContain("المحاسبة");
    }
    expect(policyForForm("asset-financial-assessment")?.sensitivity).toBe("financial");
    expect(policyForForm("asset-technical-report")?.sensitivity).toBe("internal");
    expect(policyForForm("salary-certificate")?.sensitivity).toBe("personal");
  });

  it("permits one form to participate in different transaction contexts", () => {
    expect(workflowsForForm("payment-request").map((item) => item.workflow.id)).toEqual(
      expect.arrayContaining(["purchase-cycle", "project-claim"]),
    );
    expect(workflowsForForm("vehicle-inspection").map((item) => item.workflow.id)).toEqual(
      expect.arrayContaining(["trip-cycle", "equipment-repair"]),
    );
    expect(workflowsForForm("salary-certificate")).toHaveLength(0);
  });

  it("only references known forms within multi-document flows", () => {
    const ids = new Set(forms.map((form) => form.id));
    for (const workflow of workflows) {
      for (const step of workflow.steps) {
        expect(ids.has(step.formId)).toBe(true);
        expect(policyForForm(step.formId)).toBeDefined();
        if (step.when) {
          const prerequisite = workflow.steps.find((candidate) => candidate.id === step.when?.step);
          expect(prerequisite).toBeDefined();
          expect(step.requires).toContain(prerequisite?.id);
          const validOutcomes = policyForForm(prerequisite!.formId)!.outcomes;
          for (const outcome of step.when.anyOf) {
            expect(validOutcomes).toContain(outcome);
          }
        }
      }
    }
  });
});
