import { test, expect, type Page } from '@playwright/test'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const groupLink = (p: Page, name: string) =>
  p.getByRole('group', { name: 'Danh sách nhóm' }).getByRole('link', { name, exact: true })

test('Ghi chú theo loại, tìm theo tên sự kiện và quyền thành viên', async ({ page: p }) => {
  await p.goto('/notes')
  const cards = p.getByRole('article')
  const search = p.getByRole('searchbox', { name: 'Tìm ghi chú' })
  await expect(p.locator('main header input')).toHaveCount(1)
  await expect(p.locator('aside').getByRole('button', { name: 'Viết ghi chú' })).toBeVisible()
  for (const [title, field, id] of [
    ['Riêng', '', ''],
    ['Buổi học', 'Sự kiện', '1'],
    ['Họp định kỳ', 'Sự kiện', '7'],
    ['Kế hoạch chung', 'Nhóm', '10'],
  ]) {
    await button(p, 'Viết ghi chú').click()
    await p.getByLabel('Nội dung', { exact: true }).fill(title)
    if (field) await p.getByRole('combobox', { name: field, exact: true }).selectOption(id)
    await button(p, 'Lưu ghi chú').click()
    await expect(cards.filter({ hasText: title })).toBeVisible()
  }
  await button(p, 'Cá nhân').click()
  await expect(cards).toHaveCount(2)
  await expect(cards.filter({ hasText: 'Buổi học' })).toBeVisible()
  await search.fill('HỌP NHÓM SOA')
  await expect(cards).toHaveCount(0)
  await button(p, 'Nhóm').click()
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText('Họp định kỳ')
  await search.clear()
  await expect(cards).toHaveCount(2)
  await button(p, 'Xóa bộ lọc').click()
  await expect(cards).toHaveCount(4)
  await button(p, 'Cài đặt').click()
  await p.getByLabel('Tài khoản mẫu').selectOption('102')
  await button(p, 'Áp dụng').click()
  await button(p, 'Nhóm').click()
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText('Kế hoạch chung')
  await expect(button(p, 'Chỉnh sửa')).toHaveCount(0)
  await expect(button(p, 'Xóa')).toHaveCount(0)
})

test('Tạo từ trang chi tiết không đổi tên nhóm cũ và không giữ hộp thoại khi chuyển nhóm', async ({
  page: p,
}) => {
  await p.goto('/groups/10')
  const name = 'Nhóm học kỳ mới ' + 'A'.repeat(50)
  await expect(groupLink(p, 'Nhóm SOA')).toHaveAttribute('aria-current', 'page')
  await button(p, 'Tạo nhóm').click()
  await expect(p.getByLabel('Tên nhóm')).toHaveValue('')
  await p.getByLabel('Tên nhóm').fill(name)
  await button(p, 'Lưu nhóm').click()
  await expect(groupLink(p, name)).toBeVisible()
  await expect(p.getByRole('heading', { level: 1 })).toHaveText('Nhóm SOA')
  await expect(p).toHaveURL('/groups/10')
  await groupLink(p, name).click()
  await expect(groupLink(p, name)).toHaveAttribute('aria-current', 'page')
  await button(p, 'Xóa nhóm').click()
  await p.goBack()
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(groupLink(p, 'Nhóm SOA')).toHaveAttribute('aria-current', 'page')
  await groupLink(p, 'Nhóm học HSK').click()
  await expect(button(p, 'Đổi tên')).toHaveCount(0)
  await expect(button(p, 'Xóa nhóm')).toHaveCount(0)
  await groupLink(p, name).click()
  await button(p, 'Xóa nhóm').click()
  await button(p, 'Xác nhận xóa').click()
  await expect(p).toHaveURL('/groups')
  await expect(groupLink(p, name)).toHaveCount(0)
  await expect(groupLink(p, 'Nhóm SOA')).toBeVisible()
})

test('Chỉ một thao tác tạo khi thu gọn, đổi kích thước, mở và đóng drawer', async ({ page: p }) => {
  for (const [path, label] of [
    ['/notes', 'Viết ghi chú'],
    ['/groups', 'Tạo nhóm'],
  ]) {
    await p.setViewportSize({ width: 1280, height: 720 })
    await p.goto(path)
    const create = button(p, label)
    await expect(create).toHaveCount(1)
    await button(p, 'Thanh bên').click()
    await expect(p.locator('main header').getByRole('button', { name: label })).toBeVisible()
    await expect(create).toHaveCount(1)
    await button(p, 'Thanh bên').click()
    for (const width of [1120, 768, 767, 701, 390, 360]) {
      await p.setViewportSize({ width, height: 780 })
      await expect(p.locator('aside')).toHaveCount(width >= 768 ? 1 : 0)
      await expect(create).toBeInViewport()
      expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    await button(p, 'Thanh bên').click()
    await expect(create).toHaveCount(1)
    await create.click()
    await expect(p.getByRole('dialog')).toHaveCount(1)
    await expect(p.getByRole('dialog', { name: label })).toBeVisible()
    await p.keyboard.press('Escape')
    await button(p, 'Thanh bên').click()
    if (path === '/notes') {
      await button(p, 'Cá nhân').click()
      await expect(button(p, 'Xóa bộ lọc')).toBeVisible()
    } else {
      await groupLink(p, 'Nhóm SOA').click()
      await expect(p).toHaveURL('/groups/10')
    }
    await expect(p.getByRole('dialog')).toHaveCount(0)
  }
})
