import { expect, test, type Page } from '@playwright/test'

async function clickLiveButton(page: Page, name: string) {
  const desktopButton = page.locator('header').getByRole('button', { name, exact: true })
  if (await desktopButton.isVisible()) {
    await desktopButton.click()
    return
  }
  await page.getByRole('button', { name: 'Live project actions' }).click()
  await page.getByRole('menu').getByRole('button', { name, exact: true }).click()
}

async function openDrawPattern(page: Page) {
  const desktopLink = page.locator('aside').getByRole('link', { name: 'Draw Pattern', exact: true })
  if (await desktopLink.isVisible()) await desktopLink.click()
  else await page.locator('nav.fixed').getByRole('link', { name: 'Draw Pattern', exact: true }).click()
}

async function openLivePattern(page: Page) {
  const desktopLink = page.locator('aside').getByRole('link', { name: 'Live Pattern', exact: true })
  if (await desktopLink.isVisible()) await desktopLink.click()
  else await page.locator('nav.fixed').getByRole('link', { name: 'Live Pattern', exact: true }).click()
}

test('standalone live counter persists and creates no drawn project', async ({ page }) => {
  await page.goto('/#/live')

  await expect(page.getByRole('heading', { name: 'My live pattern' })).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toHaveText('0')
  await expect(page.getByText('Row 1', { exact: true })).toBeVisible()
  const collapseNavigation = page.getByRole('button', { name: 'Collapse workspace navigation' })
  if (await collapseNavigation.isVisible()) {
    await collapseNavigation.click()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Expand workspace navigation' })).toBeVisible()
    await page.getByRole('button', { name: 'Expand workspace navigation' }).click()
  }
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('stitch-project-')))).toEqual([])

  await page.getByRole('button', { name: 'Complete next row' }).click()
  await expect(page.locator('output[aria-label="Completed rows: 1"]')).toHaveText('1')
  await expect(page.getByText('Row 2', { exact: true })).toBeVisible()
  await expect(page.getByText('Saved in browser')).toBeVisible()
  const download = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  expect((await download).suggestedFilename()).toBe('my-live-pattern.stitch-live')

  await page.reload()
  await expect(page.locator('output[aria-label="Completed rows: 1"]')).toHaveText('1')
  await page.getByRole('button', { name: 'Complete next row' }).click()
  await expect(page.locator('output[aria-label="Completed rows: 2"]')).toHaveText('2')

  await page.getByRole('button', { name: 'Reset live counter' }).click()
  await expect(page.getByRole('heading', { name: 'Reset live counter?' })).toBeVisible()
  await page.getByRole('button', { name: 'Reset counter' }).click()
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toHaveText('0')
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('stitch-project-')))).toEqual([])
})

test('live tabs, files, and drawn projects stay independent', async ({ page }) => {
  await page.goto('/#/')
  await expect(page.getByText('Saved locally')).toBeVisible()
  const drawnBefore = await page.evaluate(() => Object.fromEntries(
    Object.entries(localStorage).filter(([key]) => key.startsWith('stitch-project-')),
  ))

  await openLivePattern(page)
  await expect(page).toHaveURL(/#\/live$/)
  await clickLiveButton(page, 'New')
  await page.getByRole('textbox', { name: 'Project name' }).fill('Second glove')
  await page.getByRole('button', { name: 'Create live project' }).click()
  await page.getByRole('button', { name: 'Complete next row' }).click()
  await expect(page.locator('output[aria-label="Completed rows: 1"]')).toHaveText('1')

  await page.getByRole('tab', { name: 'My live pattern' }).click()
  await page.getByRole('button', { name: 'Complete next row' }).click()
  await expect(page.locator('output[aria-label="Completed rows: 1"]')).toHaveText('1')
  await page.getByRole('tab', { name: 'Second glove' }).click()
  await expect(page.locator('output[aria-label="Completed rows: 1"]')).toHaveText('1')

  const chooser = page.waitForEvent('filechooser')
  await clickLiveButton(page, 'Open')
  await (await chooser).setFiles({
    name: 'imported.stitch-live',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      format: 'stitch-live',
      version: 1,
      name: 'Imported hat',
      completedRows: 7,
    })),
  })
  await expect(page.getByRole('heading', { name: 'Imported hat' })).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 7"]')).toHaveText('7')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Imported hat' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Second glove' })).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 7"]')).toHaveText('7')

  page.once('dialog', dialog => dialog.accept())
  await openDrawPattern(page)
  await expect(page).toHaveURL(/#\/$/)
  expect(await page.evaluate(() => Object.fromEntries(
    Object.entries(localStorage).filter(([key]) => key.startsWith('stitch-project-')),
  ))).toEqual(drawnBefore)

  page.once('dialog', dialog => dialog.accept())
  await openLivePattern(page)
  await expect(page.getByRole('heading', { name: 'Imported hat' })).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 7"]')).toHaveText('7')
})
