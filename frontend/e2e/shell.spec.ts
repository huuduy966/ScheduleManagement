import { test, expect } from '@playwright/test'
import { shot } from './proof'
for (const theme of ['light', 'dark'] as const) {
  test('F1.2 ' + theme, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await page.goto('/')
    const html = page.locator('html')
    await expect(html).toHaveAttribute('data-theme', theme)
    await expect(page.getByRole('heading', { name: /Tháng|Astral/ }).first()).toBeVisible()
    for (const weight of [400, 500, 600]) {
      expect(
        await page.evaluate(
          async (w) =>
            (await document.fonts.load(w + ' 14px "Be Vietnam Pro"', 'Thử tiếng Việt')).length,
          weight,
        ),
      ).toBeGreaterThan(0)
    }
    await shot(page, 'F1.2-' + theme)
    await page.getByRole('button', { name: 'Đổi sáng tối' }).click()
    await page.reload()
    await expect(html).toHaveAttribute('data-theme', theme === 'light' ? 'dark' : 'light')
  })
}
