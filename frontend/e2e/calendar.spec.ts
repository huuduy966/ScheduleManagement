import { test, expect, type Page } from '@playwright/test'
import { shot } from './proof'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const grid = (p: Page) => p.getByRole('region', { name: 'Lưới lịch' })
const card = (p: Page, id: number) => grid(p).locator('[data-id="' + id + '"]')
async function open(page: Page, width = 1440, height = 1024) {
  await page.clock.setFixedTime(new Date('2026-12-16T13:25:00+07:00'))
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await expect(card(page, 6)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}
test('F4.1 giờ, cột, làn và sidebar', async ({ page }) => {
  await open(page)
  for (const width of [1440, 1366]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1024 : 768 })
    for (let i = 0; i < 2; i++) {
      const m1 = (await card(page, 6).boundingBox())!
      const cell = grid(page).locator('[data-date="2026-12-16"]').last()
      const col = (await cell.boundingBox())!
      const a = (await card(page, 4).boundingBox())!,
        b = (await card(page, 5).boundingBox())!
      expect(m1.height).toBe(114)
      expect(m1.y - col.y).toBe(464)
      expect(Math.abs(m1.x - col.x - 6)).toBeLessThan(1)
      expect(a.x + a.width).toBeLessThan(b.x)
      console.log(width, i, m1)
      await button(page, 'Thanh bên').click()
    }
  }
})
test('F4.2 và F4.4 lịch dày, qua đêm, ngoài khung', async ({ page }) => {
  await open(page)
  await button(page, 'Kỳ trước').click()
  const dense = grid(page).getByRole('button', { name: /5 sự kiện/ })
  await expect(dense).toBeInViewport()
  await shot(page, 'F4.2-dense')
  await dense.focus()
  await page.keyboard.press('Enter')
  const list = page.getByRole('dialog')
  await expect(list.locator('[data-id]')).toHaveCount(5)
  await shot(page, 'F4.2-list')
  await list.locator('[data-id="41"]').click()
  await expect(list).toHaveAccessibleName('Chuẩn bị bản trình bày kiến trúc hướng dịch vụ')
  await page.keyboard.press('Escape')
  await grid(page).evaluate((el) => (el.scrollTop = 0))
  await expect(card(page, 33)).toBeInViewport()
  await expect(card(page, 35)).toHaveCount(2)
  await shot(page, 'F4.4-early')
  await grid(page).evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect(card(page, 34)).toBeInViewport()
  await expect(card(page, 35).first()).toBeInViewport()
  await shot(page, 'F4.4-late')
})
test('F4.3 tháng, +n, qua năm, ngày neo', async ({ page }) => {
  await open(page)
  await button(page, 'Tháng').click()
  await expect(card(page, 31)).toHaveCount(2)
  await shot(page, 'F4.3-month')
  await grid(page)
    .getByRole('button', { name: /Xem thêm .*09\/12/ })
    .click()
  await expect(page.getByRole('dialog').locator('[data-id]')).toHaveCount(8)
  await page.keyboard.press('Escape')
  await button(page, 'Mở ngày 31/12/2026').click()
  await expect(card(page, 31)).toHaveCount(1)
  await button(page, 'Tuần').click()
  await expect(card(page, 31)).toHaveCount(2)
  await button(page, 'Tháng').click()
  await button(page, 'Kỳ sau').click()
  await button(page, 'Kỳ sau').click()
  await expect(button(page, '28/02/2027')).toHaveAttribute('aria-pressed', 'true')
})
