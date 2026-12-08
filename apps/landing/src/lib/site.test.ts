import { describe, expect, it } from "vitest";
import { siteName, siteTagline } from "./site";

describe("site content", () => {
  it("presents the product", () => {
    expect(siteName).toBe("AgendaPro");
    expect(siteTagline).toContain("agendas");
  });
});
