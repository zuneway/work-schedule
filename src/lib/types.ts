export type ShiftKind = 'A' | 'P' | 'OFF' | 'STAR' | 'CUSTOM' | 'SPLIT' | 'EMPTY'

export interface TimeRange {
  start: string
  end: string
}

export interface DayCell {
  kind: ShiftKind
  /** CUSTOM：單段；SPLIT：兩段班 */
  segments?: TimeRange[]
  note?: string
}

/** 人員列樣式（名稱＋底色可自訂） */
export interface RowStyle {
  id: string
  label: string
  color: string
  /** 自動排班時略過此列 */
  skipAutoShift?: boolean
}

export interface StaffMember {
  id: string
  name: string
  /** 對應 RowStyle.id */
  group: string
}

export interface MonthEvent {
  startDay: number
  endDay: number
  label: string
}

export interface ScheduleColors {
  shifts: Record<Exclude<ShiftKind, 'EMPTY'>, string>
  /** @deprecated 改存 rowStyles；讀取時仍會遷移 */
  groups?: Record<string, string>
  duty: string
}

export interface ScheduleMonth {
  year: number
  month: number
  title: string
  staff: StaffMember[]
  /** staffId -> day(1-31) -> cell */
  cells: Record<string, Record<number, DayCell>>
  events: MonthEvent[]
  /** day -> dutyCode */
  dutyByDay: Record<number, string>
  colors?: ScheduleColors
  /** 列底色與名稱（可自訂增刪） */
  rowStyles?: RowStyle[]
  notes: {
    shiftA: string
    shiftP: string
    mealMinutes: number
    pNote: string
    holidayRule: string
  }
}

export type AppTab =
  | 'board'
  | 'plan'
  | 'import'
  | 'export'
  | 'hours'
  | 'install'
  | 'settings'

export type BoardMode = 'edit' | 'browse'
