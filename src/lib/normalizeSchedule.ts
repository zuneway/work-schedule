import { mergeColors } from './colors'
import { DEFAULT_ROW_STYLES, normalizeStaffGroup, resolveRowStyles } from './staffGroups'
import { resolveShiftRules } from './shiftRules'
import { splitDutyPrefix } from './importShared'
import type { ScheduleMonth } from './types'

/** 確保班表結構完整，可安全套用到畫面與 localStorage */
export function normalizeSchedule(input: ScheduleMonth): ScheduleMonth {
  const rowStyles = resolveRowStyles(input)
  const colors = mergeColors(input.colors)
  const staff = (input.staff ?? []).map((s, i) => ({
    id: String(s.id || `staff-${i + 1}`),
    name: splitDutyPrefix((s.name || '未命名').trim() || '未命名').name || '未命名',
    group: normalizeStaffGroup(s.group as string, rowStyles),
  }))

  const cells: ScheduleMonth['cells'] = {}
  for (const s of staff) {
    const src = input.cells?.[s.id] ?? {}
    cells[s.id] = { ...src }
  }

  const year = Number(input.year) || new Date().getFullYear()
  const month = Number(input.month) || new Date().getMonth() + 1

  return {
    year,
    month,
    title: `${year} 年 ${month} 月 班表`,
    staff,
    cells,
    events: Array.isArray(input.events) ? input.events : [],
    dutyByDay: { ...(input.dutyByDay ?? {}) },
    rowStyles: rowStyles.length ? rowStyles : structuredClone(DEFAULT_ROW_STYLES),
    shiftRules: resolveShiftRules(input),
    colors,
    notes: {
      shiftA: input.notes?.shiftA || 'A 班 10:30–18:30',
      shiftP: input.notes?.shiftP || 'P 班 13:30–21:30',
      mealMinutes: input.notes?.mealMinutes ?? 30,
      pNote: input.notes?.pNote || '',
      holidayRule: input.notes?.holidayRule || '一季 2 人同時休「假日」最多 5 天',
    },
  }
}

function staffNameKey(name: string): string {
  return splitDutyPrefix(name).name.trim().replace(/\s+/g, '')
}

/**
 * 匯入以檔案內容為準（人員、班別、活動、值日）。
 * 只保留目前的列別樣式／顏色；同名者沿用原本 group。
 * 年月：匯入有辨識到則用匯入，否則保留目前。
 */
export function applyImport(
  current: ScheduleMonth,
  imported: ScheduleMonth,
): ScheduleMonth {
  const base = normalizeSchedule(current)
  const incoming = normalizeSchedule(imported)

  if (!incoming.staff.length) {
    throw new Error('匯入內容沒有辨識到人員')
  }

  const groupByName = new Map(base.staff.map((s) => [staffNameKey(s.name), s.group]))

  const staff = incoming.staff.map((s, i) => {
    const key = staffNameKey(s.name)
    const prevGroup = groupByName.get(key)
    return {
      ...s,
      id: `imp-${i + 1}`,
      name: key || s.name,
      group: prevGroup && base.rowStyles?.some((r) => r.id === prevGroup) ? prevGroup : s.group,
    }
  })

  const cells: ScheduleMonth['cells'] = {}
  incoming.staff.forEach((old, i) => {
    cells[staff[i].id] = { ...(incoming.cells[old.id] ?? {}) }
  })

  return normalizeSchedule({
    ...base,
    year: incoming.year || base.year,
    month: incoming.month || base.month,
    staff,
    cells,
    events: incoming.events,
    dutyByDay: incoming.dutyByDay,
    // 規則沿用目前班表（不因匯入覆寫）
    shiftRules: base.shiftRules,
    notes: {
      ...base.notes,
      pNote: incoming.notes.pNote || base.notes.pNote,
      shiftA: incoming.notes.shiftA || base.notes.shiftA,
      shiftP: incoming.notes.shiftP || base.notes.shiftP,
    },
  })
}

/**
 * 清空班表內容，但保留人員管理名單（與列別／顏色）。
 */
export function clearScheduleKeepStaff(current: ScheduleMonth, now = new Date()): ScheduleMonth {
  const base = normalizeSchedule(current)
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  const cells: ScheduleMonth['cells'] = {}
  for (const s of base.staff) cells[s.id] = {}

  return normalizeSchedule({
    ...base,
    year,
    month,
    title: `${year} 年 ${month} 月 班表`,
    staff: base.staff,
    cells,
    events: [],
    dutyByDay: {},
  })
}
