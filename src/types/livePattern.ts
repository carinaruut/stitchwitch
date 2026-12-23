export const MAX_LIVE_PROJECT_NAME_LENGTH = 100
export const MAX_LIVE_PROJECT_COMPLETED_ROWS = 1_000_000
export const MAX_LIVE_PROJECT_TABS = 50
export const MAX_LIVE_PARTS = 50
export const MAX_LIVE_PART_NOTE_LENGTH = 500
export const MAX_LIVE_ROW_NOTE_LENGTH = 500
export const MAX_LIVE_STITCHES = 1_000_000
export const MAX_LIVE_STITCH_OPERATIONS = 10_000
export const MAX_LIVE_MIRROR_NOTATION_LENGTH = 120_000
export const MAX_LIVE_PROJECT_FILE_SIZE = 1_000_000

export const LIVE_STITCH_KINDS = ['increase', 'decrease', 'castOn', 'castOff', 'hold', 'resume', 'knit', 'purl', 'knitToLast', 'purlToLast', 'custom', 'note'] as const
export const LIVE_STITCH_TECHNIQUES = {
  M1L: { kind: 'increase', consumes: 0 },
  M1R: { kind: 'increase', consumes: 0 },
  YO: { kind: 'increase', consumes: 0 },
  KFB: { kind: 'increase', consumes: 1 },
  SSK: { kind: 'decrease', consumes: 2 },
  SKP: { kind: 'decrease', consumes: 2 },
  K2tog: { kind: 'decrease', consumes: 2 },
  P2tog: { kind: 'decrease', consumes: 2 },
} as const

export type LiveStitchOperationKind = typeof LIVE_STITCH_KINDS[number]
export type LiveStitchTechnique = keyof typeof LIVE_STITCH_TECHNIQUES
export type LiveStitchPosition = { from: 'start' | 'end'; count: number } | { from: 'sequence' }

export interface LiveStitchOperation {
  id?: string
  row: number
  kind: LiveStitchOperationKind
  quantity: number
  technique?: LiveStitchTechnique
  position?: LiveStitchPosition
  note?: string
  delta?: number
  abbreviation?: string
  stitchRule?: { consumes: number; delta: number }
}

export interface LiveLegendEntry {
  abbreviation: string
  description: string
  consumes: number
  delta: number
  builtIn?: true
}

export interface LivePart {
  id: string
  title: string
  note: string
  completedRows: number
  castOnStitches: number
  castOnNote?: string
  stitchOperations: LiveStitchOperation[]
  expandedRows?: number[]
  mirror?: { mode?: LiveMirrorMode; overrides: LiveMirrorOverride[] }
}

export type LiveMirrorMode = 'flat' | 'circular'

export interface LiveMirrorOverride {
  row: number
  notation: string
}

export interface LiveProject {
  format: 'stitch-live'
  version: 3 | 4
  name: string
  activePartId: string
  parts: LivePart[]
  legend?: LiveLegendEntry[]
}

export interface NewLiveProject {
  name: string
  castOnStitches?: number
}
