import { LIVE_STITCH_TECHNIQUES, MAX_LIVE_STITCHES, type LiveLegendEntry, type LiveStitchOperation, type LiveStitchTechnique } from '../../../types/livePattern'
import { appError } from '../../../utils/appError'

export const MAX_LEGEND_ENTRIES = 100
export const MAX_LEGEND_DESCRIPTION = 500
export const MAX_LEGEND_FILE_SIZE = 250_000
const reserved = new Set([...Object.keys(LIVE_STITCH_TECHNIQUES).map(key => key.toUpperCase()),
  'K', 'P', 'KNIT', 'PURL', 'CO', 'BO', 'CAST', 'BIND', 'HOLD', 'RESUME'])

export function asLiveLegend(value: unknown): LiveLegendEntry[] {
  if (!Array.isArray(value) || value.length > MAX_LEGEND_ENTRIES) throw appError('liveProject.legendInvalid')
  const seen = new Set<string>()
  return value.map((raw: unknown) => {
    if (!raw || typeof raw !== 'object') throw appError('liveProject.legendInvalid')
    const entry = raw as Partial<LiveLegendEntry>
    const token = typeof entry.abbreviation === 'string' ? entry.abbreviation.trim().toUpperCase() : ''
    // SKP was available as a custom abbreviation before it became a default.
    const builtIn = entry.builtIn === true || token === 'SKP' ? defaultEntries.find(([, abbreviation]) => abbreviation.toUpperCase() === token)?.[1] : undefined
    const abbreviation = builtIn ?? token
    if (!builtIn && (entry.builtIn !== undefined || !/^[A-Z][A-Z0-9_-]{0,15}$/.test(token) || reserved.has(token) || /^(K|P|KNIT|PURL|CO|BO)\d+$/.test(token))) {
      throw appError('liveProject.legendAbbreviation')
    }
    if (seen.has(abbreviation)) throw appError('liveProject.legendDuplicate', { abbreviation })
    seen.add(abbreviation)
    const description = typeof entry.description === 'string' ? entry.description.trim() : ''
    const { consumes, delta } = entry
    if (!description || description.length > MAX_LEGEND_DESCRIPTION || typeof consumes !== 'number' || typeof delta !== 'number'
      || !Number.isSafeInteger(consumes) || consumes < 0 || consumes > MAX_LIVE_STITCHES
      || !Number.isSafeInteger(delta) || Math.abs(delta) > MAX_LIVE_STITCHES || consumes + delta < 0 || consumes + delta > MAX_LIVE_STITCHES) {
      throw appError('liveProject.legendInvalid')
    }
    if (builtIn && !isNamedTechnique(builtIn) && (consumes !== 0 || delta !== 0)) throw appError('liveProject.legendInvalid')
    return { abbreviation, description, consumes, delta, ...(builtIn && { builtIn: true as const }) }
  })
}

const defaultNotation = {
  knit: 'k', purl: 'p', knitToLast: 'k to last', purlToLast: 'p to last',
  castOn: 'CO', castOff: 'BO', hold: 'hold', resume: 'resume',
} as const
type DefaultNotationKind = keyof typeof defaultNotation
type Describe = (key: string) => string

export type LiveLegendMeaning = Pick<LiveLegendEntry, 'abbreviation' | 'description'>

const defaultEntries: [string, string][] = [
  ...Object.entries(defaultNotation),
  ...Object.keys(LIVE_STITCH_TECHNIQUES).map((technique): [string, string] => [technique, technique]),
]

export function isNamedTechnique(token: string): token is LiveStitchTechnique {
  return Object.hasOwn(LIVE_STITCH_TECHNIQUES, token)
}

export function techniqueRule(technique: LiveStitchTechnique, legend?: readonly LiveLegendEntry[]) {
  const { consumes, kind } = LIVE_STITCH_TECHNIQUES[technique]
  const delta = kind === 'increase' ? 1 : -1
  const override = legend?.find(entry => entry.builtIn && entry.abbreviation === technique)
  return { consumes: override?.consumes ?? consumes, delta: override?.delta ?? delta }
}

export function techniqueOverride(technique: LiveStitchTechnique, legend?: readonly LiveLegendEntry[]) {
  const base = techniqueRule(technique)
  const rule = techniqueRule(technique, legend)
  return rule.consumes !== base.consumes || rule.delta !== base.delta ? rule : undefined
}

export function defaultLegendMeanings(t: Describe, used?: ReadonlySet<string | undefined>, legend?: readonly LiveLegendEntry[]): LiveLegendMeaning[] {
  return defaultEntries.flatMap(([key, abbreviation]) => !used || used.has(abbreviation)
    ? [{ abbreviation, description: legend?.find(entry => entry.builtIn && entry.abbreviation === abbreviation)?.description ?? t(`livePattern.legend.defaults.${key}`) }] : [])
}

export function defaultLegendEntry(meaning: LiveLegendMeaning, legend?: readonly LiveLegendEntry[]): LiveLegendEntry {
  return { ...meaning, ...(isNamedTechnique(meaning.abbreviation) ? techniqueRule(meaning.abbreviation, legend) : { consumes: 0, delta: 0 }), builtIn: true }
}

export function legendEntriesUsed(legend: readonly LiveLegendEntry[] | undefined, operations: readonly LiveStitchOperation[], t: Describe): LiveLegendMeaning[] {
  const used = new Set(operations.map(operation => operation.abbreviation ?? operation.technique
    ?? defaultNotation[operation.kind as DefaultNotationKind]))
  return [...defaultLegendMeanings(t, used, legend), ...(legend?.filter(entry => !entry.builtIn && used.has(entry.abbreviation)) ?? [])]
}

export function asLiveLegendFile(value: unknown) {
  if (!value || typeof value !== 'object' || !('format' in value) || value.format !== 'stitch-legend'
    || !('version' in value) || value.version !== 1 || !('entries' in value)) throw appError('liveProject.legendFile')
  return asLiveLegend(value.entries)
}
