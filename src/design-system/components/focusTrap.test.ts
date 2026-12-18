import { describe, expect, it } from "vitest";
import { trapTab } from "./focusTrap";

const tab = (shiftKey = false) => new KeyboardEvent("keydown", { key: "Tab", shiftKey, cancelable: true });

describe("trapTab", () => {
  it("wraps Tab from the last control to the first, Shift+Tab back, and pulls stray focus inside", () => {
    document.body.innerHTML = '<button id="out">out</button><div id="d"><button id="a">a</button><input id="b" /><button id="c" disabled>c</button></div>';
    const dialog = document.getElementById("d")!;
    const [a, b] = ["a", "b"].map((id) => document.getElementById(id)!);

    b.focus();
    let e = tab();
    trapTab(e, dialog);
    expect(e.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(a);

    trapTab(tab(true), dialog);
    expect(document.activeElement).toBe(b);

    document.getElementById("out")!.focus();
    trapTab(tab(), dialog);
    expect(document.activeElement).toBe(a);

    e = tab(); // a → b is the browser's job
    trapTab(e, dialog);
    expect(e.defaultPrevented).toBe(false);
  });

  it("skips display:none / hidden elements so Tab wraps to visible controls instead of leaking to body", () => {
    document.body.innerHTML =
      '<div id="d"><button id="a">a</button><button id="b">b</button><button id="h" style="display:none">hidden</button></div>';
    const dialog = document.getElementById("d")!;
    const a = document.getElementById("a")!;
    const b = document.getElementById("b")!;
    b.focus();
    const e = tab();
    trapTab(e, dialog);
    expect(e.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(a);
  });
});
