import { test, expect } from '@playwright/test'
import { shot } from './proof'
test('F6.3 tạo nhóm, sửa, chia sẻ, thành viên và xóa', async ({ page: p }) => {
  const click = (name: string) => p.getByRole('button', { name, exact: true }).click()
  await p.goto('/groups')
  await click('Tạo nhóm')
  await p.getByLabel('Tên nhóm').fill('Astral')
  await click('Lưu nhóm')
  await p
    .getByRole('main')
    .getByRole('link', { name: /Astral/ })
    .click()
  await p.getByLabel('Mở lịch chung').check()
  await click('Đổi tên')
  await p.getByLabel('Tên nhóm').fill('Astral 6')
  await click('Lưu nhóm')
  await expect(p.getByLabel('Mở lịch chung')).toBeChecked()
  await p.getByLabel('Email', { exact: true }).fill('102@example.test')
  await click('Thêm thành viên')
  await p.getByLabel('Mã người dùng').fill('103')
  await click('Thêm thành viên')
  await expect(p.getByText('103@example.test', { exact: true })).toBeVisible()
  await shot(p, 'F6.3-group')
  await click('Gỡ 102')
  await click('Xác nhận xóa')
  await click('Xóa nhóm')
  await click('Xác nhận xóa')
  await expect(p).toHaveURL(/groups$/)
  await expect(p.getByText('Astral 6')).toHaveCount(0)
})

test('F6.4 F6.5 gỡ 102 khi đang xem, đổi 104 và quay lại', async ({ page: p }) => {
  test.skip(process.env.TEST_BUILD === '1', 'Giả lập thay đổi quyền từ module Vite dev')
  await p.clock.setFixedTime(new Date('2026-12-16T13:25:00+07:00'))
  await p.route('**/src/mocks/eventService.ts', (r) =>
    r.fulfill({
      contentType: 'text/javascript',
      body: `
 import {createMock as real} from '/src/mocks/eventService.ts?original'
 export function createMock(seed){
 const db=real(seed)
 window.addEventListener('revoke',()=>db.teams.kick(101,10,102))
 return db
 }`,
    }),
  )
  const click = (name: string) => p.getByRole('button', { name, exact: true }).click()
  async function account(id: string) {
    await click('Cài đặt')
    await p.getByRole('combobox', { name: 'Tài khoản mẫu' }).selectOption(id)
    await click('Áp dụng')
  }
  await p.goto('/')
  await account('102')
  await p.getByRole('link', { name: 'Ghi chú' }).click()
  await click('Viết ghi chú')
  await p.getByRole('combobox', { name: 'Sự kiện' }).selectOption('7')
  await p.getByLabel('Nội dung').fill('Riêng của 102')
  await click('Lưu ghi chú')
  await p.getByRole('link', { name: 'Lịch trình' }).click()
  await p.locator('[data-id="7"]').click()
  await expect(p.getByRole('dialog')).toContainText('Họp nhóm SOA')
  await expect(p.getByRole('button', { name: 'Chỉnh sửa' })).toHaveCount(0)
  await shot(p, 'F6.5-before')
  await p.evaluate(() => window.dispatchEvent(new Event('revoke')))
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(p.locator('body')).not.toContainText('Họp nhóm SOA')
  await shot(p, 'F6.5-after')
  await p.keyboard.press('/')
  await p.getByRole('textbox').fill('SOA')
  await expect(p.getByText('Không tìm thấy sự kiện.')).toBeVisible()
  await p.keyboard.press('Escape')
  await account('104')
  await p.goBack()
  await expect(p.getByRole('button', { name: 'Viết ghi chú', exact: true })).toBeVisible()
  await expect(p.locator('body')).not.toContainText('Riêng của 102')
  await expect(p.locator('body')).not.toContainText('Họp nhóm SOA')
})

test('F6.4 liên kết nhóm cho thành viên và người ngoài', async ({ page: p }) => {
  await p.goto('/groups/10')
  await expect(p.getByText('102@example.test')).toBeVisible()
  for (const id of ['102', '104']) {
    await p.getByRole('link', { name: 'Lịch trình' }).click()
    await p.getByRole('button', { name: 'Cài đặt' }).click()
    await p.getByLabel('Tài khoản mẫu').selectOption(id)
    await p.getByRole('button', { name: 'Áp dụng' }).click()
    await p.getByRole('link', { name: 'Nhóm của tôi' }).click()
    await expect(p.getByRole('button', { name: 'Tạo nhóm' })).toBeVisible()
    if (id === '102') {
      await p.getByRole('main').getByRole('link', { name: 'Nhóm SOA' }).click()
      await expect(p.getByText(/Bạn là thành viên/)).toBeVisible()
    } else {
      await expect(p.getByText('Nhóm SOA')).toHaveCount(0)
      await p.goBack()
      await p.goBack()
      await expect(p.getByRole('alert')).toContainText('không còn quyền')
    }
    await expect(p.getByText('102@example.test')).toHaveCount(0)
    await expect(p.getByRole('button', { name: 'Đổi tên' })).toHaveCount(0)
  }
})
