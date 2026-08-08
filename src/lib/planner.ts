import { daysInMonth } from './hours'
import { getRowStyle, newRowStyleId, resolveRowStyles, skipsAutoShift } from './staffGroups'
import type { DayCell, MonthEvent, RowStyle, ScheduleMonth, StaffMember } from './types'

/** 自動排班／問題排班共用規則說明 */
export const SHIFT_RULES = [
  { id: 'intern-off', label: '實習生每天至少一位休假' },
  { id: 'need-A', label: '每日 A 班至少一人' },
  { id: 'need-P', label: '每日 P 班至少一人' },
  { id: 'max-A', label: '每日 A 班不可超過兩人' },
  { id: 'max-P', label: '每日 P 班不可超過兩人' },
] as const

export type ShiftRuleId = (typeof SHIFT_RULES)[number]['id']

export type ShiftRuleIssue = {
  day: number
  ruleId: ShiftRuleId
  ruleLabel: string
  message: string
}

export function isInternStaff(
  schedule: Pick<ScheduleMonth, 'rowStyles' | 'colors'>,
  staff: StaffMember,
): boolean {
  if (staff.group === 'intern') return true
  const label = getRowStyle(schedule, staff.group).label || ''
  return label.includes('實習')
}

function dayShiftCounts(schedule: ScheduleMonth, day: number): { a: number; p: number; aNames: string[]; pNames: string[] } {
  const aNames: string[] = []
  const pNames: string[] = []
  for (const s of schedule.staff) {
    const kind = schedule.cells[s.id]?.[day]?.kind
    if (kind === 'A') aNames.push(s.name)
    if (kind === 'P') pNames.push(s.name)
  }
  return { a: aNames.length, p: pNames.length, aNames, pNames }
}

function isEmptyCell(cell: DayCell | undefined): boolean {
  return !cell || cell.kind === 'EMPTY'
}

/** 依規則偵測問題排班 */
export function checkShiftRules(schedule: ScheduleMonth): ShiftRuleIssue[] {
  const dim = daysInMonth(schedule.year, schedule.month)
  const interns = schedule.staff.filter((s) => isInternStaff(schedule, s))
  const issues: ShiftRuleIssue[] = []
  const labelOf = (id: ShiftRuleId) => SHIFT_RULES.find((r) => r.id === id)!.label

  for (let d = 1; d <= dim; d++) {
    if (interns.length > 0) {
      const offInterns = interns.filter((s) => schedule.cells[s.id]?.[d]?.kind === 'OFF')
      if (offInterns.length < 1) {
        issues.push({
          day: d,
          ruleId: 'intern-off',
          ruleLabel: labelOf('intern-off'),
          message: `${d} 日：實習生無人休假（${interns.map((s) => s.name).join('、')}）`,
        })
      }
    }

    const { a, p, aNames, pNames } = dayShiftCounts(schedule, d)
    if (a < 1) {
      issues.push({
        day: d,
        ruleId: 'need-A',
        ruleLabel: labelOf('need-A'),
        message: `${d} 日：缺少 A 班`,
      })
    }
    if (p < 1) {
      issues.push({
        day: d,
        ruleId: 'need-P',
        ruleLabel: labelOf('need-P'),
        message: `${d} 日：缺少 P 班`,
      })
    }
    if (a > 2) {
      issues.push({
        day: d,
        ruleId: 'max-A',
        ruleLabel: labelOf('max-A'),
        message: `${d} 日：A 班 ${a} 人（${aNames.join('、')}），超過 2 人`,
      })
    }
    if (p > 2) {
      issues.push({
        day: d,
        ruleId: 'max-P',
        ruleLabel: labelOf('max-P'),
        message: `${d} 日：P 班 ${p} 人（${pNames.join('、')}），超過 2 人`,
      })
    }
  }

  return issues
}

/**
 * 休假先排完後，對空格自動排 A/P，並盡量符合：
 * 實習生每日至少一人休、A/P 各至少一人、A/P 各最多兩人。
 */
export function autoFillShifts(
  schedule: ScheduleMonth,
  opts?: { onlyStaffIds?: string[]; preferStart?: 'A' | 'P' },
): ScheduleMonth {
  const only = opts?.onlyStaffIds ? new Set(opts.onlyStaffIds) : null
  const next: ScheduleMonth = {
    ...schedule,
    cells: structuredClone(schedule.cells),
  }
  const dim = daysInMonth(schedule.year, schedule.month)
  const prefer = opts?.preferStart ?? 'A'

  const fillable = schedule.staff.filter((staff) => {
    if (only) return only.has(staff.id)
    return !skipsAutoShift(schedule, staff.group)
  })
  const interns = schedule.staff.filter((s) => isInternStaff(schedule, s))

  for (const staff of schedule.staff) {
    if (!next.cells[staff.id]) next.cells[staff.id] = {}
  }

  for (let d = 1; d <= dim; d++) {
    // 1) 實習生：若當日無人休，優先對空格實習生排休
    if (interns.length > 0) {
      const hasInternOff = interns.some((s) => next.cells[s.id]?.[d]?.kind === 'OFF')
      if (!hasInternOff) {
        const emptyIntern =
          interns.find((s) => only?.has(s.id) && isEmptyCell(next.cells[s.id]?.[d])) ??
          interns.find((s) => isEmptyCell(next.cells[s.id]?.[d]))
        if (emptyIntern) {
          next.cells[emptyIntern.id][d] = { kind: 'OFF' }
        }
      }
    }

    // 2) 對可排人員的空格填 A/P（受每日人數上限／下限約束）
    let countA = 0
    let countP = 0
    for (const s of schedule.staff) {
      const kind = next.cells[s.id]?.[d]?.kind
      if (kind === 'A') countA++
      if (kind === 'P') countP++
    }

    const empties = fillable.filter((s) => isEmptyCell(next.cells[s.id]?.[d]))
    let preferNext: 'A' | 'P' = prefer

    for (const staff of empties) {
      const needA = countA < 1
      const needP = countP < 1
      const canA = countA < 2
      const canP = countP < 2
      let kind: 'A' | 'P' | null = null

      if (needA && canA && !(needP && canP && countP < countA)) {
        kind = 'A'
      } else if (needP && canP) {
        kind = 'P'
      } else if (canA && canP) {
        kind = preferNext
      } else if (canA) {
        kind = 'A'
      } else if (canP) {
        kind = 'P'
      }

      if (!kind) continue
      next.cells[staff.id][d] = { kind }
      if (kind === 'A') countA++
      else countP++
      preferNext = kind === 'A' ? 'P' : 'A'
    }
  }

  return next
}

/** 檢查同日多人休假；可只偵測選定列別（人員類別） */
export function checkHolidayOverlap(
  schedule: ScheduleMonth,
  opts?: { groupIds?: string[]; minCount?: number },
): {
  day: number
  names: string[]
  groups: string[]
}[] {
  const dim = daysInMonth(schedule.year, schedule.month)
  const minCount = opts?.minCount ?? 2
  const filter = opts?.groupIds?.length ? new Set(opts.groupIds) : null
  const hits: { day: number; names: string[]; groups: string[] }[] = []

  for (let d = 1; d <= dim; d++) {
    const names: string[] = []
    const groups: string[] = []
    for (const s of schedule.staff) {
      if (filter && !filter.has(s.group)) continue
      const cell = schedule.cells[s.id]?.[d]
      if (cell?.kind === 'OFF') {
        names.push(s.name)
        groups.push(s.group)
      }
    }
    if (names.length >= minCount) hits.push({ day: d, names, groups })
  }
  return hits
}

export function markDaysOff(
  schedule: ScheduleMonth,
  staffIds: string[],
  days: number[],
): ScheduleMonth {
  let next = schedule
  for (const staffId of staffIds) {
    for (const day of days) {
      next = setCell(next, staffId, day, { kind: 'OFF' })
    }
  }
  return next
}

function nextStaffId(): string {
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export function addStaff(
  schedule: ScheduleMonth,
  name: string,
  group?: string,
  atIndex?: number,
): ScheduleMonth {
  const trimmed = name.trim() || '未命名'
  const styles = resolveRowStyles(schedule)
  const id = nextStaffId()
  const resolved =
    group && styles.some((s) => s.id === group)
      ? group
      : (styles.find((s) => s.id === 'fulltime')?.id ?? styles[0]?.id ?? 'fulltime')
  const member: StaffMember = {
    id,
    name: trimmed,
    group: resolved,
  }
  const staff = [...schedule.staff]
  const index =
    atIndex == null ? staff.length : Math.max(0, Math.min(atIndex, staff.length))
  staff.splice(index, 0, member)
  return {
    ...schedule,
    rowStyles: styles,
    staff,
    cells: { ...schedule.cells, [id]: {} },
  }
}

export function removeStaff(schedule: ScheduleMonth, staffId: string): ScheduleMonth {
  const cells = structuredClone(schedule.cells)
  delete cells[staffId]
  return {
    ...schedule,
    staff: schedule.staff.filter((s) => s.id !== staffId),
    cells,
  }
}

export function renameStaff(schedule: ScheduleMonth, staffId: string, name: string): ScheduleMonth {
  return {
    ...schedule,
    staff: schedule.staff.map((s) => (s.id === staffId ? { ...s, name } : s)),
  }
}

export function updateStaffGroup(
  schedule: ScheduleMonth,
  staffId: string,
  group: string,
): ScheduleMonth {
  return {
    ...schedule,
    staff: schedule.staff.map((s) => (s.id === staffId ? { ...s, group } : s)),
  }
}

/** 將 fromId 人員列移到 toId 的位置 */
export function reorderStaff(
  schedule: ScheduleMonth,
  fromId: string,
  toId: string,
): ScheduleMonth {
  if (fromId === toId) return schedule
  const from = schedule.staff.findIndex((s) => s.id === fromId)
  const to = schedule.staff.findIndex((s) => s.id === toId)
  if (from < 0 || to < 0) return schedule
  const staff = [...schedule.staff]
  const [moved] = staff.splice(from, 1)
  staff.splice(to, 0, moved)
  return { ...schedule, staff }
}

/** 將 fromId 插入到 toIndex（0 = 最前，length = 最後） */
export function reorderStaffAt(
  schedule: ScheduleMonth,
  fromId: string,
  toIndex: number,
): ScheduleMonth {
  const from = schedule.staff.findIndex((s) => s.id === fromId)
  if (from < 0) return schedule
  const staff = [...schedule.staff]
  const [moved] = staff.splice(from, 1)
  let insert = Math.max(0, Math.min(toIndex, staff.length + 1))
  if (from < insert) insert -= 1
  insert = Math.max(0, Math.min(insert, staff.length))
  staff.splice(insert, 0, moved)
  return { ...schedule, staff }
}

export function setRowStyles(schedule: ScheduleMonth, rowStyles: RowStyle[]): ScheduleMonth {
  const styles = rowStyles.length ? rowStyles : resolveRowStyles(schedule)
  const fallback = styles[0]?.id ?? 'fulltime'
  return {
    ...schedule,
    rowStyles: styles,
    staff: schedule.staff.map((s) =>
      styles.some((r) => r.id === s.group) ? s : { ...s, group: fallback },
    ),
  }
}

export function updateRowStyle(
  schedule: ScheduleMonth,
  id: string,
  patch: Partial<Pick<RowStyle, 'label' | 'color' | 'skipAutoShift'>>,
): ScheduleMonth {
  const styles = resolveRowStyles(schedule).map((s) => (s.id === id ? { ...s, ...patch } : s))
  return setRowStyles(schedule, styles)
}

export function addRowStyle(schedule: ScheduleMonth, label = '新列別'): ScheduleMonth {
  const styles = resolveRowStyles(schedule)
  const next: RowStyle = {
    id: newRowStyleId(),
    label,
    color: '#e8f8ef',
  }
  return setRowStyles(schedule, [...styles, next])
}

export function removeRowStyle(schedule: ScheduleMonth, id: string): ScheduleMonth {
  const styles = resolveRowStyles(schedule)
  if (styles.length <= 1) return schedule
  const next = styles.filter((s) => s.id !== id)
  return setRowStyles(schedule, next)
}

export function setCell(
  schedule: ScheduleMonth,
  staffId: string,
  day: number,
  cell: DayCell,
): ScheduleMonth {
  const cells = structuredClone(schedule.cells)
  if (!cells[staffId]) cells[staffId] = {}
  if (cell.kind === 'EMPTY') {
    delete cells[staffId][day]
  } else {
    cells[staffId][day] = cell
  }
  return { ...schedule, cells }
}

export function clearWorkKeepLeave(schedule: ScheduleMonth): ScheduleMonth {
  const cells = structuredClone(schedule.cells)
  for (const s of schedule.staff) {
    const row = cells[s.id]
    if (!row) continue
    for (const day of Object.keys(row)) {
      const d = Number(day)
      if (row[d]?.kind !== 'OFF') delete row[d]
    }
  }
  return { ...schedule, cells }
}

export const DUTY_CODES = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i))

export function scheduleTitle(year: number, month: number): string {
  return `${year} 年 ${month} 月 班表`
}

export function setYearMonth(
  schedule: ScheduleMonth,
  year: number,
  month: number,
): ScheduleMonth {
  const y = Math.min(2100, Math.max(2000, Math.round(year)))
  const m = Math.min(12, Math.max(1, Math.round(month)))
  return {
    ...schedule,
    year: y,
    month: m,
    title: scheduleTitle(y, m),
  }
}

export function setDutyDay(
  schedule: ScheduleMonth,
  day: number,
  code: string | null,
): ScheduleMonth {
  const dutyByDay = { ...schedule.dutyByDay }
  if (!code) {
    delete dutyByDay[day]
  } else {
    dutyByDay[day] = code
  }
  return { ...schedule, dutyByDay }
}

export function eventsToDayMap(events: MonthEvent[]): Record<number, string> {
  const map: Record<number, string> = {}
  for (const ev of events) {
    for (let d = ev.startDay; d <= ev.endDay; d++) map[d] = ev.label
  }
  return map
}

function dayMapToEvents(map: Record<number, string>): MonthEvent[] {
  const days = Object.keys(map)
    .map(Number)
    .sort((a, b) => a - b)
  const events: MonthEvent[] = []
  let i = 0
  while (i < days.length) {
    const start = days[i]
    const label = map[start]
    let end = start
    while (i + 1 < days.length && days[i + 1] === end + 1 && map[days[i + 1]] === label) {
      i += 1
      end = days[i]
    }
    events.push({ startDay: start, endDay: end, label })
    i += 1
  }
  return events
}

/** 設定活動：可單日或連續區間；label 空白則清除 */
export function setEventRange(
  schedule: ScheduleMonth,
  startDay: number,
  endDay: number,
  label: string,
): ScheduleMonth {
  const map = eventsToDayMap(schedule.events)
  const from = Math.min(startDay, endDay)
  const to = Math.max(startDay, endDay)
  const trimmed = label.trim()
  for (let d = from; d <= to; d++) {
    if (trimmed) map[d] = trimmed
    else delete map[d]
  }
  return { ...schedule, events: dayMapToEvents(map) }
}
