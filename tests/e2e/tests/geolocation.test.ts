import { test, expect } from '@playwright/test';

test.describe('Geolocation - Browser Geolocation API', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/index.html');
  });

  test('should have geolocation button', async ({ page }) => {
    const geoBtn = page.locator('#geo');
    await expect(geoBtn).toBeVisible();
    await expect(geoBtn).toHaveAttribute('title', 'Usar minha localização');
  });

  test('should request geolocation permission when clicking geo button', async ({ page }) => {
    // Mock geolocation to return Porto Alegre coordinates
    await page.context().grantPermissions(['geolocation']);
    await page.context().overridePermissions('https://api-clima-rs.github.io', ['geolocation']);

    await page.evaluate(() => {
      navigator.geolocation.getCurrentPosition = (success) => {
        success({
          coords: {
            latitude: -30.03283,
            longitude: -51.23019,
            accuracy: 10,
          },
          timestamp: Date.now(),
        });
      };
    });

    const geoBtn = page.locator('#geo');
    await geoBtn.click();

    await page.waitForTimeout(1000);

    const cityName = page.locator('#city-name');
    await expect(cityName).toContainText('Porto Alegre');
  });

  test('should handle geolocation denial gracefully', async ({ page }) => {
    await page.context().grantPermissions([]);
    await page.context().overridePermissions('https://api-clima-rs.github.io', []);

    await page.evaluate(() => {
      navigator.geolocation.getCurrentPosition = (success, error) => {
        error(new Error('User denied geolocation'));
      };
    });

    const geoBtn = page.locator('#geo');
    await geoBtn.click();

    await page.waitForTimeout(500);

    // App should not crash, should still show something
    const app = page.locator('#app');
    await expect(app).toBeVisible();
  });
});
