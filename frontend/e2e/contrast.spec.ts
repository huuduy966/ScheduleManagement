import { test, expect } from '@playwright/test'

test('F1.4 contrast on opaque surfaces', async ({ page }) => {
  await page.goto('/')
  for (const theme of ['light', 'dark']) {
    const ratios = await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme
      const swatch = document.createElement('div')
      document.body.append(swatch)
      function luminance(name: string) {
        swatch.style.color = 'var(--' + name + ')'
        const rgb = getComputedStyle(swatch)
          .color.match(/\d+/g)!
          .map((s) => Number(s) / 255)
        if (rgb.length !== 3) throw Error(name)
        const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const rows: { fg: string; bg: string; ratio: number; min: number }[] = []
      function pair(fg: string, bg: string, min = 4.5) {
        const a = luminance(fg),
          b = luminance(bg)
        rows.push({ fg, bg, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), min })
      }
      for (const bg of [
        'bg-app',
        'bg-sidebar',
        'bg-calendar',
        'bg-dialog',
        'today',
        'weekend',
        'soft',
        'hover',
      ]) {
        for (const fg of ['text-primary', 'text-secondary', 'text-accent', 'error']) pair(fg, bg)
        pair('color-orbit', bg, 3)
        pair('border-control', bg, 3)
      }
      pair('on-primary', 'color-primary')
      for (const key of ['personal', 'blue', 'green', 'orange']) {
        pair('event-' + key + '-text', 'event-' + key + '-bg')
        pair('on-primary', 'event-' + key + '-text', 3)
      }
      swatch.remove()
      return rows
    }, theme)
    for (const { fg, bg, ratio, min } of ratios) {
      console.log(theme, fg, bg, ratio.toFixed(2), min)
      expect.soft(ratio, theme + ' ' + fg + ' on ' + bg).toBeGreaterThanOrEqual(min)
    }
  }
})
