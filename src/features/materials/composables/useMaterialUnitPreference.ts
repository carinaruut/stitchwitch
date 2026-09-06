import { ref } from 'vue'
import type { MaterialLengthUnit, MaterialWeightUnit } from '../../../types/materials'

const STORAGE_KEY = 'stitch-material-length-unit'
const WEIGHT_STORAGE_KEY = 'stitch-material-weight-unit'
let restored = false
const unit = ref<MaterialLengthUnit>('meters')
const weightUnit = ref<MaterialWeightUnit>('grams')

export function useMaterialUnitPreference() {
  if (!restored) {
    restored = true
    try {
      if (localStorage.getItem(STORAGE_KEY) === 'yards') unit.value = 'yards'
      if (localStorage.getItem(WEIGHT_STORAGE_KEY) === 'ounces') weightUnit.value = 'ounces'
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

  function setWeightUnit(next: MaterialWeightUnit) {
    weightUnit.value = next
    try {
      localStorage.setItem(WEIGHT_STORAGE_KEY, next)
    } catch {
      // The preference remains active for this page.
    }
  }

  return { unit, setUnit, weightUnit, setWeightUnit }
}
