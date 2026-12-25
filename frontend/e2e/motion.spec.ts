import { test, expect, type Page } from '@playwright/test'
import { shot } from './proof'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const grid = (page: Page) => page.getByRole('region', { name: 'Lưới lịch' })
const card = (page: Page, id: number) => grid(page).locator('[data-id="' + id + '"]')
const layer = (page: Page) => page.locator('[data-motion]')
async function open(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-16T13:25:00+07:00'))
  await page.goto('/')
  await expect(card(page, 6)).toBeInViewport()
  await page.evaluate(() => document.fonts.ready)
}
test.use({ viewport: { width: 1440, height: 1024 }, reducedMotion: 'no-preference' })
test('F5.1 chi tiết cuối lưới, trả focus và tạo nhanh cạnh ô', async ({ page }) => {
  await open(page)
  const event = card(page, 15)
  await event.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAttribute('data-enter', 'detail', { timeout: 2000 })
  await expect(button(page, 'Chỉnh sửa')).toBeVisible()
  const pos = await dialog.evaluate((el: HTMLDialogElement) => ({
    left: el.offsetLeft,
    top: el.offsetTop,
    width: el.offsetWidth,
    height: el.offsetHeight,
    duration: getComputedStyle(el).animationDuration,
  }))
  console.log('Chi tiết', pos)
  expect(pos.duration).toBe('0.29s')
  expect(pos.left + pos.width).toBeLessThanOrEqual((await event.boundingBox())!.x)
  expect(pos.top + pos.height).toBeLessThanOrEqual(1024)
  await shot(page, 'F5.1-edge')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(event).toBeFocused()
  const slot = button(page, 'Tạo lúc 11:00 ngày 16/12')
  await slot.click()
  await expect(dialog).toHaveAttribute('data-enter', 'create')
  await expect(dialog).toHaveCSS('animation-duration', '0.22s')
  await expect(page.getByLabel('Tiêu đề', { exact: true })).toBeFocused()
  await shot(page, 'F5.1-create')
})
test('F5.1 tuần sang ngày giữ vùng giờ đang xem, tách hai đoạn qua đêm', async ({ page }) => {
  await open(page)
  await grid(page).evaluate((el) => (el.scrollTop = 520))
  await button(page, 'Ngày').click()
  await expect(card(page, 6)).toHaveCount(1)
  expect(await grid(page).evaluate((el) => el.scrollTop)).toBe(520)
  await button(page, 'Tuần').click()
  await button(page, 'Kỳ trước').click()
  await expect(card(page, 35)).toHaveCount(2)
  await button(page, 'Tháng').click()
  await expect(layer(page)).toHaveCount(0)
  await button(page, 'Tuần').click()
  await expect(layer(page)).toHaveCount(0)
  await expect(card(page, 35)).toHaveCount(2)
  await expect(page.locator('[data-flight]')).toHaveCount(0)
})
test('F5.1 F5.6 đổi nhanh ở 390 px và mở thẻ sát mép', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await button(page, 'Tuần').click()
  await button(page, 'Tháng').click()
  await button(page, 'Ngày').click()
  await expect(layer(page)).toHaveCount(0)
  await expect(card(page, 7)).toBeInViewport()
  await card(page, 7).click()
  await expect(button(page, 'Chỉnh sửa')).toBeVisible()
  await shot(page, 'F5.1-mobile')
  const b = (await page.getByRole('dialog').boundingBox())!
  expect(b.x).toBeGreaterThanOrEqual(0)
  expect(b.x + b.width).toBeLessThanOrEqual(390)
  await page.keyboard.press('Escape')
  await expect(card(page, 7)).toBeFocused()
})
// Dừng đồng hồ của riêng các animation lịch để kiểm tra hình học ở cùng một thời điểm.
async function sample(page: Page, name: string, ms: number) {
  await page.waitForFunction(
    () => document.querySelector('[data-motion]')?.getAnimations({ subtree: true }).length,
    undefined,
    { timeout: 2500 },
  )
  const result = await layer(page).evaluate((el) => {
    const animations = el
      .parentElement!.getAnimations({ subtree: true })
      .filter((a) => a.id === 'calendar')
    const duration = Math.max(...animations.map((a) => Number(a.effect!.getTiming().duration)))
    for (const a of animations) {
      a.pause()
      a.currentTime = duration * 0.24
    }
    return {
      duration,
      name: el.getAttribute('data-motion'),
      direction: el.getAttribute('data-direction'),
      keys: [...el.querySelectorAll('[data-flight]')].map((card) =>
        card.getAttribute('data-flight'),
      ),
    }
  })
  console.log(result)
  expect(result.name).toBe(name)
  expect(result.duration).toBe(ms)
  return result
}
test('F5.1 đổi chế độ đúng neo và thời lượng, đảo chiều giữa chừng', async ({ page }) => {
  await open(page)
  for (const [view, name, duration] of [
    ['Ngày', 'day-week', 390],
    ['Tháng', 'day-month', 520],
    ['Tuần', 'week-month', 475],
  ] as const) {
    await button(page, view).click()
    const result = await sample(page, name, duration)
    expect(result.keys).toContain('6:2026-12-16')
    await shot(page, 'F5.1-' + name, 'allow')
    await expect(layer(page)).toHaveCount(1)
    await expect(button(page, '16/12/2026')).toHaveAttribute('aria-pressed', 'true')
  }
  await button(page, 'Tháng').click()
  await button(page, 'Tuần').click()
  await expect(layer(page)).toHaveCount(0)
  await expect(card(page, 6)).toHaveCount(1)
  await card(page, 6).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})
test('F5.1 hai kỳ liên tiếp, đảo hướng và hủy khi cuộn', async ({ page }) => {
  await open(page)
  await button(page, 'Kỳ sau').click()
  await button(page, 'Kỳ sau').click()
  expect((await sample(page, 'period', 295)).direction).toBe('1')
  await expect(button(page, '30/12/2026')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Kỳ trước').click()
  expect((await sample(page, 'period', 295)).direction).toBe('-1')
  await grid(page).evaluate((el) => (el.scrollTop += 80))
  await expect(layer(page)).toHaveCount(0)
  await button(page, 'Kỳ trước').click()
  await expect(card(page, 6)).toHaveCount(1)
  await expect(layer(page)).toHaveCount(0)
})
test('F5.6 M0 quỹ đạo, sao chổi và cung lịch kế tiếp theo bộ lọc', async ({ page }) => {
  await open(page)
  await expect(page.locator('[data-orbit]')).toBeVisible({ timeout: 2000 })
  await expect(page.locator('[data-comet]')).toBeVisible()
  await expect(grid(page).getByText('13:25', { exact: true })).toBeVisible()
  await expect(card(page, 7).locator('[data-arc]')).toBeVisible()
  await card(page, 7).hover()
  await shot(page, 'F5.6-M0')
  await page.getByRole('checkbox', { name: 'Nhóm SOA' }).uncheck()
  await expect(card(page, 8).locator('[data-arc]')).toHaveCount(1)
  await button(page, 'Kỳ trước').click()
  await expect(page.locator('[data-comet],[data-arc]')).toHaveCount(0)
})
test('F5.6 bật giảm chuyển động giữa lúc đổi chế độ và đổi theme', async ({ page }) => {
  await open(page)
  await button(page, 'Tháng').click()
  await sample(page, 'week-month', 475)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(layer(page)).toHaveCount(0)
  await button(page, 'Tuần').click()
  await expect(card(page, 6)).toHaveCount(1)
  await expect(layer(page)).toHaveCount(0)
  await button(page, 'Đổi sáng tối').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('[data-eclipse]')).toHaveCount(0)
  await shot(page, 'F5.6-reduced')
})
test('F5.6 nhật thực từ nút và kết thúc ngay khi bật giảm chuyển động', async ({ page }) => {
  await open(page)
  const toggle = button(page, 'Đổi sáng tối')
  const b = (await toggle.boundingBox())!
  await toggle.click()
  await page.waitForFunction(
    () => document.getAnimations().some((a) => a.id === 'eclipse'),
    undefined,
    { timeout: 2000 },
  )
  const state = await page.evaluate(() => {
    const a = document.getAnimations().find((a) => a.id === 'eclipse')!
    a.pause()
    a.currentTime = 160
    const effect = a.effect as KeyframeEffect
    return {
      duration: effect.getTiming().duration,
      path: String(effect.getKeyframes()[0].clipPath),
    }
  })
  console.log(state, b)
  expect(state.duration).toBe(320)
  expect(state.path).toContain(b.x + b.width / 2 + 'px ' + (b.y + b.height / 2) + 'px')
  await shot(page, 'F5.6-eclipse', 'allow')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('[data-eclipse]')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await toggle.click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})
test('F5.6 không hỗ trợ View Transitions vẫn đổi theme', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(document, 'startViewTransition', { value: undefined }),
  )
  await open(page)
  await button(page, 'Đổi sáng tối').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('[data-eclipse]')).toHaveCount(0)
})

test('F5.6 vẫn đổi theme khi trình duyệt chưa chụp xong giao diện', async ({ page }) => {
  await page.addInitScript(() => {
    const capture = new Promise<void>(() => {})
    Object.defineProperty(document, 'startViewTransition', {
      value: () => ({
        ready: capture,
        finished: capture,
        skipTransition() {},
      }),
    })
  })
  await open(page)
  await button(page, 'Đổi sáng tối').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark', { timeout: 1000 })
  await expect(page.locator('[data-eclipse]')).toHaveCount(0)
})

test('F5.6 đảo theme liên tiếp, lưu đúng lựa chọn cuối và không còn lớp nhật thực', async ({
  page,
}) => {
  await open(page)
  const toggle = button(page, 'Đổi sáng tối')
  const rapidThemes = await toggle.evaluate((control: HTMLButtonElement) => {
    control.click()
    return Array.from({ length: 3 }, () => {
      control.click()
      return document.documentElement.dataset.theme
    })
  })
  expect(rapidThemes).toEqual(['light', 'dark', 'light'])
  await expect(page.locator('[data-eclipse]')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await toggle.click()
  await expect(page.locator('[data-eclipse]')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await card(page, 7).click()
  await expect(button(page, 'Chỉnh sửa')).toBeVisible()
})

test('F5.1 đổi thời lượng bằng CSS, hủy khi đổi kích thước và khi đổi lọc', async ({ page }) => {
  await open(page)
  await page.addStyleTag({ content: ':root {--duration-week-month: .72s; --duration-period:0ms}' })
  await button(page, 'Tháng').click()
  await sample(page, 'week-month', 720)
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(layer(page)).toHaveCount(0)
  await button(page, 'Tuần').click()
  await sample(page, 'week-month', 720)
  await page.getByRole('checkbox', { name: 'Cá nhân' }).uncheck()
  await expect(layer(page)).toHaveCount(0)
  await expect(card(page, 6)).toHaveCount(0)
  await button(page, 'Kỳ trước').click()
  await expect(button(page, '09/12/2026')).toHaveAttribute('aria-pressed', 'true')
  await expect(layer(page)).toHaveCount(0)
})
