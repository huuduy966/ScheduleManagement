import { test, expect } from '@playwright/test'

// Kiểm tra routing ở chế độ API, không cần tài khoản hoặc máy chủ Google.
test('Callback OAuth không dựng khung và không gửi mã từ tab phụ', async ({ page }) => {
  const calls: string[] = []
  await page.route('**/api/**', (route) => {
    calls.push(route.request().method())
    return route.abort()
  })
  for (const path of ['/sync', '/profile']) {
    for (const reply of ['code=test-code', 'error=access_denied']) {
      await page.goto(path + '?state=shell-test&' + reply)
      await expect(page.getByRole('status')).toContainText('Quay lại tab Astral')
      await expect(page.locator('aside,main')).toHaveCount(0)
      await expect(page).toHaveURL(path)
    }
  }
  expect(calls).toEqual([])
})

test('Vào Hồ sơ trực tiếp qua đăng nhập không tải sự kiện lịch', async ({ page }) => {
  const calls: string[] = []
  await page.route('**/api/**', (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    calls.push(req.method() + ' ' + path)
    if (path === '/api/auth/login')
      return route.fulfill({
        json: {
          accessToken: 'test',
          refreshToken: 'test',
          tokenType: 'bearer',
          hetHanLuc: new Date(Date.now() + 3600000).toISOString(),
          nguoiDung: {
            maND: 12,
            hoTen: 'Hoàng An',
            email: 'an@example.test',
            daLienKetGoogle: false,
            emailGoogle: null,
          },
        },
      })
    return route.fulfill({ json: [] })
  })
  await page.goto('/profile')
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
  await expect(page.locator('aside')).toHaveCount(0)
  await page.getByLabel('Email').fill('an@example.test')
  await page.getByLabel('Mật khẩu').fill('sample123')
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
  await expect(page).toHaveURL('/profile')
  await expect(page.getByLabel('Họ và tên')).toHaveValue('Hoàng An')
  await expect(page.locator('aside')).toContainText('an@example.test')
  expect(calls).toEqual(['POST /api/auth/login', 'GET /api/groups'])
})
