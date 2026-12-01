import { test, expect } from './fixtures'

test('light flow editor works by keyboard at portfolio viewports', async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 430, height: 932 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    await page.goto('/')
    await page.getByTestId('tab-flow-builder').click()
    const theme = page.getByRole('button', { name: 'Use light theme' })
    await expect(theme).toBeVisible()
    await theme.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('app-container')).toHaveAttribute('data-theme', 'light')
    await page.getByTestId('initial-input-textarea').fill('Fictional workshop note: explain the project in one sentence.')
    await page.getByTestId('run-flow-btn').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('flow-status-badge')).toHaveText('completed')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    for (const id of ['run-flow-btn', 'add-step-btn']) {
      const bounds = await page.getByTestId(id).boundingBox()
      expect(bounds!.height).toBeGreaterThanOrEqual(44)
      expect(bounds!.width).toBeGreaterThanOrEqual(44)
    }
    if (process.env.CAPTURE_SHOWCASE === '1') {
      await page.screenshot({ path: `docs/media/flow-light-${viewport.width}.png`, fullPage: true })
    }
  }
})

test('recorded comparison fits one screen and the bedtime ruling flips the ranking', async ({ page }) => {
  for (const viewport of [{ width: 1600, height: 1000 }, { width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    await page.goto('/?showcase=1')
    await expect(page.getByTestId('showcase-line')).toContainText('ficthotel 4 mg tablets')
    const fit = await page.evaluate(() => ({
      wide: document.documentElement.scrollWidth <= innerWidth,
      tall: document.documentElement.scrollHeight <= innerHeight,
      // A panel that hides overflow can clip content without any page scroll, so count those too.
      clipped: [...document.querySelectorAll('[data-testid="showcase"] *')].filter((el) => {
        const s = getComputedStyle(el)
        return s.display !== 'none' && /hidden|auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1 && !/truncate|line-clamp/.test(el.className)
      }).length,
    }))
    expect(fit, `${viewport.width}x${viewport.height}`).toEqual({ wide: true, tall: true, clipped: 0 })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.getByTestId('showcase-grid')).toHaveCount(0)
  await expect(page.getByTestId('hero-gpt-oss')).toHaveAttribute('data-match', 'no')
  await expect(page.getByTestId('hero-gemma')).toHaveAttribute('data-match', 'yes')
  await page.getByTestId('rule-bedtime-prn-has-no-schedule').click()
  await expect(page.getByTestId('hero-gpt-oss')).toHaveAttribute('data-match', 'yes')
  await expect(page.getByTestId('hero-gemma')).toHaveAttribute('data-match', 'no')
  await page.getByTestId('show-all-fields').click()
  await expect(page.getByTestId('cell-gpt-oss-frequency')).toHaveAttribute('data-match', 'yes')
  await expect(page.getByTestId('cell-gemma-frequency')).toHaveAttribute('data-match', 'no')
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true)
})
