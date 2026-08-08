import { normalizeSchedule } from './normalizeSchedule'
import type { ScheduleMonth } from './types'

/** v2：系統預設以空白班表為初始值（不再沿用舊範例快取） */
const KEY = 'work-schedule:v2'

export function loadSchedule(): ScheduleMonth | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    return normalizeSchedule(JSON.parse(raw) as ScheduleMonth)
  } catch {
    return null
  }
}

export function saveSchedule(schedule: ScheduleMonth): void {
  const normalized = normalizeSchedule(schedule)
  localStorage.setItem(KEY, JSON.stringify(normalized))
}
