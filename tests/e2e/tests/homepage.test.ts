import { test, expect } from '@playwright/test';

test.describe('Clima RS - Homepage', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/index.html');
  });

  test('should load the page with correct title', async ({ page }) => {
    await expect(page).toHaveTitle(/Clima RS/);
  });

  test('should have the main header elements', async ({ page }) => {
    await expect(page.locator('.brand-text')).toContainText('Clima RS');
    await expect(page.locator('#search')).toBeVisible();
    await expect(page.locator('#geo')).toBeVisible();
  });

  test('should have all expected cards rendered', async ({ page }) => {
    const expectedCards = [
      'card-daily',
      'card-hourly',
      'card-air',
      'card-sun',
      'card-geo',
      'card-hidro',
      'card-marine',
      'card-radiation',
      'card-soil',
      'card-solar',
      'card-agro',
      'card-flood',
      'card-monitorar',
    ];

    for (const cardId of expectedCards) {
      await expect(page.locator(`#${cardId}`)).toBeVisible();
    }
  });

  test('should have no empty cards', async ({ page }) => {
    const cardBodies = page.locator('.card-body[data-state="error"]');
    await expect(cardBodies).toHaveCount(0);
  });

  test('should have footer with links', async ({ page }) => {
    await expect(page.locator('footer')).toBeVisible();
    await expect(page.locator('footer a')).toHaveCountGreaterThan(0);
  });

  test('should be accessible - have alt text on images', async ({ page }) => {
    const images = page.locator('img');
    const count = await images.count();
    for (let i = 0; i < count; i++) {
      await expect(images.nth(i)).toHaveAttribute('alt');
    }
  });
});
