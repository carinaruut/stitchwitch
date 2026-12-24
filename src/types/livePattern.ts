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

export const LIVE_STITCH_KINDS = ['increase', 'decrease', 'castOn', 'castOff', 'hold', 'resume', 'knit', 'purl', 'knitToLast', 'purlToLast', 'work', 'custom', 'note', 'instruction'] as const

export const ADDITIONAL_LIVE_STITCH_TECHNIQUES = {
  'k tbl': { kind: 'work', consumes: 1, delta: 0 },
  'p tbl': { kind: 'work', consumes: 1, delta: 0 },
  sl1k: { kind: 'work', consumes: 1, delta: 0 },
  sl1p: { kind: 'work', consumes: 1, delta: 0 },
  PFB: { kind: 'increase', consumes: 1, delta: 1 },
  M1LP: { kind: 'increase', consumes: 0, delta: 1 },
  M1RP: { kind: 'increase', consumes: 0, delta: 1 },
  KFBF: { kind: 'increase', consumes: 1, delta: 2 },
  'k2tog tbl': { kind: 'decrease', consumes: 2, delta: -1 },
  'p2tog tbl': { kind: 'decrease', consumes: 2, delta: -1 },
  SSP: { kind: 'decrease', consumes: 2, delta: -1 },
  k3tog: { kind: 'decrease', consumes: 3, delta: -2 },
  p3tog: { kind: 'decrease', consumes: 3, delta: -2 },
  CDD: { kind: 'decrease', consumes: 3, delta: -2 },
  PM: { kind: 'work', consumes: 0, delta: 0 },
  SM: { kind: 'work', consumes: 0, delta: 0 },
  RM: { kind: 'work', consumes: 0, delta: 0 },
} as const

export const LIVE_STITCH_TECHNIQUES = {
  M1L: { kind: 'increase', consumes: 0, delta: 1 },
  M1R: { kind: 'increase', consumes: 0, delta: 1 },
  YO: { kind: 'increase', consumes: 0, delta: 1 },
  KFB: { kind: 'increase', consumes: 1, delta: 1 },
  SSK: { kind: 'decrease', consumes: 2, delta: -1 },
  SKP: { kind: 'decrease', consumes: 2, delta: -1 },
  K2tog: { kind: 'decrease', consumes: 2, delta: -1 },
  P2tog: { kind: 'decrease', consumes: 2, delta: -1 },
  ...ADDITIONAL_LIVE_STITCH_TECHNIQUES,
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
  text?: string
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
  rowCompletionTimes?: Partial<Record<number, number>>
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
  manualTotal?: number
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
