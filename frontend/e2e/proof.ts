import { type Page } from '@playwright/test'

import { join } from 'node:path'

export const proof = process.env.ASTRAL_PROOF
export async function shot(
  page: Page,
  name: string,
  animations: 'allow' | 'disabled' = 'disabled',
) {
  if (!proof) return
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.screenshot({ path: join(proof, name + '.png'), animations })
}
