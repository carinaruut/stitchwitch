import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

for (const workspace of ['drawn', 'live'] as const) {
  test(`${workspace} autosave preserves edits across browser tabs`, async ({ page, context }) => {
    const url = workspace === 'drawn' ? '/#/' : '/#/live'
    const prefix = workspace === 'drawn' ? 'stitch-project' : 'stitch-live'
    const name = (tab: typeof page) => tab.getByRole('textbox', { name: 'Project name' })
    const rename = async (tab: typeof page, value: string) => {
      await name(tab).fill(value)
      await name(tab).press('Enter')
    }
    await page.goto(url)
    await rename(page, 'First item')
    const key = await page.evaluate(prefix => `${prefix}-autosave:${JSON.parse(localStorage.getItem(`${prefix}-tabs-v1`)!).activeProjectId}`, prefix)
    const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)
    const savedName = async () => {
      const document = await saved()
      return workspace === 'drawn' ? document?.pattern.name : document?.name
    }
    await expect.poll(savedName).toBe('First item')

    const stale = await context.newPage()
    await stale.goto(url)
    await expect(name(stale)).toHaveValue('First item')
    if (workspace === 'drawn') await page.getByRole('gridcell').first().click()
    else await page.getByRole('button', { name: 'Complete next row' }).click()
    await expect.poll(async () => {
      const document = await saved()
      return workspace === 'drawn' ? document.pattern.cells[0][0] === '#7c3aed' : document.parts[0].completedRows === 1
    }).toBe(true)
    const baseline = await saved()

    await rename(stale, 'Renamed in older tab')
    await expect.poll(savedName).toBe('Renamed in older tab')
    const expected = workspace === 'drawn'
      ? { ...baseline, pattern: { ...baseline.pattern, name: 'Renamed in older tab' } }
      : { ...baseline, name: 'Renamed in older tab' }
    expect(await saved()).toEqual(expected)

    const downloadBackup = async () => {
      const pending = stale.waitForEvent('download')
      await stale.getByRole('button', { name: 'Save project', exact: true }).click()
      return JSON.parse(await readFile(await (await pending).path(), 'utf8'))
    }
    expect(await downloadBackup()).toEqual(expected)

    page.once('dialog', dialog => dialog.accept())
    await page.reload()
    await expect(name(page)).toHaveValue('Renamed in older tab')
    expect(await saved()).toEqual(expected)

    await rename(page, 'Newer name')
    await expect.poll(savedName).toBe('Newer name')
    await rename(stale, 'Conflicting draft')
    await expect(stale.getByText('This project changed in another browser tab.', { exact: false })).toBeVisible()
    await expect(name(stale)).toHaveValue('Conflicting draft')
    expect(await savedName()).toBe('Newer name')
    const draft = await downloadBackup()
    expect(workspace === 'drawn' ? draft.pattern.name : draft.name).toBe('Conflicting draft')
    await expect(stale.getByText('Downloaded the draft from this tab.', { exact: false })).toBeVisible()
    expect(await savedName()).toBe('Newer name')
  })
}
