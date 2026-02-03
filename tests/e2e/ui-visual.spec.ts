import { test, expect } from '@playwright/test';

test.describe('InvoLens UI Visual Tests', () => {
  test('Dashboard page loads correctly', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Take screenshot
    await page.screenshot({ path: './test-results/dashboard.png', fullPage: true });
    
    // Check for basic elements
    const title = await page.title();
    console.log('Page title:', title);
    
    // Check if main content is visible
    const body = await page.locator('body').innerHTML();
    console.log('Body HTML length:', body.length);
    
    // Look for navigation or header elements
    const nav = page.locator('nav, header, [role="navigation"]');
    const navCount = await nav.count();
    console.log('Navigation elements found:', navCount);
    
    // Check for any visible text content
    const visibleText = await page.locator('body').innerText();
    console.log('Visible text preview:', visibleText.substring(0, 500));
  });

  test('Upload page loads correctly', async ({ page }) => {
    await page.goto('/upload');
    await page.waitForLoadState('networkidle');
    
    await page.screenshot({ path: './test-results/upload.png', fullPage: true });
    
    const visibleText = await page.locator('body').innerText();
    console.log('Upload page text:', visibleText.substring(0, 500));
  });

  test('Invoices page loads correctly', async ({ page }) => {
    await page.goto('/invoices');
    await page.waitForLoadState('networkidle');
    
    await page.screenshot({ path: './test-results/invoices.png', fullPage: true });
    
    const visibleText = await page.locator('body').innerText();
    console.log('Invoices page text:', visibleText.substring(0, 500));
  });

  test('Chat page loads correctly', async ({ page }) => {
    await page.goto('/chat');
    await page.waitForLoadState('networkidle');
    
    await page.screenshot({ path: './test-results/chat.png', fullPage: true });
    
    const visibleText = await page.locator('body').innerText();
    console.log('Chat page text:', visibleText.substring(0, 500));
  });

  test('Export page loads correctly', async ({ page }) => {
    await page.goto('/export');
    await page.waitForLoadState('networkidle');
    
    await page.screenshot({ path: './test-results/export.png', fullPage: true });
    
    const visibleText = await page.locator('body').innerText();
    console.log('Export page text:', visibleText.substring(0, 500));
  });

  test('Check CSS and styling', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Check if Tailwind CSS is loaded
    const styles = await page.evaluate(() => {
      const computedStyle = window.getComputedStyle(document.body);
      return {
        fontFamily: computedStyle.fontFamily,
        backgroundColor: computedStyle.backgroundColor,
        color: computedStyle.color,
        margin: computedStyle.margin,
        padding: computedStyle.padding,
      };
    });
    console.log('Body styles:', styles);
    
    // Check for any CSS errors in console
    const consoleMessages: string[] = [];
    page.on('console', msg => {
      if (msg.type() === 'error') {
        consoleMessages.push(msg.text());
      }
    });
    
    await page.reload();
    await page.waitForLoadState('networkidle');
    
    if (consoleMessages.length > 0) {
      console.log('Console errors:', consoleMessages);
    }
  });

  test('Check for JavaScript errors', async ({ page }) => {
    const errors: string[] = [];
    
    page.on('pageerror', error => {
      errors.push(error.message);
    });
    
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Navigate through all pages
    const pages = ['/', '/upload', '/invoices', '/chat', '/export'];
    for (const p of pages) {
      await page.goto(p);
      await page.waitForLoadState('networkidle');
    }
    
    if (errors.length > 0) {
      console.log('JavaScript errors found:', errors);
    } else {
      console.log('No JavaScript errors found');
    }
  });
});
