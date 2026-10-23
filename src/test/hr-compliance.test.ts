import { describe, expect, it } from "vitest";
import { statutoryNoticeDays, validateDisciplinaryProcess, validateMutualTermination, validateProbation } from "@/lib/hr-compliance";

describe("HR compliance guardrails", () => {
  it("caps total probation at 180 days and warns when extension is needed", () => {
    expect(validateProbation(181)[0]?.severity).toBe("error");
    expect(validateProbation(120)[0]?.severity).toBe("warning");
    expect(validateProbation(90)).toEqual([]);
  });

  it("requires written employee consent for mutual termination", () => {
    expect(validateMutualTermination(false)[0]?.field).toBe("employee_written_consent");
    expect(validateMutualTermination(true)).toEqual([]);
  });

  it("calculates statutory notice defaults without overriding fixed-term contracts", () => {
    expect(statutoryNoticeDays("indefinite", "monthly", "employer")).toBe(60);
    expect(statutoryNoticeDays("indefinite", "monthly", "employee")).toBe(30);
    expect(statutoryNoticeDays("indefinite", "non_monthly", "employer")).toBe(30);
    expect(statutoryNoticeDays("fixed", "monthly", "employer")).toBeUndefined();
  });

  it("requires a documented disciplinary process before a penalty", () => {
    const issues = validateDisciplinaryProcess({ employeeNotified: false, investigated: false, defenseRecorded: false, writtenDecision: false });
    expect(issues.map((issue) => issue.field)).toEqual(expect.arrayContaining(["employee_notified", "investigated", "defense_record", "written_decision"]));
  });
});
