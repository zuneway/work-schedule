import { skipsAutoShift } from './staffGroups'
import type { DayCell, ScheduleMonth, TimeRange } from './types'

const SHIFT_A: TimeRange = { start: '10:30', end: '18:30' }
const SHIFT_P: TimeRange = { start: '13:30', end: '21:30' }
/** A / P 班固定時數 */
export const SHIFT_AP_MINUTES = 8 * 60
/**
 * 不排 A/P 的職位（老闆、主管等）：格子空白或 ★ 視為全天出勤
 * （店時 10:30–21:30 = 11 小時）
 */
export const UNSCHEDULED_ROLE_MINUTES = 11 * 60

export function parseTimeToMinutes(t: string): number | null {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

/** 時段長度（上班時數不扣用餐） */
export function rangeMinutes(range: TimeRange): number {
  const a = parseTimeToMinutes(range.start)
  const b = parseTimeToMinutes(range.end)
  if (a == null || b == null || b <= a) return 0
  return Math.max(0, b - a)
}

export function cellWorkMinutes(
  cell: DayCell | undefined,
  opts?: { unscheduledRole?: boolean },
): number {
  const unscheduledRole = Boolean(opts?.unscheduledRole)

  if (!cell || cell.kind === 'EMPTY') {
    return unscheduledRole ? UNSCHEDULED_ROLE_MINUTES : 0
  }

  switch (cell.kind) {
    case 'A':
    case 'P':
      return SHIFT_AP_MINUTES
    case 'CUSTOM':
    case 'SPLIT':
      return (cell.segments ?? []).reduce((sum, seg) => sum + rangeMinutes(seg), 0)
    case 'STAR':
      // 不排班職位的 ★／空白皆以全天 11h；其餘以 8h 估算
      return unscheduledRole ? UNSCHEDULED_ROLE_MINUTES : SHIFT_AP_MINUTES
    case 'OFF':
      return 0
    default:
      return 0
  }
}

export function formatHours(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

export interface StaffHoursSummary {
  staffId: string
  name: string
  workDays: number
  offDays: number
  minutes: number
  byKind: Record<string, number>
}

export function summarizeMonth(schedule: ScheduleMonth): StaffHoursSummary[] {
  return schedule.staff.map((s) => {
    const row = schedule.cells[s.id] ?? {}
    const unscheduledRole = skipsAutoShift(schedule, s.group)
    let workDays = 0
    let offDays = 0
    let minutes = 0
    const byKind: Record<string, number> = {}

    for (let d = 1; d <= daysInMonth(schedule.year, schedule.month); d++) {
      const cell = row[d]
      if (cell?.kind === 'OFF') {
        offDays += 1
        byKind.OFF = (byKind.OFF ?? 0) + 1
        continue
      }

      const empty = !cell || cell.kind === 'EMPTY'
      if (empty && !unscheduledRole) continue

      const m = cellWorkMinutes(cell, { unscheduledRole })
      if (m <= 0) continue

      workDays += 1
      minutes += m
      const kindKey = empty ? 'FULL' : cell!.kind
      byKind[kindKey] = (byKind[kindKey] ?? 0) + 1
    }

    return { staffId: s.id, name: s.name, workDays, offDays, minutes, byKind }
  })
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

export function weekdayLabel(year: number, month: number, day: number): string {
  const labels = ['日', '一', '二', '三', '四', '五', '六']
  return labels[new Date(year, month - 1, day).getDay()]
}

export function isWeekend(year: number, month: number, day: number): boolean {
  const w = new Date(year, month - 1, day).getDay()
  return w === 0 || w === 6
}

export { SHIFT_A, SHIFT_P }
