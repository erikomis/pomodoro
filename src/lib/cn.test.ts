import { describe, it, expect } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("joins multiple strings with spaces", () => {
    expect(cn("a", "b", "c")).toBe("a b c");
  });

  it("filters out false", () => {
    expect(cn("a", false, "b")).toBe("a b");
  });

  it("filters out null", () => {
    expect(cn("a", null, "b")).toBe("a b");
  });

  it("filters out undefined", () => {
    expect(cn("a", undefined, "b")).toBe("a b");
  });

  it("returns empty string when all values are falsy", () => {
    expect(cn(false, null, undefined)).toBe("");
  });

  it("single class passes through", () => {
    expect(cn("foo")).toBe("foo");
  });

  it("handles empty call", () => {
    expect(cn()).toBe("");
  });
});
