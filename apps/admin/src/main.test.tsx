import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { App } from "./App";

describe("AgendaPro Admin", () => {
  it("presents the admin name", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "AgendaPro Admin" })).toBeTruthy();
  });
});
