import { render, screen, act } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { test, expect, vi } from 'vitest'
import { ExampleForm } from '../src/pages/ExampleForm'

test('giữ nháp tiếng Việt, chặn gửi lặp và cho thử lại', async () => {
  const user = userEvent.setup()
  let fail!: () => void
  const save = vi.fn(
    () =>
      new Promise<void>((_, reject) => {
        fail = () => reject(Error())
      }),
  )
  render(<ExampleForm save={save} />)
  const field = screen.getByLabelText('Tiêu đề')
  await user.type(field, '  {Enter}')
  expect(field.getAttribute('aria-invalid')).toBe('true')
  expect(document.getElementById(field.getAttribute('aria-describedby')!)?.textContent).toContain(
    'Nhập',
  )
  await user.clear(field)
  await user.type(field, 'Họp nhóm với Khánh{Enter}{Enter}')
  const button = screen.getByRole('button', { name: /Đang lưu/ })
  await user.dblClick(button)
  expect(save).toHaveBeenCalledTimes(1)
  expect(save).toHaveBeenCalledWith('Họp nhóm với Khánh')
  await act(async () => fail())
  expect(screen.getByRole('alert').textContent).toContain('thử lại')
  expect((field as HTMLInputElement).value).toBe('Họp nhóm với Khánh')
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(save).toHaveBeenCalledTimes(2)
})
