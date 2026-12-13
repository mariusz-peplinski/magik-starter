import { expect, test } from '@playwright/test';

// The consumer path: the installed package's CSS, behaviours and React components work together.
test('Magik is loaded: styles, behaviours, one React', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/\bmg\b/);
  expect(await page.evaluate(() => typeof (window as any).Magik?.init)).toBe('function');
  const primary = page.getByRole('button', { name: 'Start run' });
  await expect(primary).toHaveClass(/mg-btn--primary/);
  // the primary button is inverse ink: its background is the ink token, not the browser default
  const [bg, ink] = await primary.evaluate((el) => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--mg-ink)';
    document.body.append(probe);
    const ink = getComputedStyle(probe).color;
    probe.remove();
    return [getComputedStyle(el).backgroundColor, ink];
  });
  expect(bg).toBe(ink);
  expect(errors).toEqual([]);
});

test('the menu opens by keyboard and Escape returns focus', async ({ page }) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Actions' });
  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByRole('menuitem', { name: 'Delete run' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).toBeFocused();
});

test('the spinner animates while a run is in progress', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start run' }).click();
  const spinner = page.locator('.mg-spinner');
  await expect(spinner).toBeVisible();
  const first = await spinner.textContent();
  await expect.poll(() => spinner.textContent(), { timeout: 1000 }).not.toBe(first);
  await expect(page.getByText('Runs finished: 1')).toBeVisible();
});
