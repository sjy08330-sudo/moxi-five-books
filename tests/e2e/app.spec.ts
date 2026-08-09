import { expect, test } from "@playwright/test";
import path from "node:path";

const qaDir = process.env.MOXI_QA_DIR;

async function hideDevelopmentChrome(page: import("@playwright/test").Page) {
  await page.locator("nextjs-portal").evaluateAll((portals) => {
    portals.forEach((portal) => ((portal as HTMLElement).style.display = "none"));
  });
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/auth/sign-in");
  await page.getByRole("tab", { name: "注册" }).click();
  await page.getByLabel("用户名").fill(`验墨${Date.now()}${Math.floor(Math.random() * 1000)}`);
  await page.getByLabel("密码").fill("MoxiTest2026");
  await page.getByRole("button", { name: "注册并入卷" }).click();
  await page.waitForURL("**/studio");
  await expect(page).toHaveTitle(/墨戏五卷书/);
  await expect(page.getByText("研墨 · 设定")).toBeVisible();
  await expect(page.locator("[data-nextjs-dialog-overlay]")).toHaveCount(0);
  (page as typeof page & { __consoleErrors?: string[] }).__consoleErrors = errors;
});

test.afterEach(async ({ page }) => {
  const errors = (page as typeof page & { __consoleErrors?: string[] }).__consoleErrors ?? [];
  expect(errors, `browser console errors:\n${errors.join("\n")}`).toEqual([]);
});

test("desktop creation flow reaches a streamed first chapter", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium-desktop", "desktop flow only");
  const chapterChoices = page.locator(".chapter-grid button");
  await expect(chapterChoices).toHaveCount(4);
  await expect(chapterChoices).toHaveText(["5章", "10章", "15章", "20章"]);
  await expect(page.locator(".chapter-grid button.selected")).toContainText("10章");
  if (qaDir) {
    await hideDevelopmentChrome(page);
    await page.screenshot({ path: path.join(qaDir, "moxi-studio-desktop.png"), fullPage: false });
  }

  await page.getByRole("button", { name: "一键随机生成" }).click();
  await expect(page.getByLabel("主角甲")).not.toHaveValue("");
  await expect(page.locator(".chapter-grid button.selected")).toHaveCount(1);

  await page.getByRole("button", { name: "研墨成文" }).click();
  await expect(page).toHaveURL(/\/library\?book=.*generate=1/);
  await expect(page.locator(".chapter-content")).toContainText("雨丝斜斜地穿过青瓦", { timeout: 30_000 });
  await expect(page.getByRole("button", { name: "继续生成下一章" })).toBeVisible();
  await expect(page.locator(".chapter-list button.selected")).toContainText("第1章");
  await expect(page.getByText(/已生成 1\//)).toBeVisible();

  const heart = page.getByRole("button", { name: "收藏作品" });
  await heart.click();
  await expect(page.getByRole("button", { name: "取消收藏" })).toBeVisible();
  await page.getByRole("button", { name: "霞鹜文楷" }).click();
  await expect(page.locator(".chapter-content")).toHaveClass(/font-wenkai/);

  if (qaDir) {
    await hideDevelopmentChrome(page);
    await page.screenshot({ path: path.join(qaDir, "moxi-library-desktop.png"), fullPage: false });
  }
});

test("an interrupted stream is never presented as a completed chapter", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium-desktop", "desktop flow only");
  let interruptedRequests = 0;
  await page.route("**/api/books/*/chapters/2/generate", async (route) => {
    interruptedRequests += 1;
    await route.fulfill({
      contentType: "text/event-stream; charset=utf-8",
      body: [
        'data: {"type":"start","state":"generating"}',
        'data: {"type":"delta","delta":"沈青梧沉默了片刻，忽然笑了：\\n\\n“那就奇怪了。我碰"}',
        'data: {"type":"interrupted","finishReason":"length","resume":true}',
        "",
      ].join("\n\n"),
    });
  });

  await page.getByRole("button", { name: "一键随机生成" }).click();
  await page.getByRole("button", { name: "研墨成文" }).click();
  await expect(page.locator(".chapter-content")).toContainText("雨丝斜斜地穿过青瓦", { timeout: 30_000 });
  await page.getByRole("button", { name: "继续生成下一章" }).click();

  await expect(page.getByText("本章生成暂时中断", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "继续完成本章" }).first()).toBeVisible();
  await expect(page.locator(".chapter-content")).toContainText("我碰");
  expect(interruptedRequests).toBe(4);
  if (qaDir) {
    await hideDevelopmentChrome(page);
    await page.screenshot({ path: path.join(qaDir, "moxi-generation-interrupted.png"), fullPage: false });
  }
});

test("mobile studio remains usable without horizontal overflow", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium-mobile", "mobile flow only");
  await expect(page.getByRole("button", { name: "研墨成文" })).toBeVisible();
  const dimensions = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
  await page.getByRole("button", { name: "15章" }).click();
  await expect(page.locator(".chapter-grid button.selected")).toContainText("15章");
  await expect(page.locator(".rich-option-grid button")).toHaveCount(65);
  await page.getByRole("link", { name: "成文书卷" }).click();
  await expect(page).toHaveURL(/\/library/);
  await expect(page.getByText("书架尚空，正好落第一笔")).toBeVisible();
  await page.getByRole("link", { name: "研墨设定", exact: true }).click();
  await expect(page).toHaveURL(/\/studio/);
  if (qaDir) {
    await hideDevelopmentChrome(page);
    await page.screenshot({ path: path.join(qaDir, "moxi-studio-mobile.png"), fullPage: true });
  }
});
