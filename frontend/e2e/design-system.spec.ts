import { test, expect } from '@playwright/test'
import { shot } from './proof'
const production = process.env.TEST_BUILD === '1'
test('F2.1 design system', async ({ page }) => {
  await page.goto('/design-system')
  if (production) {
    await expect(page.getByRole('heading', { name: /Tháng|Astral/ }).first()).toBeVisible()
    await expect(page.getByText('Thử điều khiển')).toHaveCount(0)
    return
  }
  await expect(page.getByText('Thử điều khiển')).toBeVisible()
  await page.getByRole('button', { name: 'Xem trợ giúp' }).hover()
  await expect(page.getByRole('tooltip')).toBeVisible()
  await shot(page, 'F2.1')
})
test.describe('development', () => {
  test.skip(production)
  test('F2.3 keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/design-system')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const press = (key: string) => page.keyboard.press(key)
    const open = button('Mở hộp thoại')
    await open.focus()
    await press('Enter')
    const field = page.getByLabel('Nội dung nháp')
    await expect(field).toBeFocused()
    await field.fill('Bài tập lớn')
    await press('Shift+Tab')
    await expect(button('Đóng')).toBeFocused()
    await press('Tab')
    await expect(field).toBeFocused()
    await press('Tab')
    await press('Enter')
    await expect(button('Giữ lại')).toBeFocused()
    await press('Escape')
    await expect(button('Bỏ nháp')).toBeFocused()
    await expect(field).toHaveValue('Bài tập lớn')
    await press('Escape')
    await button('Bỏ bản nháp').click()
    await expect(open).toBeFocused()
    await button('Xem chi tiết').click()
    const popup = page.getByRole('dialog')
    const box = await popup.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(360)
    expect(box!.y + box!.height).toBeLessThanOrEqual(800)
    await shot(page, 'F2.3')
    await button('Đóng').click()
    await expect(button('Xem chi tiết')).toBeFocused()
  })
  test('F2.4 retry without motion', async ({ page }) => {
    await page.goto('/design-system')
    for (const state of ['Đang tải', 'Trống', 'Lỗi mạng']) {
      await page.getByRole('button', { name: state, exact: true }).click()
      await shot(page, 'F2.4-' + state.replaceAll(' ', '-'))
    }
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByText('Đã tải lại')).toBeVisible()
    await page.getByLabel('Tiêu đề').fill('Lịch ôn tập')
    await page.getByRole('button', { name: 'Lưu', exact: true }).click()
    await expect(page.getByText('Đã lưu bản mẫu')).toBeVisible()
  })
})
