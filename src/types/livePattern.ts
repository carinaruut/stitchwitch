export const MAX_LIVE_PROJECT_NAME_LENGTH = 100
export const MAX_LIVE_PROJECT_COMPLETED_ROWS = 1_000_000
export const MAX_LIVE_PROJECT_TABS = 50

export type LivePatternUnit = 'row' | 'round'

export interface LiveProject {
  format: 'stitch-live'
  version: 1
  name: string
  unit: LivePatternUnit
  completedRows: number
}

export interface NewLiveProject {
  name: string
  unit?: LivePatternUnit
}
