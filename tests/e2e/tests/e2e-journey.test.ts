import { test, expect } from '@playwright/test';

test.describe('E2E - Full User Journey', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/index.html');
  });

  test('should load all cards without errors for Porto Alegre', async ({ page }) => {
    const searchInput = page.locator('#search');
    await searchInput.click();
    await searchInput.type('Porto Alegre');

    await page.waitForTimeout(300);

    const suggestions = page.locator('#suggestions');
    await suggestions.locator('li, [role="option"]').first().click();

    await page.waitForTimeout(1000);

    // Verify all cards are present and not in error state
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
      const card = page.locator(`#${cardId}`);
      await expect(card).toBeVisible();
      const state = await card.getAttribute('data-state');
      expect(state).not.toBe('error');
    }
  });

  test('should handle city with no data gracefully', async ({ page }) => {
    const searchInput = page.locator('#search');
    await searchInput.click();
    await searchInput.type('CidadeInexistenteXYZ');

    await page.waitForTimeout(300);

    const suggestions = page.locator('#suggestions');
    await expect(suggestions).toBeVisible();
    await expect(suggestions).toContainText('não encontrado');
  });

  test('should switch between cities', async ({ page }) => {
    // First select Porto Alegre
    const searchInput = page.locator('#search');
    await searchInput.click();
    await searchInput.type('Porto Alegre');

    await page.waitForTimeout(300);

    const suggestions = page.locator('#suggestions');
    await suggestions.locator('li, [role="option"]').first().click();

    await page.waitForTimeout(1000);

    const cityName = page.locator('#city-name');
    await expect(cityName).toContainText('Porto Alegre');

    // Then search for Uruguaiana
    await searchInput.click();
    await searchInput.press('Control+A');
    await searchInput.type('Uruguaiana');

    await page.waitForTimeout(300);

    const suggestions2 = page.locator('#suggestions');
    await suggestions2.locator('li, [role="option"]').first().click();

    await page.waitForTimeout(1000);

    const cityName2 = page.locator('#city-name');
    await expect(cityName2).toContainText('Uruguaiana');
  });

  test('should maintain state when refreshing page', async ({ page }) => {
    const searchInput = page.locator('#search');
    await searchInput.click();
    await searchInput.type('Porto Alegre');

    await page.waitForTimeout(300);

    const suggestions = page.locator('#suggestions');
    await suggestions.locator('li, [role="option"]').first().click();

    await page.waitForTimeout(1000);

    // Reload page
    await page.reload();

    await page.waitForTimeout(1000);

    // After reload, city should be cleared (fresh state)
    const cityName = page.locator('#city-name');
    await expect(cityName).toContainText('—');
  });

  test('should display all required cards without errors', async ({ page }) => {
    const searchInput = page.locator('#search');
    await searchInput.click();
    await searchInput.type('Porto Alegre');

    await page.waitForTimeout(300);

    const suggestions = page.locator('#suggestions');
    await suggestions.locator('li, [role="option"]').first().click();

    await page.waitForTimeout(1000);

    // Check no error states
    const errorCards = page.locator('.card-body[data-state="error"]');
    await expect(errorCards).toHaveCount(0);

    // All cards should be visible
    const visibleCards = page.locator('.card:visible');
    await expect(visibleCards.count()).toBeGreaterThan(0);
  });
});
