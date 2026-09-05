import type { StitchProject } from '../../../types/tracker'
import { asStitchProject } from '../../../utils/project'
import { appError } from '../../../utils/appError'
import { portablePatternMaterialAssignments } from '../../materials/domain/materialValidation'

export function safeFilename(name: string): string {
  const safe = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${safe || 'my-pattern'}.stitch-project`
}

export function createProjectFile(project: StitchProject) {
  const validated = asStitchProject(project)
  const portable: StitchProject = {
    ...validated,
    pattern: {
      ...validated.pattern,
      materials: portablePatternMaterialAssignments(validated.pattern.materials),
    },
  }
  return new File([JSON.stringify(portable, null, 2)], safeFilename(project.pattern.name), { type: 'application/json' })
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function downloadProject(project: StitchProject) {
  downloadFile(createProjectFile(project))
}

export async function readProjectFile(file: File): Promise<StitchProject> {
  if (file.size > 10_000_000) throw appError('files.selectedTooLarge')
  let value: unknown
  try {
    value = JSON.parse(await file.text())
  } catch {
    throw appError('files.invalidJson')
  }
  const project = asStitchProject(value)
  project.pattern.materials = portablePatternMaterialAssignments(project.pattern.materials)
  return project
}
