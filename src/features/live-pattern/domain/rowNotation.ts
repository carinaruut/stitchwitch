import { LIVE_STITCH_TECHNIQUES, MAX_LIVE_STITCH_OPERATIONS, MAX_LIVE_STITCHES, type LiveLegendEntry, type LiveStitchOperation, type LiveStitchTechnique } from '../../../types/livePattern'
import { AppError, appError } from '../../../utils/appError'
import { isReferenceTerm, techniqueOverride } from './liveLegend'

const techniques = new Map<string, LiveStitchTechnique>(
  (Object.keys(LIVE_STITCH_TECHNIQUES) as LiveStitchTechnique[]).map(key => [key.toLowerCase(), key]),
)
techniques.set('s2kp2', 'CDD')

export function parseRowNotation(text: string, row: number, limit = MAX_LIVE_STITCH_OPERATIONS, legend: readonly LiveLegendEntry[] = []): LiveStitchOperation[] {
  return readNotation(text, row, limit, legend)
}

export function readRowInstructions(text: string, row: number, limit = MAX_LIVE_STITCH_OPERATIONS, legend: readonly LiveLegendEntry[] = []) {
  const missing = new Map<string, string>()
  let manual = false
  const operations = readNotation(text, row, limit, legend, token => {
    manual = true
    const term = token.replace(/\s+/g, ' ')
    if (!term || isReferenceTerm(term)) return
    const modifier = /^(.*?)\s+(wyif|wyib)$/i.exec(term)
    if (modifier) {
      try {
        parseRowNotation(modifier[1]!, row, 1, legend)
        return
      } catch { /* The instruction before the modifier is also unrecognized. */ }
    }
    const label = term.length > 64 ? `${term.slice(0, 63)}…` : term
    missing.set(label.toLowerCase(), missing.get(label.toLowerCase()) ?? label)
  })
  return { operations, manual, missing: [...missing.values()] }
}

export function manualRowInstruction(text: string, row: number, total: number): LiveStitchOperation {
  return { row, kind: 'instruction', quantity: total, text: text.trim(), position: { from: 'sequence' } }
}

export function validManualTotal(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_LIVE_STITCHES
}

function readNotation(text: string, row: number, limit: number, legend: readonly LiveLegendEntry[], onUnknown?: (token: string) => void): LiveStitchOperation[] {
  const operations: LiveStitchOperation[] = []
  const groups: string[] = []
  let bracket = false
  let start = 0
  for (let index = 0; index < text.length; index++) {
    if (text[index] === '[') bracket = true
    if (text[index] === ']') bracket = false
    if (text[index] === ',' && !bracket) {
      groups.push(text.slice(start, index).trim())
      start = index + 1
    }
  }
  groups.push(text.slice(start).trim())
  for (const group of groups) {
    if (!group) continue
    const repeat = /^\[([^\]]+)\]\s*[x×]\s*(\d+)$/i.exec(group)
    const times = repeat ? Number(repeat[2]) : 1
    const tokens = repeat ? repeat[1]!.split(',').map(token => token.trim()).filter(Boolean) : [group]
    if (!tokens.length) continue
    const tooMany = !Number.isSafeInteger(times) || times < 1 || operations.length + times * tokens.length > limit
    if (tooMany) {
      if (!onUnknown) throw appError('liveProject.stitchOperations')
      onUnknown(group)
      continue
    }
    const parseToken = (token: string): LiveStitchOperation => {
      const base = { row, position: { from: 'sequence' } as const }
      const castOn = /^(?:CO|cast\s+on)\s*(\d+)(?:\s+sts)?$/i.exec(token.trim())
      if (castOn) {
        const quantity = Number(castOn[1])
        if (quantity >= 1 && quantity <= MAX_LIVE_STITCHES) return { ...base, kind: 'castOn', quantity }
      }
      const castOff = /^(?:BO|cast\s+off|bind\s+off)\s*(\d+)(?:\s+sts)?$/i.exec(token.trim())
      if (castOff) {
        const quantity = Number(castOff[1])
        if (quantity >= 1 && quantity <= MAX_LIVE_STITCHES) return { ...base, kind: 'castOff', quantity }
      }
      const transfer = /^(hold|resume)\s+(\d+)(?:\s+sts)?$/i.exec(token.trim())
      if (transfer) {
        const quantity = Number(transfer[2])
        if (quantity >= 1 && quantity <= MAX_LIVE_STITCHES) {
          return { ...base, kind: transfer[1]!.toLowerCase() === 'hold' ? 'hold' : 'resume', quantity }
        }
      }
      const work = /^(k(?:nit)?|p(?:url)?)\s*(to\s+last\s+)?(\d+)(?:\s+sts)?$/i.exec(token.trim())
      if (work) {
        const quantity = Number(work[3])
        if (quantity <= MAX_LIVE_STITCHES && quantity >= (work[2] ? 0 : 1)) {
          const knit = work[1]!.toLowerCase().startsWith('k')
          return { ...base, kind: work[2] ? (knit ? 'knitToLast' : 'purlToLast') : (knit ? 'knit' : 'purl'), quantity }
        }
      }
      const custom = legend.find(entry => !entry.builtIn && entry.abbreviation === token.trim().toUpperCase())
      if (custom) return { ...base, kind: 'custom', abbreviation: custom.abbreviation, quantity: custom.consumes, delta: custom.delta }
      const repeatCount = /[×x]\s*(\d+)$/i.exec(token.trim())
      const name = token.trim().slice(0, repeatCount?.index).trimEnd().toLowerCase().replace(/[-\s]*(tbl|tfl)$/, ' $1')
      const loopWork = /^([kp])(\d*) (tbl|tfl)$/.exec(name)
      const technique = techniques.get(loopWork ? `${loopWork[1]} ${loopWork[3]}` : name.replace(/^([kp][23]tog) tfl$/, '$1'))
      const quantity = Number(loopWork?.[2] || 1) * Number(repeatCount?.[1] ?? 1)
      if (loopWork?.[3] === 'tfl' && quantity >= 1 && quantity <= MAX_LIVE_STITCHES) {
        return { ...base, kind: loopWork[1] === 'k' ? 'knit' : 'purl', quantity }
      }
      if (technique && quantity >= 1 && quantity <= MAX_LIVE_STITCHES) {
        const stitchRule = techniqueOverride(technique, legend)
        return { ...base, kind: LIVE_STITCH_TECHNIQUES[technique].kind, technique, quantity, ...(stitchRule && { stitchRule }) }
      }
      throw appError('liveProject.rowNotation', { token: token.trim().slice(0, 48) })
    }
    const steps = tokens.map(token => {
      try {
        return parseToken(token)
      } catch (error) {
        if (!onUnknown || !(error instanceof AppError) || error.translationKey !== 'errors.liveProject.rowNotation') throw error
        onUnknown(token)
      }
    })
    if (steps.some(step => !step)) continue
    for (let index = 0; index < times; index++) operations.push(...steps as LiveStitchOperation[])
  }
  return operations
}

export function rowNotationToken(operation: LiveStitchOperation): string | undefined {
  if (operation.position && operation.position.from !== 'sequence') return undefined
  const { kind, quantity, technique } = operation
  if (kind === 'instruction') return operation.text
  if (kind === 'custom' && operation.abbreviation && operation.position) return operation.abbreviation
  if (kind === 'castOn' && operation.position) return `CO ${quantity}`
  if (kind === 'castOff' && operation.position) return `BO ${quantity}`
  if ((kind === 'hold' || kind === 'resume') && operation.position) return `${kind} ${quantity}`
  if (technique && operation.position) return quantity === 1 ? technique : `${technique} × ${quantity}`
  if (kind === 'knit' || kind === 'purl') return `${kind === 'knit' ? 'k' : 'p'}${quantity}`
  if (kind === 'knitToLast' || kind === 'purlToLast') return `${kind === 'knitToLast' ? 'k' : 'p'} to last ${quantity}`
  return undefined
}

export function formatRowNotation(tokens: string[], groupRepeats = true): string {
  if (!groupRepeats) return tokens.join(', ')
  // Find the smallest exact repeating unit without repeatedly scanning a long row.
  const prefix = [0]
  for (let index = 1; index < tokens.length; index++) {
    let length = prefix[index - 1]!
    while (length > 0 && tokens[index] !== tokens[length]) length = prefix[length - 1]!
    prefix.push(length + Number(tokens[index] === tokens[length]))
  }
  const unit = tokens.length - (prefix.at(-1) ?? 0)
  if (unit && unit < tokens.length && tokens.length % unit === 0) {
    return `[${tokens.slice(0, unit).join(', ')}] × ${tokens.length / unit}`
  }
  const blocks: string[] = []
  for (let start = 0; start < tokens.length;) {
    let best = { text: tokens[start]!, length: 1, saved: 0 }
    // Bound the search for local motifs; whole-row repeats above have no width limit.
    const maxWidth = Math.min(32, Math.floor((tokens.length - start) / 2))
    for (let width = 1; width <= maxWidth; width++) {
      if (tokens[start] !== tokens[start + width]) continue
      let end = start + width + 1
      while (end < tokens.length && tokens[end] === tokens[end - width]) end++
      const times = Math.floor((end - start) / width)
      if (times < 2) continue
      const motif = tokens.slice(start, start + width).join(', ')
      const text = `[${motif}] × ${times}`
      const saved = times * (motif.length + 2) - 2 - text.length
      if (saved > best.saved) best = { text, length: width * times, saved }
    }
    blocks.push(best.text)
    start += best.length
  }
  return blocks.join(', ')
}

export function reformatRowNotation(text: string, row: number, groupRepeats: boolean, legend?: readonly LiveLegendEntry[]): string {
  try {
    const tokens = parseRowNotation(text, row, undefined, legend).map(rowNotationToken)
    return tokens.every(token => token !== undefined) ? formatRowNotation(tokens, groupRepeats) : text
  } catch {
    // Keep an incomplete draft intact so it can still be edited.
    return text
  }
}

export function updateExpandedRows(rows: number[] | undefined, row: number, groupRepeats: boolean): number[] {
  return groupRepeats ? (rows ?? []).filter(number => number !== row) : [...(rows ?? []), row]
}
