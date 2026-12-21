import { MAX_LIVE_PROJECT_FILE_SIZE, type LiveProject } from '../../../types/livePattern'
import { appError } from '../../../utils/appError'
import { asLiveProject } from '../domain/liveProject'
import { asLiveLegend, asLiveLegendFile, MAX_LEGEND_FILE_SIZE } from '../domain/liveLegend'
import type { LiveLegendEntry } from '../../../types/livePattern'

export { MAX_LIVE_PROJECT_FILE_SIZE }

export function safeLiveProjectFilename(name: string): string {
  return `${safeLiveProjectBasename(name)}.stitch-live`
}

function safeLiveProjectBasename(name: string): string {
  const safe = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return safe || 'my-live-pattern'
}

export function createLiveProjectFile(project: LiveProject) {
  const validated = asLiveProject(project)
  return new File(
    [JSON.stringify(validated)],
    safeLiveProjectFilename(validated.name),
    { type: 'application/json' },
  )
}

export function downloadLiveProject(project: LiveProject) {
  downloadFile(createLiveProjectFile(project))
}

export function downloadLiveWrittenText(name: string, text: string) {
  downloadFile(new File([text], `${safeLiveProjectBasename(name)}-instructions.txt`, { type: 'text/plain;charset=utf-8' }))
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function downloadLiveLegend(name: string, legend: LiveLegendEntry[]) {
  downloadFile(new File([JSON.stringify({ format: 'stitch-legend', version: 1, entries: asLiveLegend(legend) })],
    `${safeLiveProjectBasename(name)}.stitch-legend`, { type: 'application/json' }))
}

export async function readLiveLegendFile(file: File) {
  if (file.size > MAX_LEGEND_FILE_SIZE) throw appError('liveProject.legendFile')
  let value: unknown
  try { value = JSON.parse(await file.text()) } catch { throw appError('liveProject.legendFile') }
  return asLiveLegendFile(value)
}

export async function readLiveProjectFile(file: File): Promise<LiveProject> {
  if (file.size > MAX_LIVE_PROJECT_FILE_SIZE) throw appError('liveProject.fileTooLarge')
  let value: unknown
  try {
    value = JSON.parse(await file.text())
  } catch {
    throw appError('liveProject.invalidJson')
  }
  return asLiveProject(value)
}
