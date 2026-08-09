import { daysInMonth, isWeekend } from './hours'
import { getRowStyle, newRowStyleId, resolveRowStyles, skipsAutoShift } from './staffGroups'
import {
  DEFAULT_SHIFT_RULES,
  internOffMin,
  maxOffSameDay,
  resolveShiftRules,
  summarizeAPBounds,
} from './shiftRules'
import type {
  DayCell,
  MonthEvent,
  RowStyle,
  ScheduleMonth,
  ShiftRule,
  StaffMember,
} from './types'

/** @deprecated 請用 resolveShiftRules；保留給舊 UI 相容 */
export const SHIFT_RULES = DEFAULT_SHIFT_RULES

export type ShiftRuleIssue = {
  day: number
  ruleId: string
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

function staffInScope(
  schedule: Pick<ScheduleMonth, 'rowStyles' | 'colors'>,
  staff: StaffMember,
  scope: ShiftRule['scope'],
): boolean {
  if (scope === 'all') return true
  if (scope === 'intern') return isInternStaff(schedule, staff)
  return staff.group === scope
}

function countMatching(
  schedule: ScheduleMonth,
  day: number,
  rule: ShiftRule,
): { count: number; names: string[] } {
  const names: string[] = []
  for (const s of schedule.staff) {
    if (!staffInScope(schedule, s, rule.scope)) continue
    if (schedule.cells[s.id]?.[day]?.kind === rule.shift) names.push(s.name)
  }
  return { count: names.length, names }
}

function isEmptyCell(cell: DayCell | undefined): boolean {
  return !cell || cell.kind === 'EMPTY'
}

/** Fisher–Yates 洗牌（就地），讓自動排班每人結果不同 */
function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function pickRandom<T>(arr: T[]): T | undefined {
  if (arr.length === 0) return undefined
  return arr[Math.floor(Math.random() * arr.length)]
}

/** 依班表自訂規則偵測問題排班（只檢查 enabled） */
export function checkShiftRules(schedule: ScheduleMonth): ShiftRuleIssue[] {
  const dim = daysInMonth(schedule.year, schedule.month)
  const rules = resolveShiftRules(schedule).filter((r) => r.enabled)
  const issues: ShiftRuleIssue[] = []

  for (let d = 1; d <= dim; d++) {
    for (const rule of rules) {
      const scoped = schedule.staff.filter((s) => staffInScope(schedule, s, rule.scope))
      // 範圍內沒有人時略過（例如沒有實習生）
      if (scoped.length === 0) continue

      const { count, names } = countMatching(schedule, d, rule)
      const shiftName = rule.shift === 'OFF' ? '休假' : `${rule.shift} 班`

      if (rule.op === 'min' && count < rule.count) {
        const who =
          rule.scope === 'all'
            ? ''
            : `（範圍：${scoped.map((s) => s.name).join('、')}）`
        issues.push({
          day: d,
          ruleId: rule.id,
          ruleLabel: rule.label,
          message:
            count === 0
              ? `${d} 日：缺少${shiftName}${who}`
              : `${d} 日：${shiftName}僅 ${count} 人，少於 ${rule.count}${who}`,
        })
      }

      if (rule.op === 'max' && count > rule.count) {
        issues.push({
          day: d,
          ruleId: rule.id,
          ruleLabel: rule.label,
          message: `${d} 日：${shiftName} ${count} 人（${names.join('、')}），超過 ${rule.count} 人`,
        })
      }
    }
  }

  return issues
}

/**
 * 休假先排完後，對空格自動排 A/P，並盡量符合目前啟用的自訂規則。
 * 每日人員順序與 A/P 選擇皆隨機，避免每人排成相同樣式。
 */
export function autoFillShifts(
  schedule: ScheduleMonth,
  opts?: { onlyStaffIds?: string[]; preferStart?: 'A' | 'P' },
): ScheduleMonth {
  const only = opts?.onlyStaffIds ? new Set(opts.onlyStaffIds) : null
  const rules = resolveShiftRules(schedule)
  const { minA, minP, maxA, maxP } = summarizeAPBounds(rules)
  const needInternOff = internOffMin(rules)

  const next: ScheduleMonth = {
    ...schedule,
    cells: structuredClone(schedule.cells),
    shiftRules: rules,
  }
  const dim = daysInMonth(schedule.year, schedule.month)

  const fillable = schedule.staff.filter((staff) => {
    if (only) return only.has(staff.id)
    return !skipsAutoShift(schedule, staff.group)
  })
  const interns = schedule.staff.filter((s) => isInternStaff(schedule, s))

  for (const staff of schedule.staff) {
    if (!next.cells[staff.id]) next.cells[staff.id] = {}
  }

  for (let d = 1; d <= dim; d++) {
    // 1) 實習生休假下限（隨機挑人）
    if (needInternOff > 0 && interns.length > 0) {
      let offCount = interns.filter((s) => next.cells[s.id]?.[d]?.kind === 'OFF').length
      while (offCount < needInternOff) {
        const emptyInterns = shuffleInPlace(
          interns.filter((s) => isEmptyCell(next.cells[s.id]?.[d])),
        )
        const preferred = only
          ? emptyInterns.filter((s) => only.has(s.id))
          : emptyInterns
        const emptyIntern = pickRandom(preferred.length ? preferred : emptyInterns)
        if (!emptyIntern) break
        next.cells[emptyIntern.id][d] = { kind: 'OFF' }
        offCount++
      }
    }

    // 2) 對可排人員的空格填 A/P（每日打亂順序；可選時隨機 A/P）
    let countA = 0
    let countP = 0
    for (const s of schedule.staff) {
      const kind = next.cells[s.id]?.[d]?.kind
      if (kind === 'A') countA++
      if (kind === 'P') countP++
    }

    const empties = shuffleInPlace(
      fillable.filter((s) => isEmptyCell(next.cells[s.id]?.[d])),
    )
    // 明確選取的「略過自動排班」列（老闆／老闆娘等）優先填，避免被 A/P 上限擠掉
    empties.sort((a, b) => {
      const sa = skipsAutoShift(schedule, a.group) ? 0 : 1
      const sb = skipsAutoShift(schedule, b.group) ? 0 : 1
      return sa - sb
    })

    for (const staff of empties) {
      const forceFill = Boolean(only?.has(staff.id) && skipsAutoShift(schedule, staff.group))
      const needA = countA < minA
      const needP = countP < minP
      const canA = countA < maxA
      const canP = countP < maxP
      let kind: 'A' | 'P' | null = null

      if (needA && canA && needP && canP) {
        kind = Math.random() < 0.5 ? 'A' : 'P'
      } else if (needA && canA) {
        kind = 'A'
      } else if (needP && canP) {
        kind = 'P'
      } else if (canA && canP) {
        kind = Math.random() < 0.5 ? 'A' : 'P'
      } else if (canA) {
        kind = 'A'
      } else if (canP) {
        kind = 'P'
      } else if (forceFill) {
        // 老闆等列被明確選取時，即使已達每日 A/P 上限仍要排上
        kind = Math.random() < 0.5 ? 'A' : 'P'
      }

      if (!kind) continue
      next.cells[staff.id][d] = { kind }
      if (kind === 'A') countA++
      else countP++
    }
  }

  return next
}

export type AutoLeaveOptions = {
  onlyStaffIds: string[]
  /** 每人目標休假天數（含已有休假）；預設 8；仍會先確保每週至少一天 */
  daysPerPerson?: number
  /** 優先排週末；預設 true */
  preferWeekend?: boolean
  /** 同一天最多幾人休假；未傳則依「全員休假最多」規則，無規則則不限制 */
  maxSameDay?: number
}

export type AutoLeaveResult = {
  schedule: ScheduleMonth
  /** 本次新增的休假格數 */
  added: number
  /** 無法排滿時的原因說明 */
  issues: string[]
}

/** 以週一為一週開始，把月份切成若干週（日清單） */
function weeksInMonth(year: number, month: number): number[][] {
  const dim = daysInMonth(year, month)
  const weeks: number[][] = []
  let current: number[] = []
  for (let d = 1; d <= dim; d++) {
    const wd = new Date(year, month - 1, d).getDay() // 0=日 … 1=一
    if (wd === 1 && current.length > 0) {
      weeks.push(current)
      current = []
    }
    current.push(d)
  }
  if (current.length) weeks.push(current)
  return weeks
}

/**
 * 自動排休假：只填空格為 OFF，不改寫 A／P／★／已有休假。
 * 優先確保每人每個禮拜至少一天假，再補足目標天數；同日上限不放寬。
 */
export function autoFillLeave(
  schedule: ScheduleMonth,
  opts: AutoLeaveOptions,
): AutoLeaveResult {
  const targets = opts.onlyStaffIds.filter((id) => schedule.staff.some((s) => s.id === id))
  if (targets.length === 0) {
    return { schedule, added: 0, issues: ['請先選擇要排休假的人員'] }
  }

  const daysPerPerson = Math.max(0, Math.min(31, Math.round(opts.daysPerPerson ?? 8)))
  if (daysPerPerson <= 0) {
    return { schedule, added: 0, issues: ['每人休假天數需大於 0'] }
  }

  const preferWeekend = opts.preferWeekend !== false
  const rules = resolveShiftRules(schedule)
  const fromRules = maxOffSameDay(rules)
  // 僅在規則（或明確傳入）有設定時才限制；規則已刪除則不限制同日人數
  const maxSameDay =
    opts.maxSameDay != null
      ? Math.max(1, Math.min(99, Math.round(opts.maxSameDay)))
      : fromRules != null
        ? Math.max(1, Math.min(99, Math.round(fromRules)))
        : Number.POSITIVE_INFINITY
  const dim = daysInMonth(schedule.year, schedule.month)
  const weeks = weeksInMonth(schedule.year, schedule.month)
  const nameOf = (id: string) => schedule.staff.find((s) => s.id === id)?.name ?? id

  const next: ScheduleMonth = {
    ...schedule,
    cells: structuredClone(schedule.cells),
  }
  for (const id of targets) {
    if (!next.cells[id]) next.cells[id] = {}
  }

  const offCountOnDay = (day: number) =>
    schedule.staff.filter((s) => next.cells[s.id]?.[day]?.kind === 'OFF').length

  const offNamesOnDay = (day: number) =>
    schedule.staff
      .filter((s) => next.cells[s.id]?.[day]?.kind === 'OFF')
      .map((s) => s.name)

  const offDaysOf = (staffId: string) => {
    let n = 0
    for (let d = 1; d <= dim; d++) {
      if (next.cells[staffId]?.[d]?.kind === 'OFF') n++
    }
    return n
  }

  const hasOffInWeek = (staffId: string, week: number[]) =>
    week.some((d) => next.cells[staffId]?.[d]?.kind === 'OFF')

  const countOffTotal = () => targets.reduce((sum, id) => sum + offDaysOf(id), 0)
  const beforeTotal = countOffTotal()

  const rankCandidates = (candidates: number[]) => {
    shuffleInPlace(candidates)
    candidates.sort((a, b) => {
      const wa = isWeekend(schedule.year, schedule.month, a) ? 0 : 1
      const wb = isWeekend(schedule.year, schedule.month, b) ? 0 : 1
      if (preferWeekend && wa !== wb) return wa - wb
      const ca = offCountOnDay(a)
      const cb = offCountOnDay(b)
      if (ca !== cb) return ca - cb
      return a - b
    })
    return candidates
  }

  const pickDayFrom = (staffId: string, days: number[]): number | null => {
    const candidates: number[] = []
    for (const d of days) {
      if (!isEmptyCell(next.cells[staffId]?.[d])) continue
      if (offCountOnDay(d) >= maxSameDay) continue
      candidates.push(d)
    }
    if (candidates.length === 0) return null
    return rankCandidates(candidates)[0] ?? null
  }

  // 1) 每人每個禮拜至少一天假（優先）
  const weekOrder = shuffleInPlace([...weeks.keys()])
  for (const wi of weekOrder) {
    const week = weeks[wi]
    const people = shuffleInPlace([...targets])
    for (const id of people) {
      if (hasOffInWeek(id, week)) continue
      const day = pickDayFrom(id, week)
      if (day != null) next.cells[id][day] = { kind: 'OFF' }
    }
  }

  // 2) 再補足每人目標天數
  const allDays = Array.from({ length: dim }, (_, i) => i + 1)
  let guard = targets.length * Math.max(daysPerPerson, 1) + dim + 2
  while (guard-- > 0) {
    const needy = shuffleInPlace(
      targets
        .map((id) => ({ id, have: offDaysOf(id) }))
        .filter((x) => x.have < daysPerPerson),
    ).sort((a, b) => a.have - b.have)
    if (needy.length === 0) break

    let placed = false
    for (const person of needy) {
      const day = pickDayFrom(person.id, allDays)
      if (day == null) continue
      next.cells[person.id][day] = { kind: 'OFF' }
      placed = true
      break
    }
    if (!placed) break
  }

  const added = countOffTotal() - beforeTotal
  const issues: string[] = []

  for (const id of targets) {
    const missingWeeks: string[] = []
    weeks.forEach((week, wi) => {
      if (hasOffInWeek(id, week)) return
      const label = `${week[0]}–${week[week.length - 1]}日`
      // 診斷該週為何排不上
      let emptyBlocked = 0
      let filled = 0
      const hints: string[] = []
      for (const d of week) {
        const kind = next.cells[id]?.[d]?.kind
        if (kind === 'OFF') continue
        if (kind && kind !== 'EMPTY') {
          filled++
          continue
        }
        if (offCountOnDay(d) >= maxSameDay) {
          emptyBlocked++
          if (hints.length < 3) {
            hints.push(`${d}日（${offNamesOnDay(d).join('、') || '已滿'}）`)
          }
        }
      }
      let why = ''
      if (filled > 0) why += `；${filled} 天已是 A／P／★`
      if (emptyBlocked > 0 && Number.isFinite(maxSameDay)) {
        why += `；${emptyBlocked} 天空格同日已滿${maxSameDay}人`
        if (hints.length) why += `（${hints.join('、')}）`
      }
      if (!why) why = '；沒有可排空格'
      missingWeeks.push(`第 ${wi + 1} 週（${label}）${why}`)
    })

    const have = offDaysOf(id)
    const short = daysPerPerson - have
    const parts: string[] = []
    if (missingWeeks.length) {
      parts.push(`${nameOf(id)}：以下禮拜沒有假 → ${missingWeeks.join(' ／ ')}`)
    } else if (short > 0) {
      parts.push(`${nameOf(id)}：每週已有假，但總天數還差 ${short} 天（目標 ${daysPerPerson}）`)
      let emptyBlockedByMax = 0
      let filledByShift = 0
      for (let d = 1; d <= dim; d++) {
        const kind = next.cells[id]?.[d]?.kind
        if (kind === 'OFF') continue
        if (kind && kind !== 'EMPTY') filledByShift++
        else if (offCountOnDay(d) >= maxSameDay) emptyBlockedByMax++
      }
      if (filledByShift > 0) parts.push(`有 ${filledByShift} 天已是 A／P／★（不可改成休假）`)
      if (emptyBlockedByMax > 0 && Number.isFinite(maxSameDay)) {
        parts.push(`有 ${emptyBlockedByMax} 天空格因同日最多 ${maxSameDay} 人休而卡住`)
      }
    }
    if (parts.length) issues.push(parts.join('；'))
  }

  return { schedule: next, added, issues }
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

/** 清空指定人員的休假（只移除 OFF，保留 A／P／★ 等） */
export function clearStaffLeave(
  schedule: ScheduleMonth,
  staffIds: string[],
): ScheduleMonth {
  const targets = new Set(staffIds)
  if (targets.size === 0) return schedule
  const cells = structuredClone(schedule.cells)
  for (const id of targets) {
    const row = cells[id]
    if (!row) continue
    for (const day of Object.keys(row)) {
      const d = Number(day)
      if (row[d]?.kind === 'OFF') delete row[d]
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
