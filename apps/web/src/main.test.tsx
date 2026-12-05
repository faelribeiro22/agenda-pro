import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { App } from "./App";

describe("AgendaPro", () => {
  it("presents the product name", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "AgendaPro" })).toBeTruthy();
  });
});
