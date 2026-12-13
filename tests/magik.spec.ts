import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { auditPage, type AuditTheme } from 'magik-design-system/audit';

// What lint cannot see: the values the browser actually renders. Each route is opened in all four
// themes and every colour, font, radius, shadow and mg-* class on it is compared with what Magik's
// own pages render. Add a route here when you add a screen.
const ROUTES = ['/'];
const THEMES: AuditTheme[] = ['dark-cool', 'light-cool', 'dark-warm', 'light-warm'];

for (const route of ROUTES) {
  for (const theme of THEMES) {
    test(`${route} renders only Magik values (${theme})`, async ({ page }) => {
      await page.goto(route);
      const { findings } = await auditPage(page, { theme });
      const errors = findings.filter((f) => f.severity === 'error');
      // the message of a finding names the value, where it is and what to use instead
      expect(errors.map((f) => `${f.rule} ${f.property ?? ''} ${f.value ?? ''}: ${f.fix ?? f.message ?? ''}`.trim())).toEqual([]);
    });
  }

  for (const scheme of ['dark', 'light'] as const) {
    test(`${route} has no accessibility violations (${scheme})`, async ({ page }) => {
      await page.goto(route);
      await page.evaluate((s) => document.documentElement.setAttribute('data-theme', s), scheme);
      const { violations } = await new AxeBuilder({ page })
        // decorative ASCII in the far tone is aria-hidden and exempt from contrast by the guidelines
        .exclude('[aria-hidden="true"] .mg-ascii__far')
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }
}
