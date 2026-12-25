import { expect, test } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useTheme } from '../src/hooks/useTheme'
test('theme ban đầu và lựa chọn sau khi mở lại', () => {
  document.documentElement.dataset.theme = 'dark'
  const { result, unmount } = renderHook(useTheme)
  expect(result.current.theme).toBe('dark')
  act(() => result.current.toggleTheme())
  expect(localStorage.getItem('astral.theme')).toBe('light')
  expect(document.documentElement.dataset.theme).toBe('light')
  unmount()
  expect(renderHook(useTheme).result.current.theme).toBe('light')
})
