import { describe, expect, it } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { ReplyText } from "./PayrollAssistant";

describe("ReplyText", () => {
  it("renders pipe tables and bold without injecting HTML", () => {
    const el = document.createElement("div");
    const text = "Preview for **RP001**\n| Earnings | Amount |\n|---|---|\n| Basic | ₹2,600 |\n| **Total** | **₹5,993** |\n<img src=x>";
    act(() => {
      createRoot(el).render(<ReplyText text={text} />);
    });
    expect(el.querySelector("strong")?.textContent).toBe("RP001");
    expect([...el.querySelectorAll("th")].map((c) => c.textContent)).toEqual(["Earnings", "Amount"]);
    expect([...el.querySelectorAll("tbody tr")].map((r) => r.textContent)).toEqual(["Basic₹2,600", "Total₹5,993"]);
    expect(el.querySelector("img")).toBeNull();
    expect(el.textContent).toContain("<img src=x>");
  });
});
