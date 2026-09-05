import { ref } from 'vue'
import type { MaterialLengthUnit } from '../../../types/materials'

const STORAGE_KEY = 'stitch-material-length-unit'
let restored = false
const unit = ref<MaterialLengthUnit>('meters')

export function useMaterialUnitPreference() {
  if (!restored) {
    restored = true
    try {
      if (localStorage.getItem(STORAGE_KEY) === 'yards') unit.value = 'yards'
    } catch {
      // The preference remains available in memory when storage is unavailable.
    }
  }

  function setUnit(next: MaterialLengthUnit) {
    unit.value = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // The preference remains active for this page.
    }
  }

  return { unit, setUnit }
}
