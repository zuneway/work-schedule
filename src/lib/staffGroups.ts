import type { RowStyle, ScheduleMonth } from './types'

export const DEFAULT_ROW_STYLES: RowStyle[] = [
  { id: 'boss', label: '老闆', color: '#e8eef5', skipAutoShift: true },
  { id: 'bossWife', label: '老闆娘', color: '#fce8f0', skipAutoShift: true },
  { id: 'manager', label: '主管', color: '#eef3f6', skipAutoShift: true },
  { id: 'fulltime', label: '正職', color: '#e8f8ef' },
  { id: 'parttime', label: '兼職(工讀生)', color: '#f1ecff' },
  { id: 'intern', label: '實習生', color: '#fff1e4' },
]

/** 舊版身分 → 新版 id */
const LEGACY: Record<string, string> = {
  lead: 'manager',
  extra: 'intern',
  core: 'fulltime',
  flex: 'parttime',
}

export function normalizeStaffGroup(group: string | undefined, styles?: RowStyle[]): string {
  const list = styles?.length ? styles : DEFAULT_ROW_STYLES
  if (!group) return list.find((s) => s.id === 'fulltime')?.id ?? list[0]?.id ?? 'fulltime'
  if (list.some((s) => s.id === group)) return group
  const mapped = LEGACY[group]
  if (mapped && list.some((s) => s.id === mapped)) return mapped
  return list[0]?.id ?? 'fulltime'
}

export function resolveRowStyles(schedule: Pick<ScheduleMonth, 'rowStyles' | 'colors'>): RowStyle[] {
  if (schedule.rowStyles?.length) {
    return schedule.rowStyles.map((s) => ({
      ...s,
      label: s.label?.trim() || '未命名',
      color: s.color || '#e8f8ef',
    }))
  }

  // 從舊 colors.groups 還原
  const legacyColors = schedule.colors?.groups ?? {}
  return DEFAULT_ROW_STYLES.map((s) => ({
    ...s,
    color: legacyColors[s.id] || s.color,
  }))
}

export function getRowStyle(schedule: Pick<ScheduleMonth, 'rowStyles' | 'colors'>, groupId: string): RowStyle {
  const styles = resolveRowStyles(schedule)
  return (
    styles.find((s) => s.id === groupId) ??
    styles[0] ?? {
      id: 'fulltime',
      label: '正職',
      color: '#e8f8ef',
    }
  )
}

export function skipsAutoShift(schedule: Pick<ScheduleMonth, 'rowStyles' | 'colors'>, groupId: string): boolean {
  return Boolean(getRowStyle(schedule, groupId).skipAutoShift)
}

export function newRowStyleId(): string {
  return `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`
}
