import { test, expect } from '@playwright/test';

test.describe('Cards - Data Display', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/index.html');
  });

  test('card-daily should show daily forecast', async ({ page }) => {
    const card = page.locator('#card-daily');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/dia|dia|°C|°F/);
  });

  test('card-hourly should show hourly forecast', async ({ page }) => {
    const card = page.locator('#card-hourly');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/hora|%/);
  });

  test('card-air should show air quality data', async ({ page }) => {
    const card = page.locator('#card-air');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/qualidade|ar|AQI|pm/);
  });

  test('card-sun should show sunrise/sunset data', async ({ page }) => {
    const card = page.locator('#card-sun');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/nascer|pôr|sol|amanhecer|entardecer/);
  });

  test('card-geo should show geo data', async ({ page }) => {
    const card = page.locator('#card-geo');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/altitude|latitude|longitude|código ibge/);
  });

  test('card-hidro should show river levels', async ({ page }) => {
    const card = page.locator('#card-hidro');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/rio|nível|cota|m$/);
  });

  test('card-marine should show marine data', async ({ page }) => {
    const card = page.locator('#card-marine');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/mar|onda|altura/);
  });

  test('card-radiation should show radiation data', async ({ page }) => {
    const card = page.locator('#card-radiation');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/radiação|W\/m²/);
  });

  test('card-soil should show soil data', async ({ page }) => {
    const card = page.locator('#card-soil');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/solo|umidade|temperatura/);
  });

  test('card-solar should show solar irradiance', async ({ page }) => {
    const card = page.locator('#card-solar');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/irradiação|solar|W\/m²/);
  });

  test('card-agro should show agro ET0 data', async ({ page }) => {
    const card = page.locator('#card-agro');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/ET0|evapotranspiração/);
  });

  test('card-flood should show flood data', async ({ page }) => {
    const card = page.locator('#card-flood');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/vazão|rio|m³\/s/);
  });

  test('card-monitorar should show air quality stations', async ({ page }) => {
    const card = page.locator('#card-monitorar');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/estação|município|qualidade/);
  });
});
