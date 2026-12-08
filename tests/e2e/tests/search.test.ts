import { test, expect } from '@playwright/test';

test.describe('Search - City Search', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/index.html');
  });

  test('should show search input with placeholder', async ({ page }) => {
    const searchInput = page.locator('#search');
    await expect(searchInput).toBeVisible();
    await expect(searchInput).toHaveAttribute('placeholder', /Buscar cidade/);
  });

  test('should show suggestions when typing a city name', async ({ page }) => {
    const searchInput = page.locator('#search');
    await searchInput.click();
    await searchInput.type('Porto');

    await page.waitForTimeout(300); // debounce delay

    const suggestions = page.locator('#suggestions');
    await expect(suggestions).toBeVisible();
    await expect(suggestions).toContainText('Porto Alegre');
  });

  test('should select a city from suggestions', async ({ page }) => {
    const searchInput = page.locator('#search');
    await searchInput.click();
    await searchInput.type('Porto');

    await page.waitForTimeout(300);

    const suggestions = page.locator('#suggestions');
    await suggestions.locator('li, [role="option"]').first().click();

    await page.waitForTimeout(500);

    const cityName = page.locator('#city-name');
    await expect(cityName).toContainText('Porto Alegre');
  });

  test('should clear search when clicking elsewhere', async ({ page }) => {
    const searchInput = page.locator('#search');
    await searchInput.click();
    await searchInput.type('Tab');
    await page.waitForTimeout(300);

    await page.click('body');
    await page.waitForTimeout(300);

    const suggestions = page.locator('#suggestions');
    await expect(suggestions).toHaveAttribute('hidden');
  });
});
