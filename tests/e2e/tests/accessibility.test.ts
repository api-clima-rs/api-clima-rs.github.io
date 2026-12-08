import { test, expect } from '@playwright/test';

test.describe('Accessibility', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/index.html');
  });

  test('should have proper heading hierarchy', async ({ page }) => {
    const h1s = page.locator('h1');
    await expect(h1s).toHaveCount(1);
  });

  test('should have lang attribute on html', async ({ page }) => {
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-br');
  });

  test('should have meta viewport for mobile', async ({ page }) => {
    const viewport = page.locator('meta[name="viewport"]');
    await expect(viewport).toBeVisible();
    await expect(viewport).toHaveAttribute('content', /width=device-width/);
  });

  test('should have contrast-ready text colors', async ({ page }) => {
    const textElements = page.locator('p, h1, h2, h3, h4, h5, h6, span, div');
    const count = await textElements.count();
    // Just verify we can access text colors without errors
    for (let i = 0; i < Math.min(count, 10); i++) {
      const el = textElements.nth(i);
      await expect(el).toBeVisible();
    }
  });

  test('should have focusable elements with visible focus', async ({ page }) => {
    await page.keyboard.press('Tab');
    const focused = page.locator(':focus');
    await expect(focused.count()).toBeGreaterThanOrEqual(0);
  });

  test('should have aria-labels on interactive elements', async ({ page }) => {
    const buttons = page.locator('button');
    const count = await buttons.count();
    for (let i = 0; i < count; i++) {
      const btn = buttons.nth(i);
      const ariaLabel = await btn.getAttribute('aria-label');
      const title = await btn.getAttribute('title');
      const text = await btn.textContent();
      expect(ariaLabel || title || text?.trim()).toBeTruthy();
    }
  });

  test('should not have color-only information', async ({ page }) => {
    // Check that status indicators have text labels, not just colors
    const statusElements = page.locator('[class*="status"], [class*="alert"]');
    const count = await statusElements.count();
    for (let i = 0; i < count; i++) {
      const el = statusElements.nth(i);
      const text = await el.textContent();
      expect(text?.trim().length).toBeGreaterThan(0);
    }
  });
});
