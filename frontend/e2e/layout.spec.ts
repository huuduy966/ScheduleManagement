import { test, expect, type Page } from '@playwright/test'
import { shot } from './proof'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const sidebar = (p: Page) => p.getByRole('complementary')
const grid = (p: Page) => p.getByRole('region', { name: 'Lưới lịch' })
const menu = (p: Page) => button(p, 'Thanh bên')
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T13:25:00+07:00'))
})
async function open(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await expect(grid(page)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

test('F3.1 M0 desktop', async ({ page }) => {
  for (const [w, h] of [
    [1440, 1024],
    [1366, 768],
    [1280, 720],
  ]) {
    await open(page, w, h)
    await expect(sidebar(page)).toBeVisible()
    await expect(page.getByText('Minh Khánh', { exact: true })).toBeInViewport()
    await expect(page.getByText('Sắp diễn ra · 35 phút')).toBeVisible()
    const box = await grid(page).boundingBox()
    console.log(w, h, box)
    expect(box!.x).toBe(w === 1280 ? 273 : 281)
    expect(box!.y).toBe(w === 1440 ? 95 : 83)
    expect(box!.y + box!.height).toBe(h - 30)
    await shot(page, 'F3.1-' + w)
    if (w === 1440) {
      await button(page, 'Đổi sáng tối').click()
      await page.mouse.move(0, 0)
      await shot(page, 'F3.1-dark')
      await button(page, 'Đổi sáng tối').click()
      await page.mouse.move(0, 0)
    }
  }
})

test('F3.2 breakpoints', async ({ page }) => {
  for (const w of [1121, 1120, 720, 719, 701, 700]) {
    await open(page, w, 820)
    await expect(sidebar(page)).toHaveCount(w > 1120 ? 1 : 0)
    await expect(button(page, w < 720 ? 'Ngày' : 'Tuần')).toHaveAttribute('aria-pressed', 'true')
    const a = (await menu(page).boundingBox())!,
      b = (await button(page, 'Hôm nay').boundingBox())!
    console.log(w, a, b)
    expect(Math.abs(a.y - b.y) > 25).toBe(w <= 700)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(w)
    await shot(page, 'F3.2-' + w)
  }
  await button(page, 'Tuần').click()
  for (const width of [701, 719, 720, 1120, 1121, 390]) {
    await page.setViewportSize({ width, height: 820 })
    await expect(button(page, 'Tuần')).toHaveAttribute('aria-pressed', 'true')
  }
  await button(page, 'Tháng').click()
  await button(page, 'Kỳ sau').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tháng 1, 2027')
  await button(page, 'Hôm nay').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tháng 12, 2026')
})

test.describe('touch', () => {
  test.use({ hasTouch: true })
  for (const [w, h] of [
    [360, 800],
    [390, 844],
  ]) {
    test('F3.3 mobile ' + w, async ({ page }) => {
      await open(page, w, h)
      const trigger = menu(page)
      const dialog = page.getByRole('dialog')
      await shot(page, 'F3.3-' + w)
      const card = grid(page).getByRole('button', { name: /Học phát triển/ })
      const box = (await card.boundingBox())!
      await grid(page).evaluate((el) =>
        el.addEventListener('click', () => el.setAttribute('data-clicked', 'yes')),
      )
      for (const b of [
        trigger,
        button(page, 'Tìm kiếm'),
        button(page, 'Đổi sáng tối'),
        button(page, 'Ngày'),
        button(page, 'Kỳ sau'),
      ]) {
        const r = (await b.boundingBox())!
        expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44)
      }
      for (const y of [box.y + 25, box.y + 120]) {
        await trigger.tap()
        await expect(dialog).toBeVisible()
        for (const b of [
          button(page, 'Đóng thanh bên'),
          dialog.getByRole('button', { name: /Tạo mới/ }),
        ]) {
          const size = (await b.boundingBox())!
          expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44)
        }
        await shot(page, 'F3.3-drawer-' + w)
        await page.touchscreen.tap(w - 35, y)
        await expect(dialog).toHaveCount(0)
        await expect(grid(page)).not.toHaveAttribute('data-clicked', 'yes')
        await expect(trigger).toBeFocused()
      }
      await trigger.tap()
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true)
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
      await trigger.tap()
      await button(page, 'Đóng thanh bên').tap()
      await expect(trigger).toBeFocused()
      await button(page, 'Đổi sáng tối').tap()
      await shot(page, 'F3.3-dark-' + w)
      await trigger.tap()
      await shot(page, 'F3.3-drawer-dark-' + w)
      await page.keyboard.press('Escape')
      await card.tap()
      await expect(dialog).toHaveAccessibleName('Học phát triển phần mềm')
    })
  }
})

test('F3.4 scroll and filters', async ({ page }) => {
  await open(page, 1280, 720)
  const wed = button(page, '16/12/2026')
  await wed.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(button(page, '17/12/2026')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('checkbox', { name: 'Nhóm SOA' }).uncheck()
  await expect(page.getByText('Sắp diễn ra · 35 phút')).toHaveCount(0)
  await expect(grid(page).getByRole('button', { name: /Nhóm SOA/ })).toHaveCount(0)
  await expect(button(page, '15/12/2026').locator('[data-color=blue]')).toHaveCount(0)
  await button(page, 'Tìm kiếm').click()
  await page.getByRole('textbox').fill('Họp nhóm')
  await expect(page.getByText('Không tìm thấy sự kiện.')).toBeVisible()
  await page.keyboard.press('Escape')
  await grid(page).evaluate((e) => (e.scrollTop = 234))
  for (let i = 0; i < 4; i++) await menu(page).click()
  await expect(button(page, '17/12/2026')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Tuần')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('checkbox', { name: 'Nhóm SOA' })).not.toBeChecked()
  expect(await grid(page).evaluate((e) => e.scrollTop)).toBe(234)
  await shot(page, 'F3.4-scroll')
  await menu(page).click()
  await page.reload()
  await expect(menu(page)).toHaveAttribute('aria-expanded', 'false')
  await shot(page, 'F3.4-collapsed')
  await menu(page).click()
  await button(page, 'Tháng sau').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tháng 1, 2027')
})
