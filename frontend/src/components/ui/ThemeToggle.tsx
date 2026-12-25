import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../../hooks/useTheme'
import { IconButton } from './Controls'
import css from './themeToggle.module.css'

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  return (
    <IconButton label="Đổi sáng tối" aria-pressed={theme === 'dark'} onClick={toggleTheme}>
      <span className={css.icons} data-theme-icon={theme} aria-hidden="true">
        <Moon size={18} className={css.moon} />
        <Sun size={18} className={css.sun} />
      </span>
    </IconButton>
  )
}
