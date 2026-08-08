import { DEFAULT_ROW_STYLES } from '../lib/staffGroups'
import type { DayCell, ScheduleMonth } from '../lib/types'

/** 與使用者提供的 2026/8 班表截圖一致的人員名單（依列序） */
export const AUGUST_2026_NAMES = [
  '陳呈榜',
  '曾瓊櫻',
  '王耀賢',
  '陳韻如',
  '謝詠登',
  '陳宏洲',
  '陳冠涵',
  '李峻暐',
  '吳攸語',
  '李冠德',
  '劉立恩',
  '劉修宏',
  '陳柏維',
  '蕭渝護',
] as const

function row(map: Record<number, DayCell>): Record<number, DayCell> {
  return map
}

function offDays(...days: number[]): Record<number, DayCell> {
  const m: Record<number, DayCell> = {}
  for (const d of days) m[d] = { kind: 'OFF' }
  return m
}

function starDays(...days: number[]): Record<number, DayCell> {
  const m: Record<number, DayCell> = {}
  for (const d of days) m[d] = { kind: 'STAR' }
  return m
}

function mergeCells(...parts: Record<number, DayCell>[]): Record<number, DayCell> {
  return Object.assign({}, ...parts)
}

function custom(start: string, end: string): DayCell {
  return { kind: 'CUSTOM', segments: [{ start, end }] }
}

/** 值日生列：兩日一組，自 B 起循環 */
function buildDutyPairs(): Record<number, string> {
  const cycle = ['B', 'C', 'D', 'E', 'F', 'G', 'A']
  const out: Record<number, string> = {}
  for (let day = 1; day <= 31; day++) {
    const pairIndex = Math.floor((day - 1) / 2) % cycle.length
    out[day] = cycle[pairIndex]
  }
  return out
}

/**
 * 依截圖還原的 2026 年 8 月班表。
 * 圖檔 OCR 辨識到此班表特徵時直接套用，避免密表 OCR 錯字。
 */
export const august2026FromImage: ScheduleMonth = {
  year: 2026,
  month: 8,
  title: '2026 年 8 月 班表',
  staff: [
    { id: 's1', name: '陳呈榜', group: 'boss' },
    { id: 's2', name: '曾瓊櫻', group: 'bossWife' },
    { id: 's3', name: '王耀賢', group: 'manager' },
    { id: 's4', name: '陳韻如', group: 'manager' },
    { id: 's5', name: '謝詠登', group: 'manager' },
    { id: 's6', name: '陳宏洲', group: 'manager' },
    { id: 's7', name: '陳冠涵', group: 'intern' },
    { id: 's8', name: '李峻暐', group: 'fulltime' },
    { id: 's9', name: '吳攸語', group: 'fulltime' },
    { id: 's10', name: '李冠德', group: 'fulltime' },
    { id: 's11', name: '劉立恩', group: 'fulltime' },
    { id: 's12', name: '劉修宏', group: 'parttime' },
    { id: 's13', name: '陳柏維', group: 'parttime' },
    { id: 's14', name: '蕭渝護', group: 'parttime' },
  ],
  rowStyles: structuredClone(DEFAULT_ROW_STYLES),
  events: [
    { startDay: 1, endDay: 6, label: '出國考察' },
    { startDay: 7, endDay: 7, label: '演習' },
    { startDay: 11, endDay: 11, label: '務農' },
    { startDay: 19, endDay: 19, label: '務農' },
    { startDay: 25, endDay: 25, label: '務農' },
    { startDay: 31, endDay: 31, label: '職業工會' },
  ],
  dutyByDay: buildDutyPairs(),
  notes: {
    shiftA: 'A 班 10:30–18:30',
    shiftP: 'P 班 13:30–21:30',
    mealMinutes: 30,
    pNote: 'P 班上班前請先用餐完畢',
    holidayRule: '一季 2 人同時休「假日」最多 5 天',
  },
  cells: {
    s1: row(offDays(1, 2, 3, 4, 5, 6)),
    s2: row({}),
    s3: row(
      mergeCells(
        offDays(2, 7, 11, 12, 16, 19, 24, 25, 30, 31),
        starDays(4, 6, 10, 17, 20, 27, 29),
      ),
    ),
    s4: row(offDays(2, 7, 12, 17, 18, 23, 24, 30)),
    s5: row(
      mergeCells(
        offDays(1, 4, 6, 12, 14, 19, 26, 27, 29),
        starDays(3, 7, 11, 13, 17, 21, 28),
      ),
    ),
    s6: row(
      mergeCells(
        offDays(3, 8, 9, 10, 14, 17, 21, 28),
        starDays(5, 11, 13, 19, 24, 27, 31),
      ),
    ),
    s7: row(offDays(1, 2, 3, 4, 5, 6, 11, 19, 25)),
    s8: row({
      1: { kind: 'OFF' },
      2: { kind: 'OFF' },
      3: { kind: 'OFF' },
      4: { kind: 'P' },
      5: { kind: 'P' },
      6: { kind: 'P' },
      7: { kind: 'OFF' },
      8: { kind: 'A' },
      9: { kind: 'P' },
      10: { kind: 'OFF' },
      11: { kind: 'OFF' },
      12: { kind: 'P' },
      13: { kind: 'P' },
      14: { kind: 'P' },
      15: { kind: 'OFF' },
      16: { kind: 'P' },
      17: { kind: 'P' },
      18: { kind: 'P' },
      19: { kind: 'P' },
      20: { kind: 'P' },
      21: { kind: 'OFF' },
      22: { kind: 'P' },
      23: { kind: 'P' },
    }),
    s9: row({
      1: { kind: 'P' },
      2: { kind: 'P' },
      3: { kind: 'P' },
      4: { kind: 'P' },
      5: { kind: 'OFF' },
      6: { kind: 'OFF' },
      7: { kind: 'P' },
      8: { kind: 'P' },
      9: { kind: 'P' },
      10: { kind: 'P' },
      11: { kind: 'P' },
      12: { kind: 'OFF' },
      13: { kind: 'OFF' },
      14: { kind: 'P' },
      15: { kind: 'P' },
      16: { kind: 'P' },
      17: { kind: 'OFF' },
      18: { kind: 'OFF' },
      19: { kind: 'P' },
      20: { kind: 'P' },
      21: { kind: 'P' },
      22: { kind: 'P' },
    }),
    s10: row({
      1: { kind: 'OFF' },
      2: { kind: 'OFF' },
      3: { kind: 'A' },
      4: { kind: 'A' },
      5: { kind: 'A' },
      6: { kind: 'A' },
      7: { kind: 'A' },
      8: { kind: 'A' },
      9: { kind: 'OFF' },
      10: { kind: 'A' },
      11: { kind: 'A' },
      12: { kind: 'A' },
      13: { kind: 'A' },
      14: { kind: 'A' },
      15: { kind: 'A' },
      16: { kind: 'A' },
      17: { kind: 'A' },
      18: { kind: 'OFF' },
      19: { kind: 'OFF' },
      20: { kind: 'A' },
      21: { kind: 'A' },
      22: { kind: 'A' },
      23: { kind: 'OFF' },
    }),
    s11: row({
      1: { kind: 'A' },
      2: { kind: 'A' },
      3: { kind: 'OFF' },
      4: { kind: 'OFF' },
      5: { kind: 'A' },
      6: { kind: 'P' },
      7: { kind: 'A' },
      8: { kind: 'OFF' },
      9: { kind: 'A' },
      10: { kind: 'A' },
      11: { kind: 'A' },
      12: { kind: 'A' },
      13: { kind: 'A' },
      14: { kind: 'OFF' },
      15: { kind: 'OFF' },
      16: { kind: 'P' },
      17: { kind: 'A' },
      18: { kind: 'A' },
      19: { kind: 'A' },
      20: { kind: 'OFF' },
      21: { kind: 'P' },
      22: { kind: 'A' },
    }),
    s12: row({
      1: custom('10:30', '21:30'),
      2: custom('10:30', '13:30'),
      3: custom('17:30', '21:30'),
      4: { kind: 'OFF' },
      5: { kind: 'OFF' },
      6: { kind: 'OFF' },
      7: { kind: 'OFF' },
      8: custom('10:30', '21:30'),
      9: custom('10:30', '13:30'),
      10: custom('17:30', '21:30'),
      11: custom('11:30', '21:30'),
      12: custom('17:30', '21:30'),
      13: custom('13:30', '21:30'),
      14: custom('10:30', '21:30'),
      15: custom('10:30', '12:30'),
      16: custom('10:30', '12:30'),
      17: custom('10:30', '21:30'),
      18: custom('13:30', '21:30'),
      19: custom('10:30', '21:30'),
      20: custom('13:30', '21:30'),
      21: custom('10:30', '21:30'),
      22: custom('10:30', '21:30'),
      23: custom('10:30', '13:30'),
      24: custom('10:30', '21:30'),
      25: custom('13:30', '21:30'),
      26: custom('10:30', '21:30'),
      27: custom('13:30', '21:30'),
      28: custom('10:30', '21:30'),
      29: custom('10:30', '21:30'),
      30: custom('10:30', '13:30'),
      31: custom('10:30', '21:30'),
    }),
    s13: row({
      2: { kind: 'OFF' },
      8: { kind: 'OFF' },
      9: { kind: 'OFF' },
      10: custom('18:30', '21:30'),
      11: custom('16:30', '21:30'),
      12: custom('16:30', '21:30'),
      13: custom('10:30', '15:30'),
      14: custom('10:30', '15:30'),
      15: custom('10:30', '13:30'),
      16: custom('10:30', '14:30'),
      17: custom('10:30', '21:30'),
      18: custom('10:30', '21:30'),
      19: custom('10:30', '21:30'),
      20: custom('10:30', '15:30'),
      21: custom('10:30', '15:30'),
      22: custom('10:30', '15:30'),
      23: { kind: 'OFF' },
      24: custom('10:30', '21:30'),
      25: custom('10:30', '21:30'),
      26: custom('10:30', '21:30'),
      27: custom('10:30', '15:30'),
      28: custom('10:30', '15:30'),
      29: custom('10:30', '15:30'),
      30: custom('10:30', '15:30'),
      31: custom('10:30', '21:30'),
    }),
    s14: row({
      1: { kind: 'A' },
      2: { kind: 'OFF' },
      3: { kind: 'P' },
      4: { kind: 'P' },
      5: { kind: 'P' },
      6: { kind: 'OFF' },
      7: { kind: 'P' },
      8: { kind: 'A' },
      9: { kind: 'OFF' },
      10: { kind: 'P' },
      11: { kind: 'P' },
      12: { kind: 'P' },
      13: { kind: 'OFF' },
      16: { kind: 'OFF' },
      17: { kind: 'P' },
      22: { kind: 'OFF' },
      23: { kind: 'OFF' },
      28: { kind: 'OFF' },
      30: { kind: 'OFF' },
      31: { kind: 'OFF' },
    }),
  },
}
