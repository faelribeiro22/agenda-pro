import { expect, test } from "@playwright/test";

test("home shows the AgendaPro name", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "AgendaPro" })).toBeVisible();
});
