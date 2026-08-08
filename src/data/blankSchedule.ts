import { DEFAULT_COLORS } from '../lib/colors'
import { DEFAULT_ROW_STYLES } from '../lib/staffGroups'
import type { ScheduleMonth } from '../lib/types'

export function createBlankSchedule(now = new Date()): ScheduleMonth {
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  return {
    year,
    month,
    title: `${year} 年 ${month} 月 班表`,
    staff: [],
    cells: {},
    events: [],
    dutyByDay: {},
    rowStyles: structuredClone(DEFAULT_ROW_STYLES),
    colors: structuredClone(DEFAULT_COLORS),
    notes: {
      shiftA: 'A 班 10:30–18:30',
      shiftP: 'P 班 13:30–21:30',
      mealMinutes: 30,
      pNote: 'P 班上班前請先用餐完畢',
      holidayRule: '一季 2 人同時休「假日」最多 5 天',
    },
  }
}
