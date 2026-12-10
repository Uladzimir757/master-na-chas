import { expect, test } from "./fixtures";
import {
  mockAuthMe,
  mockCatalog,
  mockMyCalendar,
  mockMyServices,
  mockProviderSettings,
  openTab,
  PROVIDER,
  serviceToggle,
  t,
} from "./mocks";

// Licences, insurance, certificates (10.12.2026): filled in by the master, not verified
test("the master adds a qualification and saves it", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await mockAuthMe(page, { loggedIn: true });
  await mockMyServices(page, [serviceToggle()]);
  await mockProviderSettings(page);
  await mockMyCalendar(page, {});
  let put: { credentials?: unknown[] } = {};
  await page.route("**/api/providers/me/credentials", async (route) => {
    put = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(put) });
  });

  await page.goto("/cabinet/");
  await openTab(page, t.settingsTitle);
  await expect(page.getByText(t.myCredNudge)).toBeVisible();

  await page.getByRole("button", { name: t.myCredAdd, exact: true }).click();
  await page.getByPlaceholder(t.myCredNamePlaceholder).fill("SEP do 1 kV");
  await page.getByPlaceholder(t.myCredIssuerPlaceholder).fill("SEP");
  await page.getByLabel(t.myCredValidUntil).fill("2028-05");
  const section = page.locator("section").filter({ hasText: t.myCredTitle }).last();
  await section.getByRole("button", { name: t.settingsSave }).click();

  await expect(section.getByText(t.myPhoneSaved)).toBeVisible();
  expect(put.credentials).toEqual([{ kind: "license", title: "SEP do 1 kV", issuer: "SEP", valid_until: "2028-05" }]);
  // nothing sticks out sideways on a narrow phone
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  if (process.env.SHOT_DIR) await section.screenshot({ path: `${process.env.SHOT_DIR}/cred-cabinet.png` });
});

test("the client sees the qualifications with the «not verified» note", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await mockCatalog(page);
  await page.route(/\/api\/providers(\?.*)?$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        {
          ...PROVIDER,
          credentials: [
            { kind: "license", title: "SEP do 1 kV", issuer: "SEP", valid_until: "2028-05" },
            { kind: "insurance", title: "OC zawodowe do 100 000 zł" },
          ],
        },
      ]),
    }),
  );
  await page.route("**/api/providers/*/reviews", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: t.masterProfileButton }).click();

  const dialog = page.getByRole("dialog", { name: PROVIDER.name });
  await expect(dialog.getByRole("heading", { name: t.masterCredTitle })).toBeVisible();
  await expect(dialog).toContainText("SEP do 1 kV, SEP");
  await expect(dialog).toContainText("OC zawodowe do 100 000 zł");
  await expect(dialog).toContainText(t.masterCredNote);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/cred-profile.png` });
});
