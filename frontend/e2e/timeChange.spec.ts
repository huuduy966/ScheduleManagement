import { test, expect, type Page } from '@playwright/test'
import { shot } from './proof'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const card = (p: Page, id = 6) =>
  p.getByRole('region', { name: 'Lưới lịch' }).locator('[data-id="' + id + '"]')
const undo = (p: Page) => button(p, 'Hoàn tác')
async function open(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-16T13:25:00+07:00'))
  await page.goto('/')
  await expect(card(page)).toBeInViewport()
  await page.evaluate(() => document.fonts.ready)
}
async function drag(page: Page, cancel = false, id = 6) {
  const r = (await card(page, id).boundingBox())!
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 58, { steps: 9 })
  if (cancel) await page.keyboard.press('Escape')
  await page.mouse.up()
}
test.use({ viewport: { width: 1440, height: 1024 }, reducedMotion: 'no-preference' })
test('F5.4 Esc, Hoàn tác bằng nút và Ctrl+Z, không hoàn tác xóa', async ({ page }) => {
  await open(page)
  await drag(page, true)
  await expect(undo(page)).toHaveCount(0)
  await expect(card(page)).toContainText('08:00 – 10:00')
  for (const key of [false, true]) {
    await drag(page)
    await expect(card(page)).toContainText('09:00 – 11:00')
    await expect(undo(page)).toBeVisible({ timeout: 2500 })
    if (key) await page.keyboard.press('Control+z')
    else {
      await shot(page, 'F5.4-moved')
      await undo(page).click()
    }
    await expect(card(page)).toContainText('08:00 – 10:00')
    await expect(page.getByRole('status').filter({ hasText: /Đã hoàn tác/ })).toBeVisible()
    await expect(undo(page)).toHaveCount(0)
    await shot(page, 'F5.4-restored')
  }
  await card(page).click()
  await button(page, 'Xóa').click()
  await expect(page.getByText(/không thể hoàn tác/i)).toBeVisible()
  await button(page, 'Xóa sự kiện').click()
  await expect(card(page)).toHaveCount(0)
  await expect(undo(page)).toHaveCount(0)
})
test('F5.4 Ctrl+Z không chiếm phím nhập hoặc hoàn tác sau đổi tài khoản', async ({ page }) => {
  await open(page)
  await drag(page)
  await expect(undo(page)).toBeVisible()
  await page.keyboard.press('n')
  const input = page.getByLabel('Tiêu đề', { exact: true })
  await input.pressSequentially('Astral')
  await input.press('Control+z')
  await expect(input).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(card(page)).toContainText('09:00 – 11:00')
  await drag(page)
  await expect(undo(page)).toBeVisible()
  await button(page, 'Cài đặt').click()
  await page.getByLabel('Tài khoản mẫu').selectOption('102')
  await button(page, 'Áp dụng').click()
  await page.keyboard.press('Control+z')
  await expect(card(page)).toHaveCount(0)
  await expect(undo(page)).toHaveCount(0)
})
test.describe('Chạm', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 360, height: 800 },
    reducedMotion: 'reduce',
  })
  test('F5.4 chạm Hoàn tác ở 360 px tối khi giảm chuyển động', async ({ page }) => {
    await open(page)
    await button(page, 'Đổi sáng tối').tap()
    const r = (await card(page).boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await expect(page.locator('[data-preview]')).toBeVisible()
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y + 58 }],
    })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(undo(page)).toBeInViewport()
    await expect(card(page)).toContainText('09:00 – 11:00')
    expect((await undo(page).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await shot(page, 'F5.4-dark')
    await undo(page).tap()
    await expect(card(page)).toContainText('08:00 – 10:00')
  })
})

// Chỉ thay lớp dịch vụ mẫu khi chạy Vite dev. Các màn hình và hook dùng nguyên mã ứng dụng.
test.describe('M5', () => {
  test.skip(process.env.TEST_BUILD === '1', 'Vite dev cung cấp từng module để giả lập lỗi.')
  async function simulate(page: Page, scenario: 'undo' | 'lost' | 'denied', wait?: Promise<void>) {
    const timeline: string[] = []
    await page.exposeFunction('recordStep', async (step: string) => {
      timeline.push(step)
      console.log(step)
      if (step === 'PUT đã ghi') await wait
    })
    await page.route('**/src/mocks/eventService.ts', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `
        import {createMock as real} from '/src/mocks/eventService.ts?original'
        import {problem} from '/src/services/eventService.ts'
        export function createMock(seed) {
          const db=real(seed)
          const scenario='${scenario}'
          const key=scenario==='denied'?'groups':'personal'
          const factory=db[key]
          let count=0, revoked=false
          db[key]=user=>{
            const api=factory(user)
            return {
              ...api,
              async list(range){
                const rows=await api.list(range)
                if(count)await window.recordStep('GET danh sách')
                return revoked?rows.filter(row=>row.maNhom!==10):rows
              },
              async get(id){
                await window.recordStep('GET '+id)
                return api.get(id)
              },
              async update(id,body) {
                count++
                await window.recordStep('PUT '+id+' '+body.gioBatDau)
                if(scenario==='denied'){
                  revoked=true
                  await window.recordStep('403')
                  throw problem(403)
                }
                if(scenario==='undo' && count===2){
                  await window.recordStep('422')
                  throw problem(422)
                }
                const result=await api.update(id,body)
                await window.recordStep('PUT đã ghi')
                if(scenario==='lost')throw Error('Mất phản hồi')
                return result
              },
            }
          }
          return db
        }
      `,
      }),
    )
    await open(page)
    return timeline
  }
  test('F5.4 lỗi thao tác bù, báo lỗi và tải lại mốc đã lưu', async ({ page }) => {
    const log = await simulate(page, 'undo')
    await drag(page)
    await undo(page).click()
    await expect(page.getByRole('alert')).toContainText('Không thể hoàn tác')
    await expect(undo(page)).toHaveCount(0)
    await expect(card(page)).toContainText('09:00 – 11:00')
    expect(log.filter((row) => row.startsWith('PUT 6 '))).toHaveLength(2)
    expect(log.slice(-2)).toEqual(['422', 'GET danh sách'])
    await shot(page, 'F5.4-rejected')
  })
  test('F5.5 đổi bộ lọc khi trả lời chậm và mất phản hồi sau PUT', async ({ page }) => {
    let resume!: () => void
    const hold = new Promise<void>((resolve) => {
      resume = resolve
    })
    const log = await simulate(page, 'lost', hold)
    await drag(page)
    await expect.poll(() => log.at(-1)).toBe('PUT đã ghi')
    await expect(card(page)).toBeDisabled()
    await shot(page, 'F5.5-pending')
    const filter = page.getByRole('checkbox', { name: 'Cá nhân' })
    await filter.uncheck()
    resume()
    await expect.poll(() => log.at(-1)).toBe('GET danh sách')
    await expect(page.getByText('Đang tải lịch…')).toHaveCount(0)
    await expect(card(page)).toHaveCount(0)
    await expect(undo(page)).toHaveCount(0)
    await shot(page, 'F5.5-hidden')
    await filter.check()
    await expect(card(page)).toContainText('09:00 – 11:00')
    expect(log.filter((row) => row.startsWith('PUT 6 '))).toHaveLength(1)
    expect(log.slice(-2)).toEqual(['GET 6', 'GET danh sách'])
  })
  test('F5.5 phản hồi cũ không đóng bản nháp mới', async ({ page }) => {
    let resume!: () => void
    const hold = new Promise<void>((resolve) => {
      resume = resolve
    })
    const log = await simulate(page, 'lost', hold)
    await drag(page)
    await expect.poll(() => log.at(-1)).toBe('PUT đã ghi')
    await page.keyboard.press('n')
    const title = page.getByLabel('Tiêu đề', { exact: true })
    await title.fill('Lịch mới đang soạn')
    resume()
    await expect.poll(() => log.at(-1)).toBe('GET danh sách')
    await expect(page.locator('[data-id="6"]')).toContainText('09:00 – 11:00')
    await expect(title).toHaveValue('Lịch mới đang soạn')
    await shot(page, 'F5.5-draft')
  })
  test('F5.5 mất quyền đọc nhóm trong lúc dời, dọn thẻ và tìm kiếm', async ({ page }) => {
    const log = await simulate(page, 'denied')
    await drag(page, false, 7)
    await expect(page.getByRole('alert')).toContainText('quyền')
    await expect(card(page, 7)).toHaveCount(0)
    await expect(undo(page)).toHaveCount(0)
    await expect(page.locator('[title*="Họp nhóm SOA"]')).toHaveCount(0)
    await expect(page.getByText(/35 phút/)).toHaveCount(0)
    await expect(page.locator('[aria-label="Lịch nhỏ"] [data-color=blue]')).toHaveCount(0)
    expect(log.slice(-2)).toEqual(['403', 'GET danh sách'])
    await shot(page, 'F5.5-denied')
    await button(page, 'Tìm kiếm').click()
    await page.getByRole('textbox').fill('Họp nhóm SOA')
    await expect(page.getByText('Không tìm thấy sự kiện.')).toBeVisible()
  })
})
