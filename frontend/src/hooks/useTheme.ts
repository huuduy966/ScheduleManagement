import { useState } from 'react'
export function useTheme() {
  const root = document.documentElement
  const [theme, setTheme] = useState(root.dataset.theme === 'dark' ? 'dark' : 'light')
  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    root.dataset.theme = next
    root.style.colorScheme = next
    setTheme(next)
    try {
      localStorage.setItem('astral.theme', next)
    } catch {
      /* Phiên riêng tư vẫn đổi màu được. */
    }
  }
  return { theme, toggleTheme }
}
