import { test, expect, type Page, type Locator } from '@playwright/test'
import { shot } from './proof'

const grid = (p: Page) => p.getByRole('region', { name: 'Lưới lịch' })
const card = (p: Page, id: number) => grid(p).locator('[data-id="' + id + '"]')
const target = (p: Page) => grid(p).locator('[data-preview]')
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const box = async (el: Locator) => (await el.boundingBox())!
async function open(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-16T13:25:00+07:00'))
  await page.goto('/')
  await expect(card(page, 6)).toBeInViewport()
  await page.evaluate(() => document.fonts.ready)
}
async function grab(page: Page, id: number, side = 'center') {
  const r = await box(card(page, id))
  const x = r.x + r.width / 2
  const y = side === 'top' ? r.y + 2 : side === 'bottom' ? r.y + r.height - 2 : r.y + r.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  return { x, y }
}
test.use({ viewport: { width: 1440, height: 1024 }, reducedMotion: 'no-preference' })
test('F5.2 click nhẹ, chuyển ngày, đổi hai mép, sửa lại bằng form', async ({ page }) => {
  await open(page)
  const { x, y } = await grab(page, 6)
  await page.mouse.move(x + 3, y + 4)
  await page.mouse.up()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const col = await box(grid(page).locator('[data-date="2026-12-18"]').last())
  const hour = col.height / 24
  const start = await grab(page, 6)
  await page.mouse.move(col.x + col.width / 2, start.y + hour * 3.75, { steps: 18 })
  await expect(target(page)).toContainText('11:45', { timeout: 3000 })
  await shot(page, 'F5.2-move')
  await page.mouse.up()
  const item = card(page, 6)
  await expect(item).toContainText('11:45 – 13:45')
  await expect(grid(page).locator('[data-date="2026-12-18"] [data-id="6"]')).toHaveCount(1)
  for (const side of ['top', 'bottom']) {
    const p = await grab(page, 6, side)
    await page.mouse.move(p.x, p.y + ((side === 'top' ? -1 : 1) * hour) / 2, { steps: 8 })
    await shot(page, 'F5.2-' + side)
    await page.mouse.up()
    await expect(item).toContainText(side === 'top' ? '11:15 – 13:45' : '11:15 – 14:15')
  }
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await item.click()
  await button(page, 'Chỉnh sửa').click()
  await page.getByLabel('Giờ bắt đầu', { exact: true }).fill('11:45')
  await page.getByLabel('Giờ kết thúc', { exact: true }).fill('13:45')
  await button(page, 'Lưu').click()
  await expect(item).toContainText('11:45 – 13:45')
})
test('F5.2 sát mép tự cuộn, Esc, thả ngoài và lịch chỉ xem', async ({ page }) => {
  await open(page)
  const r = await box(grid(page))
  const scroll = () => grid(page).evaluate((el) => el.scrollTop)
  const before = await scroll()
  const { x } = await grab(page, 6)
  await page.mouse.move(x, r.y + r.height - 8, { steps: 10 })
  await expect.poll(scroll, { timeout: 3000 }).toBeGreaterThan(before + 60)
  await shot(page, 'F5.2-scroll')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(target(page)).toHaveCount(0)
  await grid(page).evaluate((el, top) => (el.scrollTop = top), before)
  await grab(page, 6)
  await page.mouse.move(15, 25, { steps: 6 })
  await page.mouse.up()
  await expect(card(page, 6)).toContainText('08:00 – 10:00')
  const read = await grab(page, 3)
  await page.mouse.move(read.x, read.y + 26)
  await expect(target(page)).toHaveCount(0)
  await page.mouse.up()
  await expect(card(page, 3)).toContainText('09:00 – 10:30')
})
test('F5.2 kéo ngược trên lưới giờ và hàng cả ngày', async ({ page }) => {
  await open(page)
  const col = await box(grid(page).locator('[data-date="2026-12-16"]').last())
  const x = col.x + col.width / 2
  await page.mouse.move(x, col.y + (col.height * 12.5) / 24)
  await page.mouse.down()
  await page.mouse.move(x, col.y + (col.height * 11) / 24, { steps: 10 })
  await page.mouse.up()
  await expect(page.getByLabel('Giờ bắt đầu', { exact: true })).toHaveValue('11:00')
  await expect(page.getByLabel('Giờ kết thúc', { exact: true })).toHaveValue('12:30')
  await page.keyboard.press('Escape')
  const all = await box(grid(page).locator('[data-date="2026-12-16"]').first())
  await page.mouse.move(x, all.y + all.height / 2)
  await page.mouse.down()
  await page.mouse.move(x - 2 * all.width, all.y + all.height / 2, { steps: 10 })
  await shot(page, 'F5.2-days')
  await page.mouse.up()
  await expect(page.getByRole('checkbox', { name: 'Cả ngày' })).toBeChecked()
  await expect(page.getByLabel('Ngày bắt đầu', { exact: true })).toHaveValue('14/12/2026')
  await expect(page.getByLabel('Ngày kết thúc', { exact: true })).toHaveValue('16/12/2026')
})
test.describe('Cảm ứng', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  })
  test('F5.2 F5.3 kéo thẻ bằng chạm, hủy rồi cuộn ngang sát mép trong Tuần tối', async ({
    page,
  }) => {
    await open(page)
    await button(page, 'Đổi sáng tối').tap()
    await button(page, 'Tuần').tap()
    const cdp = await page.context().newCDPSession(page)
    const scroll = () => grid(page).evaluate((el) => el.scrollLeft)
    const initial = await scroll()
    const r = await box(card(page, 6))
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2
    for (const cancel of [true, false]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await expect(target(page)).toBeVisible({ timeout: 2000 })
      for (let i = 1; i <= 6; i++)
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + ((370 - x) * i) / 6, y: y + 10 * i }],
        })
      await expect.poll(scroll, { timeout: 3000 }).toBeGreaterThan(initial + 45)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: 235, y: y + 60 }],
      })
      await expect(target(page)).toContainText('09:00')
      await shot(page, cancel ? 'F5.3-cancel-card' : 'F5.3-dark')
      await cdp.send('Input.dispatchTouchEvent', {
        type: cancel ? 'touchCancel' : 'touchEnd',
        touchPoints: [],
      })
      await expect(target(page)).toHaveCount(0)
      await expect(card(page, 6)).toContainText(cancel ? '08:00 – 10:00' : '09:00 – 11:00')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await grid(page).evaluate((el, left) => (el.scrollLeft = left), initial)
    }
  })
  test('F5.3 vuốt, nhấn giữ 350 ms, pointercancel, tạo đúng một lần', async ({ page }) => {
    await open(page)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', y?: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: y === undefined ? [] : [{ x: 190, y }],
      })
    const scroll = () => grid(page).evaluate((el) => el.scrollTop)
    const before = await scroll()
    await touch('touchStart', 570)
    for (let y = 560; y >= 470; y -= 10) await touch('touchMove', y)
    await page.waitForTimeout(120)
    await touch('touchEnd')
    await expect.poll(scroll).toBeGreaterThan(before + 30)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const r = await box(button(page, 'Tạo lúc 11:00 ngày 16/12'))
    for (const cancel of [true, false]) {
      await touch('touchStart', r.y + 2)
      await page.waitForTimeout(200)
      await expect(target(page)).toHaveCount(0)
      await expect(target(page)).toBeVisible({ timeout: 1500 })
      for (let i = 1; i <= 9; i++) await touch('touchMove', r.y + (i * r.height) / 6)
      await expect(target(page)).toContainText('12:30')
      await shot(page, cancel ? 'F5.3-cancel' : 'F5.3-create')
      await touch(cancel ? 'touchCancel' : 'touchEnd')
      await expect(target(page)).toHaveCount(0)
      await expect(page.getByRole('dialog')).toHaveCount(cancel ? 0 : 1)
    }
    await expect(page.getByLabel('Giờ bắt đầu', { exact: true })).toHaveValue('11:00')
    await expect(page.getByLabel('Giờ kết thúc', { exact: true })).toHaveValue('12:30')
    await page.getByLabel('Tiêu đề', { exact: true }).fill('Thử cảm ứng')
    await shot(page, 'F5.3-form')
    await button(page, 'Lưu').tap()
    await expect(
      grid(page).getByRole('button', { name: /Thử cảm ứng.*11:00 – 12:30/ }),
    ).toHaveCount(1)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await shot(page, 'F5.3-saved')
  })
})
