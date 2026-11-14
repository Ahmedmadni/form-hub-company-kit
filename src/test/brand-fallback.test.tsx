import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Wordmark } from "@/components/Brand";

afterEach(() => cleanup());

describe("company visual identity fallback", () => {
  it("keeps an accessible Arabic company wordmark when a remote logo cannot load", () => {
    render(<Wordmark className="document-logo" />);
    const image = screen.getByAltText("شعار الأسطول الآلي");
    expect(image).toBeDefined();
    fireEvent.error(image);
    const fallback = screen.getByRole("img", { name: "الأسطول الآلي — هوية الشركة" });
    expect(fallback.textContent).toContain("الأسطول");
    expect(fallback.textContent).toContain("الآلي");
    expect(fallback.className).toContain("document-logo");
  });
});
