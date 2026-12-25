import { test, expect, type Page } from '@playwright/test'
import { shot } from './proof'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
test.use({ viewport: { width: 1440, height: 1024 } })
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T13:25:00+07:00'))
  await page.goto('/')
  await expect(button(page, 'Hôm nay')).toBeVisible()
})
test('F5.6 đổi kỳ, chế độ, lịch nhỏ và thanh bên', async ({ page: p }) => {
  const press = (key: string) => p.keyboard.press(key)
  for (const [key, date] of [
    ['d', '17/12/2026'],
    ['w', '24/12/2026'],
    ['m', '24/01/2027'],
  ]) {
    await press(key)
    await press('ArrowRight')
    await expect(button(p, date)).toHaveAttribute('aria-pressed', 'true')
  }
  await press('ArrowLeft')
  await expect(button(p, '24/12/2026')).toHaveAttribute('aria-pressed', 'true')
  await press('t')
  await button(p, '16/12/2026').focus()
  await press('ArrowLeft')
  await expect(button(p, '15/12/2026')).toBeFocused()
  await press('ArrowDown')
  await expect(button(p, '22/12/2026')).toBeFocused()
  for (const state of ['false', 'true']) {
    await press('Control+Backslash')
    await expect(button(p, 'Thanh bên')).toHaveAttribute('aria-expanded', state)
  }
})
test('F5.6 IME và phím so phiên bản không bị chặn', async ({ page: p }) => {
  const result = await p.evaluate(() => {
    const events = [
      { key: 'n', isComposing: true },
      { key: '/', keyCode: 229 },
      { key: 'm', repeat: true },
      { key: 'd', altKey: true },
      ...Array.from('123456', (key) => ({ key })),
    ]
    return events.every((init) =>
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true }),
      ),
    )
  })
  expect(result).toBe(true)
  await p.keyboard.press('/')
  const input = p.getByRole('textbox')
  await expect(input).toBeFocused()
  await p.keyboard.type('ndwtm/?')
  await input.fill('Họp nhóm')
  await expect(input).toHaveValue('Họp nhóm')
  await p.keyboard.press('Escape')
  await p.keyboard.press('n')
  await expect(p.getByLabel('Tiêu đề', { exact: true })).toBeFocused()
})
test('F5.6 trợ giúp từ cài đặt và giảm motion', async ({ page: p }) => {
  await button(p, 'Cài đặt').click()
  const link = p.getByRole('button', { name: /Phím tắt/ })
  await link.click()
  await expect(p.locator('dl dt').first()).toHaveCSS('animation-name', 'none')
  await p.keyboard.press('Escape')
  await expect(link).toBeFocused()
})
test('F5.6 trợ giúp, focus, drawer màn hẹp', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await button(p, 'Hôm nay').focus()
  await p.keyboard.press('?')
  await expect(p.getByRole('dialog', { name: 'Phím tắt' })).toBeVisible()
  await p.keyboard.press('n')
  await expect(p.locator('dialog')).toHaveCount(1)
  await shot(p, 'F5.6-help')
  await p.keyboard.press('Escape')
  await expect(button(p, 'Hôm nay')).toBeFocused()
  await p.setViewportSize({ width: 390, height: 844 })
  await expect(p.locator('aside')).toHaveCount(0)
  await p.keyboard.press('Control+Backslash')
  await expect(p.getByRole('dialog')).toBeVisible()
  await p.keyboard.press('Control+Backslash')
  await expect(p.locator('dialog')).toHaveCount(0)
  await p.keyboard.press('?')
  await expect(p.getByText('Hoàn tác dời lịch')).toBeInViewport()
  await shot(p, 'F5.6-mobile')
})
