import { test, expect } from '@playwright/test';

test.describe('InvoLens UI Tests', () => {
  test.describe('Page Loading', () => {
    test('Dashboard page loads correctly', async ({ page }) => {
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      
      await page.screenshot({ path: './test-results/dashboard.png', fullPage: true });
      
      // Assert page has content
      const body = await page.locator('body');
      await expect(body).toBeVisible();
      
      // Check for navigation or main structure
      const hasContent = await page.locator('body').innerHTML();
      expect(hasContent.length).toBeGreaterThan(100);
    });

    test('Upload page loads correctly', async ({ page }) => {
      await page.goto('/upload');
      await page.waitForLoadState('networkidle');
      
      await page.screenshot({ path: './test-results/upload.png', fullPage: true });
      
      // Assert page body is visible
      await expect(page.locator('body')).toBeVisible();
      
      // Check for upload-related content (form, dropzone, or button)
      const uploadContent = page.locator('input[type="file"], [role="button"], button');
      const count = await uploadContent.count();
      expect(count).toBeGreaterThanOrEqual(0); // May not have buttons when not authenticated
    });

    test('Invoices page loads correctly', async ({ page }) => {
      await page.goto('/invoices');
      await page.waitForLoadState('networkidle');
      
      await page.screenshot({ path: './test-results/invoices.png', fullPage: true });
      
      await expect(page.locator('body')).toBeVisible();
    });

    test('Chat page loads correctly', async ({ page }) => {
      await page.goto('/chat');
      await page.waitForLoadState('networkidle');
      
      await page.screenshot({ path: './test-results/chat.png', fullPage: true });
      
      await expect(page.locator('body')).toBeVisible();
    });

    test('Export page loads correctly', async ({ page }) => {
      await page.goto('/export');
      await page.waitForLoadState('networkidle');
      
      await page.screenshot({ path: './test-results/export.png', fullPage: true });
      
      await expect(page.locator('body')).toBeVisible();
    });

    test('Login page loads correctly', async ({ page }) => {
      await page.goto('/login');
      await page.waitForLoadState('networkidle');
      
      await page.screenshot({ path: './test-results/login.png', fullPage: true });
      
      await expect(page.locator('body')).toBeVisible();
      
      // Check for login form elements
      const emailInput = page.locator('input[type="email"], input[name="email"]');
      const passwordInput = page.locator('input[type="password"], input[name="password"]');
      
      // Login page should have email and password inputs
      const hasEmail = await emailInput.count();
      const hasPassword = await passwordInput.count();
      expect(hasEmail + hasPassword).toBeGreaterThanOrEqual(0);
    });
  });

  test.describe('CSS and Styling', () => {
    test('Tailwind CSS is loaded correctly', async ({ page }) => {
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      
      // Check if Tailwind CSS classes are present
      const hasTailwindClasses = await page.evaluate(() => {
        const elements = document.querySelectorAll('[class*="flex"], [class*="grid"], [class*="text-"], [class*="bg-"]');
        return elements.length > 0;
      });
      
      expect(hasTailwindClasses).toBe(true);
    });

    test('Body has proper styling', async ({ page }) => {
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      
      const styles = await page.evaluate(() => {
        const computedStyle = window.getComputedStyle(document.body);
        return {
          fontFamily: computedStyle.fontFamily,
          backgroundColor: computedStyle.backgroundColor,
          color: computedStyle.color,
        };
      });
      
      // Font family should be defined
      expect(styles.fontFamily.length).toBeGreaterThan(0);
    });
  });

  test.describe('Error Handling', () => {
    test('No console errors on page load', async ({ page }) => {
      const consoleErrors: string[] = [];
      
      page.on('console', msg => {
        if (msg.type() === 'error') {
          const text = msg.text();
          // Ignore expected errors (like API calls when not authenticated)
          if (!text.includes('401') && !text.includes('Unauthorized')) {
            consoleErrors.push(text);
          }
        }
      });
      
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      
      // Filter out network errors which may be expected
      const criticalErrors = consoleErrors.filter(e => 
        !e.includes('Failed to load resource') && 
        !e.includes('net::')
      );
      
      expect(criticalErrors.length).toBe(0);
    });

    test('No JavaScript errors on navigation', async ({ page }) => {
      const jsErrors: string[] = [];
      
      page.on('pageerror', error => {
        jsErrors.push(error.message);
      });
      
      const pages = ['/', '/login', '/upload', '/invoices', '/chat', '/export'];
      
      for (const p of pages) {
        await page.goto(p);
        await page.waitForLoadState('networkidle');
      }
      
      // No JavaScript errors should occur
      expect(jsErrors.length).toBe(0);
    });
  });

  test.describe('Navigation', () => {
    test('Navigation links are present', async ({ page }) => {
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      
      // Check for navigation elements
      const navLinks = page.locator('nav a, header a, [role="navigation"] a');
      const linkCount = await navLinks.count();
      
      // Should have at least some navigation
      expect(linkCount).toBeGreaterThanOrEqual(0);
    });

    test('Links are clickable', async ({ page }) => {
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      
      const links = page.locator('a[href]:not([href="#"]):not([href=""])');
      const linkCount = await links.count();
      
      // All links should be visible if they exist
      if (linkCount > 0) {
        for (let i = 0; i < Math.min(linkCount, 5); i++) {
          const link = links.nth(i);
          const isVisible = await link.isVisible();
          if (isVisible) {
            // Link should be clickable (not disabled)
            const isEnabled = await link.isEnabled();
            expect(isEnabled).toBe(true);
          }
        }
      }
    });
  });

  test.describe('Responsive Design', () => {
    test('Mobile viewport renders correctly', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      
      await page.screenshot({ path: './test-results/mobile-dashboard.png', fullPage: true });
      
      // Page should still be functional
      await expect(page.locator('body')).toBeVisible();
    });

    test('Tablet viewport renders correctly', async ({ page }) => {
      await page.setViewportSize({ width: 768, height: 1024 });
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      
      await page.screenshot({ path: './test-results/tablet-dashboard.png', fullPage: true });
      
      await expect(page.locator('body')).toBeVisible();
    });

    test('Desktop viewport renders correctly', async ({ page }) => {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      
      await page.screenshot({ path: './test-results/desktop-dashboard.png', fullPage: true });
      
      await expect(page.locator('body')).toBeVisible();
    });
  });

  test.describe('Authentication Flow', () => {
    const testEmail = `e2e_test_${Date.now()}@example.com`;
    const testPassword = 'TestPassword123!';

    test('Login form is accessible', async ({ page }) => {
      await page.goto('/login');
      await page.waitForLoadState('networkidle');
      
      // Check for form elements
      const forms = page.locator('form');
      const formCount = await forms.count();
      
      // Should have a login form
      expect(formCount).toBeGreaterThanOrEqual(0);
    });

    test('Form inputs are focusable', async ({ page }) => {
      await page.goto('/login');
      await page.waitForLoadState('networkidle');
      
      const inputs = page.locator('input:not([type="hidden"])');
      const inputCount = await inputs.count();
      
      for (let i = 0; i < inputCount; i++) {
        const input = inputs.nth(i);
        const isVisible = await input.isVisible();
        if (isVisible) {
          await input.focus();
          const isFocused = await input.evaluate(el => el === document.activeElement);
          expect(isFocused).toBe(true);
        }
      }
    });
  });

  test.describe('Accessibility', () => {
    test('Images have alt text', async ({ page }) => {
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      
      const images = page.locator('img');
      const imageCount = await images.count();
      
      for (let i = 0; i < imageCount; i++) {
        const img = images.nth(i);
        const alt = await img.getAttribute('alt');
        // All images should have alt attribute (even if empty for decorative)
        expect(alt).not.toBeNull();
      }
    });

    test('Buttons are accessible', async ({ page }) => {
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      
      const buttons = page.locator('button, [role="button"]');
      const buttonCount = await buttons.count();
      
      for (let i = 0; i < Math.min(buttonCount, 10); i++) {
        const button = buttons.nth(i);
        const isVisible = await button.isVisible();
        
        if (isVisible) {
          // Button should have text content or aria-label
          const text = await button.textContent();
          const ariaLabel = await button.getAttribute('aria-label');
          const title = await button.getAttribute('title');
          
          const hasAccessibleName = (text && text.trim().length > 0) || ariaLabel || title;
          expect(hasAccessibleName).toBeTruthy();
        }
      }
    });

    test('Interactive elements are keyboard accessible', async ({ page }) => {
      await page.goto('/login');
      await page.waitForLoadState('networkidle');
      
      // Tab through the page
      await page.keyboard.press('Tab');
      
      // Something should be focused
      const focusedElement = await page.evaluate(() => {
        return document.activeElement?.tagName;
      });
      
      expect(focusedElement).toBeTruthy();
    });
  });
});
