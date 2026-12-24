import { test, expect } from '@playwright/test'

test('F1.4 contrast on rendered M0 including gradients', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T13:25:00+07:00'))
  await page.setViewportSize({ width: 1440, height: 1024 })
  await page.goto('/')
  const trigger = page.getByRole('button', { name: 'Thanh bên' })
  await trigger.waitFor()
  for (const theme of ['light', 'dark']) {
    await page.locator('html').evaluate((root, t) => (root.dataset.theme = t), theme)
    await page.evaluate(() => document.fonts.ready)
    await trigger.focus()
    const pixels = (await page.screenshot()).toString('base64')
    const rows = await page.evaluate(async (data) => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + data
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      function luminance(rgb: number[]) {
        const [r, g, b] = rgb
          .map((value) => value / 255)
          .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      function sample(name: string, selector: string, x: number, y: number, focus = false) {
        const el = document.querySelector(selector)!
        const box = el.getBoundingClientRect()
        const css = getComputedStyle(el)
        // Viền focus rộng 2px, cách nút 2px. Đo trực tiếp giữa viền và nền ngay bên ngoài.
        const px = Math.round(focus ? box.left - 6 : x < 0 ? box.right + x : box.left + x)
        const py = Math.round(box.top + y)
        const fg = focus
          ? Array.from(ctx.getImageData(px + 3, py, 1, 1).data.slice(0, 3))
          : css.color.match(/\d+/g)!.map(Number)
        const bg = Array.from(ctx.getImageData(px, py, 1, 1).data.slice(0, 3))
        const a = luminance(fg),
          b = luminance(bg)
        return {
          name,
          fg: fg.join(','),
          bg: bg.join(','),
          px,
          py,
          ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
          min: focus ? 3 : 4.5,
        }
      }
      return [
        sample('focus', '[aria-label="Thanh bên"]', 0, 18, true),
        sample('toolbar', 'main h1 + p', -2, 6),
        sample('greeting', 'aside header strong', -1, 2),
        sample('create', 'aside button', 12, 16),
        sample('personal', 'main button[data-color=personal]', 3, 14),
        sample('green', 'main button[data-color=green]', 3, 16),
        sample('next-left', 'main button[data-next=true]', 4, 20),
        sample('next-right', 'main button[data-next=true]', -6, 34),
        sample('active-day', 'main [data-active=true] strong', 3, 12),
      ]
    }, pixels)
    for (const item of rows) {
      console.log(
        theme,
        item.name,
        item.px,
        item.py,
        item.fg,
        item.bg,
        item.ratio.toFixed(2),
        item.min,
      )
      expect.soft(item.ratio, item.name).toBeGreaterThanOrEqual(item.min)
    }
  }
})
