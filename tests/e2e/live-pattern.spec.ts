import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function writeRow(page: Page, row: number, notation: string) {
  await page.getByRole('button', { name: `Write row ${row}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Knitting instructions' }).fill(notation)
  await dialog.getByRole('button', { name: 'Save row instructions' }).click()
}

async function clickLiveButton(page: Page, name: string) {
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    await page.locator('header').getByRole('button', { name, exact: true }).click()
    return
  }
  await page.getByRole('button', { name: 'Live project actions' }).click()
  await page.getByRole('menu').getByRole('button', { name, exact: true }).click()
}

async function exportLiveInstructions(page: Page, format: 'pdf' | 'text', fromNavbar = false) {
  if (!fromNavbar) {
    await page.getByRole('toolbar', { name: 'Live project actions' }).getByRole('button', { name: 'Download', exact: true }).click()
  } else if ((page.viewportSize()?.width ?? 0) >= 1024) {
    await page.locator('header').getByRole('button', { name: 'Download', exact: true }).click()
  } else {
    await page.getByRole('button', { name: 'Live project actions' }).click()
  }
  const menu = page.getByRole('menu')
  await expect(menu.getByRole('button', { name: /^Instructions / })).toHaveCount(2)
  await menu.getByRole('button', { name: format === 'pdf' ? 'Instructions PDF' : 'Instructions plain text', exact: true }).click()
  await expect(menu).toBeHidden()
}

async function openDrawPattern(page: Page) {
  if ((page.viewportSize()?.width ?? 0) >= 1024) await page.locator('aside').getByRole('link', { name: 'Draw Pattern', exact: true }).click()
  else await page.locator('nav.fixed').getByRole('link', { name: 'Draw Pattern', exact: true }).click()
}

async function openLivePattern(page: Page) {
  if ((page.viewportSize()?.width ?? 0) >= 1024) await page.locator('aside').getByRole('link', { name: 'Live Pattern', exact: true }).click()
  else await page.locator('nav.fixed').getByRole('link', { name: 'Live Pattern', exact: true }).click()
}

test('warns about a partial restore and opens a downloaded backup from the warning', async ({ page }) => {
  const project = { format: 'stitch-live', version: 1, name: 'Recovered glove', completedRows: 4 }
  await page.addInitScript(saved => {
    localStorage.setItem('stitch-live-tabs-v1', JSON.stringify({
      version: 1, activeProjectId: 'missing', projects: [{ id: 'recovered' }, { id: 'missing' }],
    }))
    localStorage.setItem('stitch-live-autosave:recovered', JSON.stringify(saved))
  }, project)
  await page.goto('/#/live')

  await expect(page.getByRole('tab', { name: 'Recovered glove' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('alert')).toContainText('Some Live Pattern projects could not be restored')
  await expect(page.getByRole('alert')).toContainText('.stitch-live backup')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Open backup' }).click()
  await (await chooser).setFiles({
    name: 'second-glove.stitch-live', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...project, name: 'Second glove' })),
  })
  await expect(page.getByRole('tab', { name: 'Second glove' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('tab', { name: 'Recovered glove' })).toBeVisible()
})

test('warns when Live Pattern cannot read the saved tab index', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('stitch-live-tabs-v1', '{'))
  await page.goto('/#/live')

  await expect(page.getByRole('tab', { name: 'My live pattern' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('alert')).toContainText('No Live Pattern projects could be restored')
  await expect(page.getByRole('button', { name: 'Open backup' })).toBeVisible()
})

test('standalone live counter persists and creates no drawn project', async ({ page }) => {
  await page.goto('/#/live')

  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('My live pattern')
  await expect(page.getByRole('button', { name: 'Open backup' })).toBeHidden()
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toHaveText('0')
  await expect(page.getByText('Row 1', { exact: true })).toBeVisible()
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    const collapseNavigation = page.getByRole('button', { name: 'Collapse workspace navigation' })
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
  await expect(page.getByRole('button', { name: 'Open backup' })).toBeHidden()
  await page.getByRole('button', { name: 'Complete next row' }).click()
  await expect(page.locator('output[aria-label="Completed rows: 2"]')).toHaveText('2')

  await page.getByRole('button', { name: 'Reset live counter' }).click()
  await expect(page.getByRole('heading', { name: 'Reset live counter?' })).toBeVisible()
  await page.getByRole('button', { name: 'Reset counter' }).click()
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toHaveText('0')
  await expect(page.getByRole('list', { name: 'Row instructions' }).getByRole('listitem')).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Reset all rows' })).toBeEnabled()
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('stitch-project-')))).toEqual([])
})

test('shows only the last two row completion times and saves the full history', async ({ page }) => {
  await page.goto('/#/live')
  const counter = page.getByRole('region', { name: 'Row counter' })
  const recent = counter.getByRole('list', { name: 'Recent row completion times' }).getByRole('listitem')
  const complete = counter.getByRole('button', { name: 'Complete next row' })
  for (let row = 1; row <= 3; row++) await complete.click()
  await expect(recent).toHaveText([/^Row 3 ·/, /^Row 2 ·/])
  await expect(page.getByRole('list', { name: 'Row instructions' }).locator('time')).toHaveCount(0)
  const pending = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const backup = JSON.parse(await readFile(await (await pending).path(), 'utf8'))
  expect(backup.parts[0].rowCompletionTimes).toEqual({ 1: expect.any(Number), 2: expect.any(Number), 3: expect.any(Number) })

  await page.reload()
  await expect(recent).toHaveText([/^Row 3 ·/, /^Row 2 ·/])
  await counter.getByRole('button', { name: 'Mark one fewer completed row' }).click()
  await expect(recent).toHaveText([/^Row 2 ·/, /^Row 1 ·/])
})

test('edits the completed row count without rewriting the pattern', async ({ page }) => {
  await page.goto('/#/live')
  await writeRow(page, 1, 'CO 8')
  await page.getByRole('button', { name: 'Complete next row' }).click()
  const instructions = page.getByRole('list', { name: 'Row instructions' }).getByRole('listitem')
  const original = await instructions.allTextContents()
  const editCount = page.getByRole('button', { name: /^Edit completed row count:/ })
  const count = page.getByRole('spinbutton', { name: 'Completed rows' })

  await editCount.click()
  await expect(count).toBeFocused()
  await expect(count).toHaveValue('1')
  await count.fill('-1')
  await count.press('Enter')
  await expect(count).toBeVisible()
  await count.fill('0')
  await count.press('Enter')
  await expect(count).toBeHidden()
  await expect(editCount).toBeFocused()
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toBeVisible()
  await expect(instructions.last()).toHaveText(original.at(-1)!)
  await expect(instructions.first()).toHaveAttribute('aria-current', 'step')

  await editCount.click()
  await count.fill('9')
  await count.press('Escape')
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toBeVisible()

  await editCount.click()
  await count.fill('15')
  await page.getByRole('textbox', { name: 'Project name' }).click()
  await expect(page.locator('output[aria-label="Completed rows: 15"]')).toBeVisible()
  await expect(page.getByText('Row 16', { exact: true })).toBeVisible()
  await expect(instructions).toHaveCount(original.length)
  await expect(page.getByText('Saved in browser')).toBeVisible()
  await page.reload()
  await expect(page.locator('output[aria-label="Completed rows: 15"]')).toBeVisible()
  expect(await instructions.allTextContents()).toEqual(original)
})

test('shows a floating row counter below the main counter and keeps them in sync', async ({ page }) => {
  await page.goto('/#/live')
  await page.locator('input[type=file]').setInputFiles({
    name: 'long-pattern.stitch-live', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
      format: 'stitch-live', version: 1, name: 'Long pattern', castOnStitches: 20, completedRows: 20,
      stitchOperations: Array.from({ length: 40 }, (_, index) => ({ row: index + 1, kind: 'knit', quantity: 20 })),
    })),
  })
  const floating = page.getByRole('group', { name: 'Floating row counter' })
  await expect(page.locator('output[aria-label="Completed rows: 20"]')).toBeVisible()
  await expect(floating).toBeHidden()

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(floating.getByRole('status')).toHaveText('Completed: 20')
  await expect(floating.getByText('Next: 21', { exact: true })).toBeVisible()
  await floating.getByRole('button', { name: 'Complete row 21' }).click()
  await expect(floating.getByText('Next: 22', { exact: true })).toBeVisible()
  await expect(page.locator('li[value="22"]')).toHaveAttribute('aria-current', 'step')
  await expect(page.locator('li[value="22"]')).toBeInViewport({ ratio: 1 })
  await floating.getByRole('button', { name: 'Mark row 21 incomplete' }).click()
  await expect(floating.getByText('Next: 21', { exact: true })).toBeVisible()
  await floating.getByRole('button', { name: 'Complete row 21' }).click()

  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(floating).toBeHidden()
  await expect(page.locator('output[aria-label="Completed rows: 21"]')).toBeVisible()
})

test('renames the live project inline and saves it from the workspace toolbar', async ({ page }) => {
  await page.goto('/#/live')
  const name = page.getByRole('textbox', { name: 'Project name' })
  const backupWarning = page.getByText('Latest changes not downloaded', { exact: true })
  await name.fill('Discard this draft')
  await name.press('Escape')
  await expect(name).toHaveValue('My live pattern')
  await name.fill('  Winter mittens  ')
  await name.press('Enter')
  await expect(name).toHaveValue('Winter mittens')
  await expect(page.getByRole('tab', { name: 'Winter mittens', exact: true })).toBeVisible()
  await expect(backupWarning).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('toolbar', { name: 'Live project actions' }).getByRole('button', { name: 'Save project' }).click()
  expect((await download).suggestedFilename()).toBe('winter-mittens.stitch-live')
  await expect(backupWarning).toBeHidden()

  await name.fill('Winter gloves')
  await name.press('Enter')
  const shortcutDownload = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  expect((await shortcutDownload).suggestedFilename()).toBe('winter-gloves.stitch-live')
  await expect(backupWarning).toBeHidden()
  await page.reload()
  await expect(name).toHaveValue('Winter gloves')
})

test('scopes row and save shortcuts to the right controls and keeps project tabs keyboard accessible', async ({ page }) => {
  await page.goto('/#/live')
  const completed = (count: number) => page.locator(`output[aria-label="Completed rows: ${count}"]`)
  const complete = page.getByRole('button', { name: 'Complete next row' })
  await complete.focus()
  await page.keyboard.press('NumpadAdd')
  await expect(completed(1)).toBeVisible()
  await page.keyboard.press('-')
  await expect(completed(0)).toBeVisible()

  const downloads: string[] = []
  page.on('download', download => downloads.push(download.suggestedFilename()))
  const name = page.getByRole('textbox', { name: 'Project name' })
  await name.focus()
  await page.keyboard.press('Control+s')
  await page.keyboard.press('End')
  await page.keyboard.press('NumpadAdd')
  await expect(name).toHaveValue(/\+$/)
  await expect(completed(0)).toBeVisible()
  await name.press('Escape')

  const guide = page.getByRole('button', { name: 'Open Live Pattern guide' })
  await guide.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Control+s')
  await page.keyboard.press('NumpadAdd')
  await expect(completed(0)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(guide).toBeFocused()
  expect(downloads).toEqual([])

  await clickLiveButton(page, 'New')
  await dialog.getByRole('textbox', { name: 'Project name' }).fill('Another project')
  await dialog.getByRole('button', { name: 'Create live project' }).click()
  const second = page.getByRole('tab', { name: 'Another project' })
  const first = page.getByRole('tab', { name: 'My live pattern' })
  await second.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(first).toBeFocused()
  await expect(first).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('End')
  await expect(second).toBeFocused()
  await expect(second).toHaveAttribute('aria-selected', 'true')
})

test('keeps Draw Pattern usable with malformed and oversized Live Pattern storage', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('stitch-live-tabs-v1', JSON.stringify({
      version: 1, activeProjectId: 'oversized', projects: [{ id: 'malformed' }, { id: 'oversized' }],
    }))
    localStorage.setItem('stitch-live-autosave:malformed', '{')
    localStorage.setItem('stitch-live-autosave:oversized', JSON.stringify({
      format: 'stitch-live', version: 1, name: 'Oversized glove', completedRows: 0,
    }).padEnd(1_000_001))
  })
  await page.goto('/#/')
  await expect(page.getByText('Saved locally')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open backup' })).toBeHidden()
  await openLivePattern(page)
  await expect(page.getByRole('button', { name: 'Open backup' })).toBeVisible()
  page.once('dialog', dialog => dialog.accept())
  await openDrawPattern(page)
  await expect(page.getByText('Saved locally')).toBeVisible()
})

test('fits the Live Pattern counter and independent project tabs on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/#/live')
  const complete = page.getByRole('button', { name: 'Complete next row' })
  for (const control of [complete, page.getByRole('button', { name: 'New part' })]) {
    const box = await control.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  }
  await complete.click()
  await clickLiveButton(page, 'New')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Project name' }).fill('Another phone project')
  await dialog.getByRole('button', { name: 'Create live project' }).click()
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toBeVisible()
  await page.getByRole('tab', { name: 'My live pattern' }).click()
  await expect(page.locator('output[aria-label="Completed rows: 1"]')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})

test('resets all rows for the active part while keeping its cast-on and other parts', async ({ page }) => {
  await page.goto('/#/live')
  const dialog = page.getByRole('dialog')
  const picker = page.getByRole('combobox', { name: 'Active part' })
  const originalPart = await picker.inputValue()
  const resetRows = page.getByRole('button', { name: 'Reset all rows', exact: true })
  const complete = page.getByRole('button', { name: 'Complete next row' })
  const rows = page.getByRole('list', { name: 'Row instructions' })

  await complete.click()
  await page.getByRole('button', { name: 'New part' }).click()
  await dialog.getByRole('textbox', { name: 'Part name' }).fill('Sleeve')
  await dialog.getByRole('spinbutton', { name: 'Starting stitches' }).fill('12')
  await dialog.getByRole('button', { name: 'Save part' }).click()
  await expect(resetRows).toBeDisabled()
  await writeRow(page, 1, 'k12, YO')
  await complete.click()
  await page.getByRole('button', { name: 'Write row 2' }).click()
  await dialog.getByRole('textbox', { name: 'Row note (optional)' }).fill('Check the fit.')
  await dialog.getByRole('button', { name: 'Save row instructions' }).click()

  await resetRows.click()
  await expect(dialog).toContainText('Sleeve')
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(rows.getByText('Check the fit.')).toBeVisible()
  await expect(page.locator('output[aria-label="Active stitches: 13"]')).toBeVisible()

  await resetRows.click()
  await dialog.getByRole('button', { name: 'Reset all rows', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Write row 1' })).toBeFocused()
  await expect(page.getByText('Saved in browser')).toBeVisible()
  await page.reload()
  await expect(picker.locator('option:checked')).toHaveText('Sleeve')
  await expect(rows.getByRole('listitem')).toHaveCount(1)
  await expect(rows.locator('li[value="0"]')).toContainText('12')
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toBeVisible()
  await expect(page.locator('output[aria-label="Active stitches: 12"]')).toBeVisible()
  await expect(resetRows).toBeDisabled()
  await picker.selectOption(originalPart)
  await expect(page.locator('output[aria-label="Completed rows: 1"]')).toBeVisible()
  await expect(rows.locator('li[value="1"]')).toBeVisible()
})

test('pauses a sleeve, works on the body, and resumes at the next sleeve row after reload', async ({ page }) => {
  await page.goto('/#/live')
  const dialog = page.getByRole('dialog')
  const picker = page.getByRole('combobox', { name: 'Active part' })
  await page.getByRole('button', { name: 'Edit part' }).click()
  await dialog.getByRole('textbox', { name: 'Part name' }).fill('Body')
  await dialog.getByRole('button', { name: 'Save part' }).click()
  await page.getByRole('button', { name: 'New part' }).click()
  await dialog.getByRole('textbox', { name: 'Part name' }).fill('Sleeve')
  await dialog.getByRole('spinbutton', { name: 'Starting stitches' }).fill('24')
  await dialog.getByRole('textbox', { name: 'Part note (optional)' }).fill('Held stitches from the yoke.')
  await dialog.getByRole('button', { name: 'Save part' }).click()
  await expect(picker.locator('option:checked')).toHaveText('Sleeve')
  await expect(page.locator('output[aria-label="Active stitches: 24"]')).toBeVisible()
  const complete = page.getByRole('button', { name: 'Complete next row' })
  for (let row = 0; row < 20; row++) await complete.click()

  await picker.selectOption({ label: 'Body' })
  await expect(page.locator('output[aria-label="Active stitches: 0"]')).toBeVisible()
  await complete.click()
  await complete.click()
  await expect(page.getByText('Saved in browser')).toBeVisible()
  await page.reload()
  await expect(picker.locator('option:checked')).toHaveText('Body')
  await expect(page.locator('output[aria-label="Completed rows: 2"]')).toHaveText('2')

  await picker.selectOption({ label: 'Sleeve' })
  await expect(page.getByText('Held stitches from the yoke.')).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 20"]')).toHaveText('20')
  await expect(page.getByText('Row 21', { exact: true })).toBeVisible()
  await complete.click()
  await expect(page.locator('output[aria-label="Completed rows: 21"]')).toHaveText('21')
})

test('removes a selected part after confirmation and keeps the remaining part', async ({ page }) => {
  await page.goto('/#/live')
  const dialog = page.getByRole('dialog')
  const picker = page.getByRole('combobox', { name: 'Active part' })
  const editPart = page.getByRole('button', { name: 'Edit part' })
  const removePart = dialog.getByRole('button', { name: 'Remove part', exact: true })
  const complete = page.getByRole('button', { name: 'Complete next row' })
  await complete.click()
  await page.getByRole('button', { name: 'New part' }).click()
  await dialog.getByRole('textbox', { name: 'Part name' }).fill('Sleeve')
  await dialog.getByRole('button', { name: 'Save part' }).click()
  await expect(picker.locator('option:checked')).toHaveText('Sleeve')
  await complete.click()
  await complete.click()

  await editPart.click()
  await removePart.click()
  await expect(dialog).toContainText('“Sleeve”')
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true })
  await expect(cancel).toBeFocused()
  await cancel.click()
  await expect(dialog.getByRole('textbox', { name: 'Part name' })).toHaveValue('Sleeve')
  await expect(picker.locator('option:checked')).toHaveText('Sleeve')
  await removePart.click()
  await removePart.click()

  await expect(picker.locator('option')).toHaveText(['My live pattern'])
  await expect(page.locator('output[aria-label="Completed rows: 1"]')).toBeVisible()
  await expect(page.getByText('Saved in browser')).toBeVisible()
  await page.reload()
  await expect(picker.locator('option')).toHaveText(['My live pattern'])
  await editPart.click()
  await expect(dialog.getByRole('heading', { name: 'Edit part' })).toBeVisible()
  await expect(removePart).toHaveCount(0)
})

test('previews and copies individually positioned shaping changes into a row draft', async ({ page }) => {
  await page.goto('/#/live')
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Edit cast-on' }).click()
  await dialog.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('20')
  await dialog.getByRole('button', { name: 'Save cast-on' }).click()
  await page.getByRole('button', { name: 'Write row 1' }).click()
  const instructions = dialog.getByRole('textbox', { name: 'Knitting instructions' })
  const openHelper = dialog.getByRole('button', { name: 'Space increases or decreases' })
  await instructions.fill('k20')
  await dialog.getByRole('textbox', { name: 'Row note (optional)' }).fill('Keep this note.')
  await openHelper.click()
  await dialog.getByRole('spinbutton', { name: 'Number of changes' }).fill('4')
  await expect(dialog.getByText('[k4, M1L] × 4, k4', { exact: true })).toBeVisible()
  await dialog.getByRole('combobox', { name: 'Knitting mode' }).selectOption('circular')
  await expect(dialog.getByText('k2, [M1L, k5] × 3, M1L, k3', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('checkbox', { name: 'Keep first and last stitches plain' })).toBeHidden()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(instructions).toHaveValue('k20')

  await openHelper.click()
  await dialog.getByRole('spinbutton', { name: 'Number of changes' }).fill('4')
  await dialog.getByRole('spinbutton', { name: 'Change 1 position' }).fill('0')
  const copy = dialog.getByRole('button', { name: 'Copy to row' })
  await expect(copy).toBeDisabled()
  await dialog.getByRole('combobox', { name: 'Change 1 technique' }).selectOption('YO')
  await dialog.getByRole('combobox', { name: 'Change 2 technique' }).selectOption('K2tog')
  const notation = 'YO, k8, K2tog, k2, [M1L, k4] × 2'
  await expect(dialog.getByText(notation, { exact: true })).toBeVisible()
  await copy.click()
  await expect(instructions).toHaveValue(notation)
  await expect(dialog.getByRole('textbox', { name: 'Row note (optional)' })).toHaveValue('Keep this note.')
  const rows = page.getByRole('list', { name: 'Row instructions' })
  await expect(rows.locator('li[value="1"]')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Save row instructions' }).click()
  await expect(rows.locator('li[value="1"]')).toContainText(`${notation} — 22 sts`)
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toHaveText('0')

  await rows.locator('li[value="1"]').getByRole('button', { name: 'Edit row' }).click()
  await openHelper.click()
  await expect(dialog.getByRole('spinbutton', { name: 'Number of changes' })).toHaveValue('4')
  await expect(dialog.getByRole('spinbutton', { name: 'Change 1 position' })).toHaveValue('0')
  await expect(dialog.getByRole('combobox', { name: 'Change 1 technique' })).toHaveValue('YO')
  await expect(dialog.getByRole('spinbutton', { name: 'Change 2 position' })).toHaveValue('8')
  await expect(dialog.getByRole('combobox', { name: 'Change 2 technique' })).toHaveValue('K2tog')
  await expect(dialog.getByText(notation, { exact: true })).toBeVisible()
  await dialog.getByRole('spinbutton', { name: 'Change 2 position' }).fill('6')
  await copy.click()
  await expect(instructions).toHaveValue('YO, k6, K2tog, [k4, M1L] × 2, k4')
  await expect(dialog.getByRole('textbox', { name: 'Row note (optional)' })).toHaveValue('Keep this note.')
})

test('records a first item and knits a second from its downloaded Live Pattern', async ({ page, browser }) => {
  await page.goto('/#/live')
  await clickLiveButton(page, 'New')
  await page.getByRole('dialog').getByRole('textbox', { name: 'Project name' }).fill('Shaped sleeve')
  await page.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('20')
  await page.getByRole('button', { name: 'Create live project' }).click()
  await expect(page.locator('output[aria-label="Active stitches: 20"]')).toBeVisible()

  for (let row = 0; row < 4; row += 1) await page.getByRole('button', { name: 'Complete next row' }).click()
  await writeRow(page, 5, '[k5, M1L] × 4')
  await expect(page.locator('output[aria-label="Completed rows: 4"]')).toHaveText('4')
  await page.getByRole('button', { name: 'Complete next row' }).click()
  await expect(page.locator('output[aria-label="Active stitches: 24"]')).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 5"]')).toHaveText('5')

  for (let row = 5; row < 10; row += 1) await page.getByRole('button', { name: 'Complete next row' }).click()
  await writeRow(page, 11, 'SSK, k20, K2tog')
  await expect(page.locator('output[aria-label="Completed rows: 10"]')).toHaveText('10')
  await page.getByRole('button', { name: 'Complete next row' }).click()
  await expect(page.locator('output[aria-label="Active stitches: 22"]')).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 11"]')).toHaveText('11')
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('stitch-project-')))).toEqual([])

  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('Shaped sleeve')
  await expect(page.locator('output[aria-label="Active stitches: 22"]')).toBeVisible()
  const rows = page.getByRole('list', { name: 'Row instructions' }).locator(':scope > li')
  await expect(rows).toHaveCount(12)
  await expect(rows.nth(0)).toContainText('Row 11')
  await expect(rows.nth(1)).toContainText('k24 — 24 sts')
  await expect(rows.nth(6)).toContainText('Row 5')
  await expect(rows.last()).toContainText('Row 0')
  await expect(rows.nth(0)).toContainText('SSK, k20, K2tog — 22 sts')
  await expect(rows.nth(6)).toContainText('[k5, M1L] × 4 — 24 sts')
  await expect(page.getByText('24 → 22')).toHaveCount(0)

  await page.getByRole('button', { name: 'New part' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Part name' }).fill('Cuff')
  await dialog.getByRole('spinbutton', { name: 'Starting stitches' }).fill('8')
  await dialog.getByRole('button', { name: 'Save part' }).click()
  await page.getByRole('button', { name: 'Complete next row' }).click()

  const written = page.waitForEvent('download')
  await exportLiveInstructions(page, 'text')
  const instructions = await written
  expect(instructions.suggestedFilename()).toBe('shaped-sleeve-instructions.txt')
  expect(await readFile(await instructions.path(), 'utf8')).toContain('SSK, k20, K2tog (22)')

  const saved = page.waitForEvent('download')
  await page.getByRole('toolbar', { name: 'Live project actions' }).getByRole('button', { name: 'Save project' }).click()
  const backup = await saved
  expect(backup.suggestedFilename()).toBe('shaped-sleeve.stitch-live')

  const fresh = await browser.newContext({ viewport: page.viewportSize(), reducedMotion: 'reduce' })
  try {
    const second = await fresh.newPage()
    await second.goto(new URL('/#/live', page.url()).href)
    const chooser = second.waitForEvent('filechooser')
    await clickLiveButton(second, 'Open')
    await (await chooser).setFiles(await backup.path())
    const original = second.getByRole('tab', { name: 'Shaped sleeve', exact: true })
    await expect(original).toHaveAttribute('aria-selected', 'true')
    const picker = second.getByRole('combobox', { name: 'Active part' })
    await expect(picker.locator('option:checked')).toHaveText('Cuff')

    await second.getByRole('button', { name: 'Knit Again' }).click()
    const replay = second.getByRole('dialog', { name: 'Knit Again' })
    const name = replay.getByRole('textbox', { name: 'Project name' })
    await expect(name).toHaveValue('Shaped sleeve – Again')
    await name.fill('Second sleeve')
    await replay.getByRole('button', { name: 'Start knitting' }).click()
    const copy = second.getByRole('tab', { name: 'Second sleeve' })
    await expect(copy).toBeFocused()
    await expect(picker.locator('option:checked')).toHaveText('Shaped sleeve')
    const completed = (count: number) => second.locator(`output[aria-label="Completed rows: ${count}"]`)
    await expect(completed(0)).toBeVisible()
    await expect(second.locator('li[value="1"]')).toHaveAttribute('aria-current', 'step')
    const complete = second.getByRole('button', { name: 'Complete next row' })
    for (let row = 0; row < 11; row++) {
      await complete.click()
      await expect(completed(row + 1)).toBeVisible()
      if (row === 4) await expect(second.locator('output[aria-label="Active stitches: 24"]')).toBeVisible()
    }
    await expect(second.locator('output[aria-label="Active stitches: 22"]')).toBeVisible()
    await picker.selectOption({ label: 'Cuff' })
    await expect(completed(0)).toBeVisible()
    await complete.click()
    await complete.click()
    await expect(second.getByText('Saved in browser')).toBeVisible()
    await second.reload()
    await expect(copy).toHaveAttribute('aria-selected', 'true')
    await expect(completed(2)).toBeVisible()
    await original.click()
    await expect(completed(1)).toBeVisible()
    await expect(second.locator('li[value="2"]')).toHaveCount(0)
    expect(await second.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('stitch-project-')))).toEqual([])
  } finally {
    await fresh.close()
  }
})

test('saves a Row 0 note without changing progress and includes it in the written export', async ({ page }) => {
  await page.goto('/#/live')
  const editCastOn = page.getByRole('button', { name: 'Edit cast-on' })
  const dialog = page.getByRole('dialog')
  const note = dialog.getByRole('textbox', { name: 'Row note (optional)' })
  const saveCastOn = dialog.getByRole('button', { name: 'Save cast-on' })
  const castOnRow = page.getByRole('list', { name: 'Row instructions' }).locator('li[value="0"]')
  await editCastOn.click()
  await dialog.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('20')
  await note.fill('Use the long-tail cast-on.\nLeave a long tail.')
  await saveCastOn.click()
  await expect(castOnRow).toContainText('Use the long-tail cast-on.')
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toBeVisible()
  await expect(page.getByText('Saved in browser')).toBeVisible()
  await page.reload()
  await expect(castOnRow).toContainText('Leave a long tail.')

  const download = page.waitForEvent('download')
  await exportLiveInstructions(page, 'text')
  const text = await readFile(await (await download).path(), 'utf8')
  expect(text).toContain('Row 0:\n  Cast on 20 stitches\n  Note: Use the long-tail cast-on.\n  Leave a long tail.')
  await editCastOn.click()
  await expect(note).toHaveValue('Use the long-tail cast-on.\nLeave a long tail.')
  await note.click()
  await note.clear()
  await expect(note).toHaveValue('')
  await saveCastOn.click()
  await expect(castOnRow).not.toContainText('Leave a long tail.')
  await expect(castOnRow).toContainText('Cast on 20 stitches')
})

test('edits a row note without adding stitches and preserves it in the project file', async ({ page }) => {
  await page.goto('/#/live')
  await clickLiveButton(page, 'New')
  await page.getByRole('dialog').getByRole('textbox', { name: 'Project name' }).fill('Sweater')
  await page.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('30')
  await page.getByRole('button', { name: 'Create live project' }).click()
  const dialog = page.getByRole('dialog')
  const row = page.getByRole('list', { name: 'Row instructions' }).locator(':scope > li[value="1"]')
  await writeRow(page, 1, 'k5, YO, k20, YO, k5')
  await page.getByRole('button', { name: 'Complete next row' }).click()
  await expect(page.locator('output[aria-label="Active stitches: 32"]')).toBeVisible()
  await page.getByRole('button', { name: 'Complete next row' }).click()
  const rowTwo = page.getByRole('list', { name: 'Row instructions' }).locator(':scope > li[value="2"]')
  await rowTwo.getByRole('button', { name: 'Edit row' }).click()
  await expect(dialog.getByRole('textbox', { name: 'Knitting instructions' })).toHaveValue('k32')
  await dialog.getByRole('textbox', { name: 'Row note (optional)' }).fill('Work the yarn overs twisted.')
  await dialog.getByRole('button', { name: 'Save row instructions' }).click()
  await expect(rowTwo.getByText('Work the yarn overs twisted.')).toBeVisible()
  await page.reload()
  await expect(row.getByText('k5, YO, k20, YO, k5 — 32 sts')).toBeVisible()
  await expect(rowTwo.getByText('k32 — 32 sts')).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 2"]')).toHaveText('2')

  const download = page.waitForEvent('download')
  await clickLiveButton(page, 'Save')
  const path = await (await download).path()
  expect(path).toBeTruthy()
  const chooser = page.waitForEvent('filechooser')
  await clickLiveButton(page, 'Open')
  await (await chooser).setFiles(path!)
  await expect(page.getByRole('tab', { name: 'Sweater', exact: true })).toHaveCount(2)
  await expect(rowTwo.getByText('Work the yarn overs twisted.')).toBeVisible()
  await expect(rowTwo.getByText('k32 — 32 sts')).toBeVisible()
})

test('removes completed rows, renumbers later instructions, and saves the new progress', async ({ page }) => {
  await page.goto('/#/live')
  const rows = page.getByRole('list', { name: 'Row instructions' })
  await rows.getByRole('button', { name: 'Edit cast-on' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('30')
  await dialog.getByRole('button', { name: 'Save cast-on' }).click()
  await writeRow(page, 1, 'k30, YO')
  await page.getByRole('button', { name: 'Complete next row' }).click()
  await page.getByRole('button', { name: 'Complete next row' }).click()

  await rows.locator(':scope > li[value="1"]').getByRole('button', { name: 'Edit row' }).click()
  await dialog.getByRole('button', { name: 'Remove row' }).click()
  await expect(rows.locator(':scope > li[value="1"]')).toContainText('k30 — 30 sts')
  await expect(rows.locator(':scope > li[value="2"]')).toHaveCount(0)
  await expect(page.locator('output[aria-label="Completed rows: 1"]')).toHaveText('1')
  await expect(page.locator('output[aria-label="Active stitches: 30"]')).toBeVisible()
  await expect(page.getByText('Saved in browser')).toBeVisible()
  await page.reload()
  await expect(rows.locator(':scope > li[value="1"]')).toContainText('k30 — 30 sts')
  await expect(page.locator('output[aria-label="Completed rows: 1"]')).toHaveText('1')
})

test('edits and restores a built-in decrease without losing custom abbreviations', async ({ page }) => {
  await page.goto('/#/live')
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Edit cast-on' }).click()
  await dialog.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('10')
  await dialog.getByRole('button', { name: 'Save cast-on' }).click()
  await writeRow(page, 1, 'SKP × 2, k6')
  await page.getByRole('button', { name: 'Complete next row' }).click()
  const active = (count: number) => page.locator(`output[aria-label="Active stitches: ${count}"]`)
  await expect(active(8)).toBeVisible()

  const legend = page.getByRole('button', { name: 'Stitch legend', exact: true })
  await legend.click()
  await dialog.getByRole('button', { name: 'Add stitch' }).click()
  await dialog.getByRole('textbox', { name: 'Abbreviation' }).fill('KT')
  await dialog.getByRole('textbox', { name: 'Description' }).fill('Knit twisted.')
  await dialog.getByRole('button', { name: 'Save stitch' }).click()
  await dialog.getByRole('button', { name: 'Edit SKP' }).click()
  await dialog.getByRole('textbox', { name: 'Description' }).fill('Remove both stitches.')
  await dialog.getByRole('spinbutton', { name: 'Net stitch change' }).fill('-2')
  await dialog.getByRole('button', { name: 'Save stitch' }).click()
  await expect(dialog.getByText('8 → 6', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Apply changes' }).click()
  await page.keyboard.press('Escape')
  await expect(active(6)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Stitch meanings for this row' })).toHaveAccessibleDescription(/Remove both stitches/)

  await legend.click()
  await dialog.getByRole('button', { name: 'Reset to default' }).click()
  await expect(dialog.getByText('6 → 8', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Apply changes' }).click()
  await expect(dialog.getByText('Knit twisted.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(active(8)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Stitch meanings for this row' })).toHaveAccessibleDescription(/pass the slipped stitch over/)
})

test('reuses custom stitches and previews an imported replacement before applying it', async ({ page }) => {
  await page.goto('/#/live')
  const definition = 'Slip 1, knit 2 together, pass the slipped stitch over.'
  const dialog = page.getByRole('dialog')
  const legendButton = page.getByRole('button', { name: 'Stitch legend', exact: true })
  await legendButton.click()
  await expect(dialog.getByRole('heading', { name: 'Built-in abbreviations' })).toBeVisible()
  await expect(dialog.getByText('Knit two stitches together to decrease by one.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Add stitch' }).click()
  await dialog.getByRole('textbox', { name: 'Abbreviation' }).fill('SD')
  await dialog.getByRole('textbox', { name: 'Description' }).fill(definition)
  await dialog.getByRole('spinbutton', { name: 'Existing stitches used' }).fill('3')
  await dialog.getByRole('spinbutton', { name: 'Net stitch change' }).fill('-2')
  await dialog.getByRole('button', { name: 'Save stitch' }).click()
  const downloaded = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Export legend' }).click()
  const file = await downloaded
  expect(file.suggestedFilename()).toBe('my-live-pattern.stitch-legend')
  const path = await file.path()
  await page.keyboard.press('Escape')

  await clickLiveButton(page, 'New')
  await dialog.getByRole('textbox', { name: 'Project name' }).fill('Second project')
  await dialog.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('20')
  await dialog.getByRole('button', { name: 'Create live project' }).click()
  await legendButton.click()
  const importButton = dialog.getByRole('button', { name: 'Import legend' })
  const fileInput = dialog.locator('input[type=file]')
  await fileInput.setInputFiles(path)
  await importButton.click()
  await fileInput.setInputFiles(path)
  await importButton.click()
  await expect(dialog.getByRole('status')).toHaveText('No new definitions or selected replacements.')
  await page.keyboard.press('Escape')

  await writeRow(page, 1, '[SD] × 2, k14')
  await page.getByRole('button', { name: 'Complete next row' }).click()
  await expect(page.locator('output[aria-label="Active stitches: 16"]')).toBeVisible()
  const help = page.getByRole('button', { name: 'Stitch meanings for this row' })
  await help.focus()
  await expect(help).toHaveAccessibleDescription(`k: Knit the specified number of stitches. SD: ${definition}`)
  await expect(page.getByRole('tooltip')).toContainText(definition)

  await page.evaluate(() => { window.print = () => {} })
  await exportLiveInstructions(page, 'pdf')
  await page.emulateMedia({ media: 'print' })
  const print = page.getByRole('article', { name: /Written instructions/ })
  await expect(print.getByRole('heading', { name: 'Stitch legend' })).toBeVisible()
  await expect(print).toContainText(definition)
  await expect(print).toContainText('Knit the specified number of stitches.')
  await page.emulateMedia({ media: 'screen' })
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))

  await legendButton.click()
  const replacement = {
    name: 'replacement.stitch-legend', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'stitch-legend', version: 1, entries: [
      { abbreviation: 'SD', description: 'Custom single decrease', consumes: 3, delta: -1 },
    ] })),
  }
  await fileInput.setInputFiles(replacement)
  const replace = dialog.getByRole('checkbox', { name: /Replace SD/ })
  await expect(replace).not.toBeChecked()
  await importButton.click()
  await expect(dialog.getByText(definition, { exact: true })).toBeVisible()
  await fileInput.setInputFiles(replacement)
  await replace.check()
  await importButton.click()
  await expect(dialog.getByText('16 → 18', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Apply changes' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('output[aria-label="Active stitches: 18"]')).toBeVisible()
  await expect(page.getByText('Saved in browser')).toBeVisible()
  await page.reload()
  await expect(page.locator('output[aria-label="Active stitches: 18"]')).toBeVisible()
  await expect(help).toHaveAccessibleDescription('k: Knit the specified number of stitches. SD: Custom single decrease')
})

test('writes readable rows and corrects the cast-on count when a row is short', async ({ page }) => {
  await page.goto('/#/live')
  const castOnRow = page.getByRole('list', { name: 'Row instructions' }).locator(':scope > li[value="0"]')
  await expect(castOnRow).toContainText('Row 0')
  await page.getByRole('button', { name: 'Write row 1' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Knitting instructions' }).fill('k30')
  await expect(dialog.getByText('Row 1 starts with 0 stitches, but this sequence uses 30.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Save row instructions' })).toBeDisabled()
  await dialog.getByRole('textbox', { name: 'Knitting instructions' }).press('Escape')
  await castOnRow.getByRole('button', { name: 'Edit cast-on' }).click()
  await dialog.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('30')
  await dialog.getByRole('button', { name: 'Save cast-on' }).click()
  await expect(castOnRow).toContainText('Cast on 30 stitches')
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toHaveText('0')
  await page.getByRole('button', { name: 'Write row 1' }).click()
  await dialog.getByRole('textbox', { name: 'Knitting instructions' }).fill('k30')
  await dialog.getByRole('button', { name: 'Save row instructions' }).click()
  await expect(page.getByText('k30 — 30 sts', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Edit row', exact: true }).click()
  await dialog.getByRole('textbox', { name: 'Knitting instructions' }).fill('[k3, M1L] × 10')
  await dialog.getByRole('button', { name: 'Save row instructions' }).click()
  await expect(page.getByText('[k3, M1L] × 10 — 40 sts', { exact: true })).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toHaveText('0')
  await writeRow(page, 2, 'k40')
  const writeNext = page.getByRole('button', { name: 'Write row 3', exact: true })
  await expect(writeNext).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 0"]')).toHaveText('0')
  await page.reload()
  await expect(castOnRow).toContainText('Cast on 30 stitches')
  await expect(page.getByText('[k3, M1L] × 10 — 40 sts', { exact: true })).toBeVisible()
  await expect(writeNext).toBeVisible()
})

test('opens the shaping helper with the mirrored division and saves changes as a mirror correction', async ({ page }) => {
  await page.goto('/#/live')
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Edit cast-on' }).click()
  await dialog.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('20')
  await dialog.getByRole('button', { name: 'Save cast-on' }).click()
  const original = 'k3, M1L, k15, K2tog'
  await writeRow(page, 1, original)
  await page.getByRole('button', { name: 'Create mirror' }).click()
  await page.getByRole('button', { name: 'Show mirror' }).click()

  const row = page.getByRole('list', { name: 'Original and mirror comparison' }).locator('li[value="1"]')
  const edit = row.getByRole('button', { name: 'Edit mirror' })
  const helper = dialog.getByRole('button', { name: 'Space increases or decreases' })
  const position = dialog.getByRole('spinbutton', { name: 'Change 2 position' })
  await edit.click()
  await helper.click()
  await expect(dialog.getByRole('spinbutton', { name: 'Number of changes' })).toHaveValue('2')
  await expect(dialog.getByRole('combobox', { name: 'Change 1 technique' })).toHaveValue('SSK')
  await expect(dialog.getByRole('combobox', { name: 'Change 2 technique' })).toHaveValue('M1R')
  await expect(position).toHaveValue('17')
  await position.fill('15')
  await dialog.getByRole('button', { name: 'Copy to row' }).click()
  const correction = 'SSK, k13, M1R, k5'
  await expect(dialog.getByRole('textbox', { name: 'Knitting instructions' })).toHaveValue(correction)
  await expect(row.getByText('Custom mirror')).toBeHidden()
  await dialog.getByRole('button', { name: 'Save mirror row' }).click()
  await expect(row.getByRole('group', { name: 'Original' })).toContainText(original)
  await expect(row).toContainText(correction)

  await edit.click()
  await helper.click()
  await expect(position).toHaveValue('15')
  await expect(dialog.getByText(correction, { exact: true })).toBeVisible()
})

test('compares a mirror, retains corrections through source edits and import, and can reset or remove it', async ({ page }) => {
  await page.goto('/#/live')
  await page.getByRole('button', { name: 'Edit cast-on' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('32')
  await dialog.getByRole('button', { name: 'Save cast-on' }).click()
  await writeRow(page, 1, 'k5, hold 8, k19')
  await page.getByRole('button', { name: 'Complete next row' }).click()
  await page.getByRole('button', { name: 'Create mirror' }).click()
  const comparison = page.getByRole('list', { name: 'Original and mirror comparison' })
  await expect(comparison).toBeHidden()
  await page.getByRole('button', { name: 'Show mirror' }).click()
  const row = comparison.locator('li[value="1"]')
  await expect(row).toContainText('k5, hold 8, k19 (24 active, 8 held)')
  await expect(row).toContainText('k19, hold 8, k5 (24 active, 8 held)')
  await row.getByRole('button', { name: 'Edit mirror' }).click()
  await dialog.getByRole('textbox', { name: 'Knitting instructions' }).fill('k18, hold 8, k6')
  await dialog.getByRole('button', { name: 'Save mirror row' }).click()
  await expect(row.getByText('Custom mirror')).toBeVisible()
  await row.getByRole('button', { name: 'Edit row', exact: true }).click()
  await dialog.getByRole('textbox', { name: 'Knitting instructions' }).fill('k4, hold 8, k20')
  await dialog.getByRole('button', { name: 'Save row instructions' }).click()
  await expect(row).toContainText('k18, hold 8, k6')

  await page.getByRole('button', { name: 'Hide mirror' }).click()
  await expect(comparison).toBeHidden()
  const textDownload = page.waitForEvent('download')
  await exportLiveInstructions(page, 'text')
  const text = await readFile(await (await textDownload).path(), 'utf8')
  expect(text).toContain('Original: My live pattern\nRow 0:')
  expect(text).toContain('Mirror: My live pattern\nRow 0:')
  expect(text).toContain('k18, hold 8, k6 (24 active, 8 held)')
  await page.evaluate(() => { window.print = () => {} })
  await exportLiveInstructions(page, 'pdf')
  await page.emulateMedia({ media: 'print' })
  const print = page.getByRole('article', { name: /Written instructions/ })
  await expect(print.getByRole('heading', { level: 2 })).toHaveText(['Stitch legend', 'Original: My live pattern', 'Mirror: My live pattern'])
  await expect(print).toContainText('k18, hold 8, k6 (24 active, 8 held)')
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await page.emulateMedia({ media: 'screen' })

  const backupDownload = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const backup = await readFile(await (await backupDownload).path())
  await page.reload()
  await expect(comparison).toBeHidden()
  await page.getByRole('button', { name: 'Show mirror' }).click()
  await expect(row).toContainText('k18, hold 8, k6')
  await page.locator('input[type=file]').setInputFiles({ name: 'glove.stitch-live', mimeType: 'application/json', buffer: backup })
  await expect(page.getByText('Live project opened.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Show mirror' }).click()
  await row.getByRole('button', { name: 'Edit mirror' }).click()
  await dialog.getByRole('button', { name: 'Reset to automatic mirror' }).click()
  await expect(row).toContainText('k20, hold 8, k4 (24 active, 8 held)')
  await page.getByRole('button', { name: 'Remove mirror' }).click()
  await dialog.getByRole('button', { name: 'Remove mirror' }).click()
  await expect(comparison).toBeHidden()
  await expect(page.getByRole('button', { name: 'Create mirror' })).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 1"]')).toBeVisible()
})

test('switches between flat and circular mirrors and remembers the knitting mode', async ({ page }) => {
  await page.goto('/#/live')
  await page.getByRole('button', { name: 'Edit cast-on' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('36')
  await dialog.getByRole('button', { name: 'Save cast-on' }).click()
  await writeRow(page, 1, 'SSK, k32, K2tog')
  await page.getByRole('button', { name: 'Create mirror' }).click()
  await page.getByRole('button', { name: 'Show mirror' }).click()

  const mode = page.getByRole('combobox', { name: 'Knitting mode' })
  const mirror = page.getByRole('list', { name: 'Original and mirror comparison' }).getByRole('group', { name: 'Mirror', exact: true })
  await expect(mode).toHaveValue('flat')
  await expect(mirror).toContainText('SSK, k32, K2tog (34)')
  await mode.selectOption({ label: 'In the round' })
  await expect(mirror).toContainText('k16, K2tog, SSK, k16 (34)')
  await expect(page.getByText('Saved in browser')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Show mirror' }).click()
  await expect(mode).toHaveValue('circular')
  await expect(mirror).toContainText('k16, K2tog, SSK, k16 (34)')
})

test('preserves free-form rows and uses the manually entered stitch totals', async ({ page }) => {
  await page.goto('/#/live')
  const dialog = page.getByRole('dialog')
  const instructions = dialog.getByRole('textbox', { name: 'Knitting instructions' })
  const total = dialog.getByRole('spinbutton', { name: 'Active stitches after this row' })
  await page.getByRole('button', { name: 'Edit cast-on' }).click()
  await dialog.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('8')
  await dialog.getByRole('button', { name: 'Save cast-on' }).click()

  await page.getByRole('button', { name: 'Write row 1', exact: true }).click()
  const original = 'k4, sl1k wyif, DS, my edge\nturn and work back'
  await instructions.fill(original)
  await expect(dialog.getByText('Missing legend for: my edge turn and work back')).toBeVisible()
  const save = dialog.getByRole('button', { name: 'Save row instructions' })
  await expect(save).toBeDisabled()
  await total.fill('11')
  await save.click()
  const row = page.locator('li[value="1"]')
  await expect(row).toContainText('turn and work back — 11')
  await writeRow(page, 2, 'k11, YO')
  await expect(page.locator('li[value="2"]')).toContainText('k11, YO — 12')

  await page.getByRole('button', { name: 'Create mirror' }).click()
  await page.getByRole('button', { name: 'Show mirror' }).click()
  await row.getByRole('button', { name: 'Edit mirror' }).click()
  await instructions.fill('DS, custom mirror edge')
  await expect(dialog.getByText('Missing legend for: custom mirror edge')).toBeVisible()
  await total.fill('13')
  await dialog.getByRole('button', { name: 'Save mirror row' }).click()
  await expect(row).toContainText('DS, custom mirror edge (13)')
  await expect(page.getByText('Saved in browser')).toBeVisible()
  await page.reload()
  await row.getByRole('button', { name: 'Edit row', exact: true }).click()
  await expect(instructions).toHaveValue(original)
  await expect(total).toHaveValue('11')
  await dialog.getByRole('button', { name: 'Save row instructions' }).click()
  await page.getByRole('button', { name: 'Show mirror' }).click()
  await expect(row).toContainText('DS, custom mirror edge (13)')

  const pending = page.waitForEvent('download')
  await exportLiveInstructions(page, 'text')
  const text = await readFile(await (await pending).path(), 'utf8')
  expect(text).toContain('k4, sl1k wyif, DS, my edge\n  turn and work back (11)')
  expect(text).toContain('DS, custom mirror edge (13)')
})

test('looks up the default stitches and saves loop decreases in original and mirrored rows', async ({ page }) => {
  await page.goto('/#/live')
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Edit cast-on' }).click()
  await dialog.getByRole('spinbutton', { name: 'Starting cast-on stitches' }).fill('8')
  await dialog.getByRole('button', { name: 'Save cast-on' }).click()

  await page.getByRole('button', { name: 'Write row 1', exact: true }).click()
  await dialog.locator('summary').filter({ hasText: 'Stitch legend' }).click()
  await expect(dialog.getByRole('heading', { name: 'Decreases', exact: true })).toBeVisible()
  await expect(dialog.getByText('They count as one stitch.', { exact: false })).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Knitting instructions' }).fill('[k2tog-tbl, k tbl] × 2, k2 tfl')
  await dialog.getByRole('button', { name: 'Save row instructions' }).click()
  const row = page.locator('li[value="1"]')
  await expect(row).toContainText('[k2tog tbl, k tbl] × 2, k2 — 6')
  await page.getByRole('button', { name: 'Create mirror' }).click()
  await page.getByRole('button', { name: 'Show mirror' }).click()
  await row.getByRole('button', { name: 'Edit mirror' }).click()
  await dialog.getByRole('textbox', { name: 'Knitting instructions' }).fill('p2tog tbl, p6')
  await dialog.getByRole('button', { name: 'Save mirror row' }).click()
  await expect(row).toContainText('p2tog tbl, p6 (7)')

  await expect(page.getByText('Saved in browser')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Show mirror' }).click()
  await expect(row).toContainText('p2tog tbl, p6 (7)')
  const pending = page.waitForEvent('download')
  await exportLiveInstructions(page, 'text')
  const text = await readFile(await (await pending).path(), 'utf8')
  expect(text).toContain('k2tog tbl — Knit two stitches together through their back loops.')
  expect(text).toContain('p2tog tbl, p6 (7)')
  expect(text).not.toContain('DS —')
})

test('saves repeat formatting per row and uses it in mirrored and exported instructions', async ({ page }) => {
  await page.goto('/#/live')
  const grouped = '[k5, K2tog] × 3, k6, [K2tog, k5] × 3'
  const expanded = 'k5, K2tog, k5, K2tog, k5, K2tog, k6, K2tog, k5, K2tog, k5, K2tog, k5'
  await page.locator('input[accept=".stitch-live,application/json"]').setInputFiles({
    name: 'repeats.stitch-live', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      format: 'stitch-live', version: 3, name: 'Repeats', activePartId: 'main', parts: [{
        id: 'main', title: 'Main', note: '', completedRows: 1, castOnStitches: 48, mirror: { overrides: [] },
        stitchOperations: [
          ...Array.from({ length: 6 }, (_, index) => [
            { row: 1, kind: 'knit', quantity: index === 3 ? 6 : 5, position: { from: 'sequence' } },
            { row: 1, kind: 'decrease', quantity: 1, technique: 'K2tog', position: { from: 'sequence' } },
          ]).flat(),
          { row: 1, kind: 'knit', quantity: 5, position: { from: 'sequence' } },
          ...Array.from({ length: 2 }, () => ['knit', 'purl'].map(kind => ({ row: 2, kind, quantity: 1, position: { from: 'sequence' } }))).flat(),
        ],
      }],
    })),
  })
  const row = page.locator('li[value="1"]')
  const dialog = page.getByRole('dialog')
  const toggle = dialog.getByRole('switch', { name: 'Group repeated stitches' })
  await expect(row).toContainText(`${grouped} — 42`)
  await row.getByRole('button', { name: 'Edit row', exact: true }).click()
  await expect(toggle).toBeChecked()
  await toggle.uncheck()
  const instructions = dialog.getByRole('textbox', { name: 'Knitting instructions' })
  await expect(instructions).toHaveValue(expanded)
  await toggle.check()
  await expect(instructions).toHaveValue(grouped)
  await toggle.uncheck()
  await dialog.getByRole('button', { name: 'Save row instructions' }).click()
  await expect(row).toContainText(`${expanded} — 42`)
  await expect(page.locator('li[value="2"]')).toContainText('[k1, p1] × 2')
  await expect(page.getByText('Saved in browser')).toBeVisible()
  await page.reload()
  await expect(row).toContainText(`${expanded} — 42`)

  const pending = page.waitForEvent('download')
  await exportLiveInstructions(page, 'text')
  expect(await readFile(await (await pending).path(), 'utf8')).toContain(`${expanded} (42)`)

  await page.getByRole('button', { name: 'Show mirror' }).click()
  await row.getByRole('button', { name: 'Edit mirror' }).click()
  await expect(toggle).not.toBeChecked()
  await toggle.check()
  await dialog.getByRole('button', { name: 'Save mirror row' }).click()
  await expect(row).toContainText(`${grouped} (42)`)
  await expect(row.getByText('Custom mirror')).toHaveCount(0)
})

test('exports imported live instructions in cast-on-first order for text and print', async ({ page }) => {
  await page.goto('/#/live')
  await page.locator('input[type=file]').setInputFiles({
    name: 'export-sample.stitch-live', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
      format: 'stitch-live', version: 2, name: 'Export Sample', activePartId: 'body', parts: [
        { id: 'body', title: 'Body', note: 'Work flat.', completedRows: 1, castOnStitches: 20, stitchOperations: [
          { row: 2, kind: 'decrease', technique: 'K2tog', quantity: 2, position: { from: 'end', count: 6 } },
          { row: 1, kind: 'increase', technique: 'M1L', quantity: 4, position: { from: 'start', count: 4 } },
          { row: 2, kind: 'note', quantity: 1, note: 'Check fit.' },
        ] },
        { id: 'sleeve', title: 'Sleeve', note: '', completedRows: 0, castOnStitches: 8, stitchOperations: [] },
      ],
    })),
  })
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('Export Sample')
  const liveRows = page.getByRole('list', { name: 'Row instructions' })
  await expect(liveRows.getByText(/^Row [012]$/)).toHaveText(['Row 2', 'Row 1', 'Row 0'])

  const downloadPromise = page.waitForEvent('download')
  await exportLiveInstructions(page, 'text', true)
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('export-sample-instructions.txt')
  const text = await readFile(await download.path(), 'utf8')
  expect(text.split('\n')).toEqual([
    'Export Sample — Written instructions', '', 'Stitch legend',
    'M1L — Make one left. Lift the strand between stitches from front to back and knit through its back loop.',
    'K2tog — Knit two stitches together to decrease by one.',
    '', 'Part: Body', 'Work flat.', '',
    'Row 0:', '  Cast on 20 stitches', '', 'Row 1:', '  M1L × 4 — after stitch 4 from the start (24)', '',
    'Row 2:', '  K2tog × 2 — before the last 6 stitches (22)', '  Note: Check fit.',
    '', 'Part: Sleeve', 'Row 0:', '  Cast on 8 stitches', '',
  ])

  await page.evaluate(() => {
    window.print = () => document.body.setAttribute('data-print-requested', 'true')
  })
  await exportLiveInstructions(page, 'pdf', true)
  await expect(page.locator('body')).toHaveAttribute('data-print-requested', 'true')
  await page.emulateMedia({ media: 'print' })
  const printout = page.getByRole('article', { name: 'Export Sample — Written instructions' })
  await expect(printout).toBeVisible()
  await expect(liveRows).toBeHidden()
  await expect(printout.getByRole('heading', { level: 3 })).toHaveText(['Row 0:', 'Row 1:', 'Row 2:', 'Row 0:'])
  await expect(printout).toContainText('M1L × 4 — after stitch 4 from the start (24)')
  await expect(printout).toContainText('K2tog × 2 — before the last 6 stitches (22)')
  await expect(printout).toContainText('Note: Check fit.')
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await page.emulateMedia({ media: 'screen' })
  await expect(printout).toHaveCount(0)
  await expect(liveRows).toBeVisible()
})

test('restores New, Open, and Knit Again projects registered from an older browser tab', async ({ page, context }) => {
  await page.goto('/#/live')
  const stale = await context.newPage()
  await stale.goto('/#/live')
  await expect(stale.getByRole('tab', { name: 'My live pattern' })).toBeVisible()

  async function create(tab: Page, name: string) {
    await clickLiveButton(tab, 'New')
    const dialog = tab.getByRole('dialog')
    await dialog.getByRole('textbox', { name: 'Project name' }).fill(name)
    await dialog.getByRole('button', { name: 'Create live project' }).click()
    await expect(tab.getByRole('tab', { name, exact: true })).toBeVisible()
  }

  await create(page, 'Opened in primary')
  await create(stale, 'Created in older tab')
  const chooser = stale.waitForEvent('filechooser')
  await clickLiveButton(stale, 'Open')
  await (await chooser).setFiles({
    name: 'imported.stitch-live', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'stitch-live', version: 1, name: 'Imported in older tab', completedRows: 2 })),
  })
  await expect(stale.getByRole('tab', { name: 'Imported in older tab' })).toBeVisible()
  await stale.getByRole('button', { name: 'Knit Again' }).click()
  await stale.getByRole('dialog').getByRole('button', { name: 'Start knitting' }).click()
  await expect(stale.getByRole('tab', { name: 'Imported in older tab – Again' })).toBeVisible()
  await stale.reload()
  for (const name of ['Opened in primary', 'Created in older tab', 'Imported in older tab', 'Imported in older tab – Again']) {
    await expect(stale.getByRole('tab', { name, exact: true })).toBeVisible()
  }
  await expect(stale.getByRole('tab', { name: 'Imported in older tab – Again' })).toHaveAttribute('aria-selected', 'true')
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
  await page.getByRole('dialog').getByRole('textbox', { name: 'Project name' }).fill('Second glove')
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
      castOnStitches: 20,
      stitchOperations: [{ row: 5, kind: 'increase', quantity: 4 }],
    })),
  })
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('Imported hat')
  await expect(page.locator('output[aria-label="Completed rows: 7"]')).toHaveText('7')
  await expect(page.locator('output[aria-label="Active stitches: 24"]')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('Imported hat')
  await expect(page.getByRole('tab', { name: 'Second glove' })).toBeVisible()
  await expect(page.locator('output[aria-label="Completed rows: 7"]')).toHaveText('7')
  await expect(page.locator('output[aria-label="Active stitches: 24"]')).toBeVisible()

  page.once('dialog', dialog => dialog.accept())
  await openDrawPattern(page)
  await expect(page).toHaveURL(/#\/$/)
  expect(await page.evaluate(() => Object.fromEntries(
    Object.entries(localStorage).filter(([key]) => key.startsWith('stitch-project-')),
  ))).toEqual(drawnBefore)

  page.once('dialog', dialog => dialog.accept())
  await openLivePattern(page)
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('Imported hat')
  await expect(page.locator('output[aria-label="Completed rows: 7"]')).toHaveText('7')
})
