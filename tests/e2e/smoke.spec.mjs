import { test, expect } from "@playwright/test";

test("home shows brand and project listing", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Frank Schlesinger");
  await expect(page.locator("#projects h2").first()).toBeVisible();
  await expect(page.locator("#projects p").first()).toBeVisible();

  const header = page.locator("body > center table tr td > p").nth(2);
  await expect(header).toContainText(
    "production (monitoring) | staging (monitoring) | repository"
  );
  const prod = header.getByRole("link", { name: "production", exact: true });
  const stg = header.getByRole("link", { name: "staging", exact: true });
  const repo = header.getByRole("link", { name: "repository", exact: true });
  const monitoring = header.getByRole("link", { name: "monitoring", exact: true });
  await expect(prod).toBeVisible();
  await expect(stg).toBeVisible();
  await expect(repo).toBeVisible();
  await expect(monitoring).toHaveCount(2);
  await expect(prod).toHaveAttribute("href", "https://www.7oas7er.com/");
  await expect(stg).toHaveAttribute("href", "https://www-stg.7oas7er.com/");
  await expect(prod).toHaveAttribute("target", "_blank");
  await expect(prod).toHaveAttribute("rel", "noopener noreferrer");
  await expect(stg).toHaveAttribute("target", "_blank");
  await expect(stg).toHaveAttribute("rel", "noopener noreferrer");
  await expect(repo).toHaveAttribute("target", "_blank");
  await expect(repo).toHaveAttribute("rel", "noopener noreferrer");
  await expect(monitoring.nth(0)).toHaveAttribute(
    "href",
    "https://joyfulraspberry90.grafana.net/d/homepage-prod"
  );
  await expect(monitoring.nth(1)).toHaveAttribute(
    "href",
    "https://joyfulraspberry90.grafana.net/d/homepage-stg"
  );
  await expect(monitoring.nth(0)).toHaveAttribute("target", "_blank");
  await expect(monitoring.nth(0)).toHaveAttribute("rel", "noopener noreferrer");
  await expect(monitoring.nth(1)).toHaveAttribute("target", "_blank");
  await expect(monitoring.nth(1)).toHaveAttribute("rel", "noopener noreferrer");

  const blockDrop = page.locator("#projects h2", { hasText: "Block Drop" });
  const blockDropLinks = blockDrop.locator("xpath=following-sibling::p[2]");
  await expect(blockDropLinks).toContainText(
    "production (monitoring) | staging (monitoring) | repository"
  );
  await expect(blockDropLinks.getByRole("link")).toHaveText([
    "production",
    "monitoring",
    "staging",
    "monitoring",
    "repository",
  ]);
  await expect(
    blockDropLinks.getByRole("link", { name: "production", exact: true })
  ).toHaveAttribute("href", "https://blockdrop.7oas7er.com");
  await expect(
    blockDropLinks.getByRole("link", { name: "staging", exact: true })
  ).toHaveAttribute("href", "https://blockdrop-stg.7oas7er.com");
  await expect(
    blockDropLinks.getByRole("link", { name: "monitoring", exact: true }).nth(0)
  ).toHaveAttribute("href", "https://joyfulraspberry90.grafana.net/d/block-drop-prod");
  await expect(
    blockDropLinks.getByRole("link", { name: "monitoring", exact: true }).nth(1)
  ).toHaveAttribute("href", "https://joyfulraspberry90.grafana.net/d/block-drop-stg");
  await expect(
    blockDropLinks.getByRole("link", { name: "monitoring", exact: true }).nth(0)
  ).toHaveAttribute("target", "_blank");
  await expect(
    blockDropLinks.getByRole("link", { name: "monitoring", exact: true }).nth(1)
  ).toHaveAttribute("target", "_blank");

  const swiss = page.locator("#projects h2", { hasText: "Swiss Army Knife" });
  const swissLinks = swiss.locator("xpath=following-sibling::p[2]");
  await expect(swissLinks.getByRole("link")).toHaveText(["repository"]);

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
