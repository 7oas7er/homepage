import { test, expect } from "@playwright/test";

test("home shows brand and project listing", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Frank Schlesinger");
  await expect(page.locator("#projects h2").first()).toBeVisible();
  await expect(page.locator("#projects p").first()).toBeVisible();
  const prod = page.getByRole("link", { name: "production", exact: true }).first();
  const prodMon = page
    .getByRole("link", { name: "production (monitoring)", exact: true })
    .first();
  const stg = page.getByRole("link", { name: "staging", exact: true }).first();
  const stgMon = page
    .getByRole("link", { name: "staging (monitoring)", exact: true })
    .first();
  const repo = page.getByRole("link", { name: "repository", exact: true }).first();
  await expect(prod).toBeVisible();
  await expect(prodMon).toBeVisible();
  await expect(stg).toBeVisible();
  await expect(stgMon).toBeVisible();
  await expect(repo).toBeVisible();
  await expect(prod).toHaveAttribute("target", "_blank");
  await expect(prod).toHaveAttribute("rel", "noopener noreferrer");
  await expect(prodMon).toHaveAttribute("target", "_blank");
  await expect(prodMon).toHaveAttribute("rel", "noopener noreferrer");
  await expect(prodMon).toHaveAttribute(
    "href",
    "https://joyfulraspberry90.grafana.net/d/homepage-prod"
  );
  await expect(stg).toHaveAttribute("target", "_blank");
  await expect(stg).toHaveAttribute("rel", "noopener noreferrer");
  await expect(stgMon).toHaveAttribute("target", "_blank");
  await expect(stgMon).toHaveAttribute("rel", "noopener noreferrer");
  await expect(stgMon).toHaveAttribute(
    "href",
    "https://joyfulraspberry90.grafana.net/d/homepage-stg"
  );
  await expect(repo).toHaveAttribute("target", "_blank");
  await expect(repo).toHaveAttribute("rel", "noopener noreferrer");

  const blockDrop = page.locator("#projects h2", { hasText: "Block Drop" });
  const blockDropLinks = blockDrop.locator("xpath=following-sibling::p[2]");
  await expect(blockDropLinks.getByRole("link")).toHaveText([
    "production",
    "production (monitoring)",
    "staging",
    "staging (monitoring)",
    "repository",
  ]);
  await expect(
    blockDropLinks.getByRole("link", { name: "production (monitoring)", exact: true })
  ).toHaveAttribute("href", "https://joyfulraspberry90.grafana.net/d/block-drop-prod");
  await expect(
    blockDropLinks.getByRole("link", { name: "staging (monitoring)", exact: true })
  ).toHaveAttribute("href", "https://joyfulraspberry90.grafana.net/d/block-drop-stg");
  await expect(
    blockDropLinks.getByRole("link", { name: "production (monitoring)", exact: true })
  ).toHaveAttribute("target", "_blank");
  await expect(
    blockDropLinks.getByRole("link", { name: "staging (monitoring)", exact: true })
  ).toHaveAttribute("target", "_blank");
  await expect(page.locator("#visitor-counter")).toHaveText(/\d{6}/);
  // No external stylesheet — HTML 3.2 attribute styling only
  await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(0);
  // Single layout table constrains content to ~80% viewport width
  await expect(page.locator('table[width="80%"]')).toHaveCount(1);
});

test("imprint page loads", async ({ page }) => {
  await page.goto("/imprint.html");
  await expect(page.locator("h1")).toHaveText("Imprint");
  await expect(page.getByRole("link", { name: /Back to homepage/i })).toBeVisible();
  await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(0);
});
