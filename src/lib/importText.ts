import {
  detectYearMonth,
  emptyMonthShell,
  extractStaffFromRows,
  findDateHeader,
  isLikelyPersonName,
  parseCellText,
  guessGroup,
  splitDutyPrefix,
} from './importShared'
import type { DayCell, ScheduleMonth, StaffMember } from './types'

function splitRow(line: string): string[] {
  if (line.includes('\t')) return line.split('\t').map((c) => c.trim())
  return line.split(/[,，|｜]\s*|\t|\s{2,}/).map((c) => c.trim())
}

/**
 * 從 Excel 複製貼上的文字匯入（以 Tab 分隔最穩）。
 */
export function importScheduleFromText(text: string): ScheduleMonth {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0)

  if (lines.length < 1) {
    throw new Error('沒有可貼上的內容。請從 Excel 選取含姓名的範圍後複製。')
  }

  const rows = lines.map(splitRow)
  const header = findDateHeader(rows, 7)
  const ym = detectYearMonth(rows)

  if (header) {
    const { staff, cells, dutyByDay, events } = extractStaffFromRows(
      rows,
      header.dateRow,
      header.dateStartCol,
      header.dates,
      'txt',
    )
    if (staff.length === 0) {
      throw new Error('沒有辨識到姓名列。請複製「姓名 + 各日班別」的範圍再貼上。')
    }
    return emptyMonthShell(staff, cells, {
      events,
      dutyByDay,
      year: ym.year,
      month: ym.month,
    })
  }

  let dataStart = 0
  if (/姓名|人員|名稱/.test(rows[0][0] ?? '')) dataStart = 1

  const staff: StaffMember[] = []
  const cells: ScheduleMonth['cells'] = {}

  for (let r = dataStart; r < rows.length; r++) {
    const row = rows[r]
    const rawName = String(row[0] ?? '').trim()
    if (!isLikelyPersonName(rawName)) continue
    if (/值日/.test(rawName)) continue

    const { name } = splitDutyPrefix(rawName)
    const id = `txt-${staff.length + 1}`
    const rowCells: Record<number, DayCell> = {}
    for (let i = 1; i < row.length && i <= 31; i++) {
      const parsed = parseCellText(row[i])
      if (parsed) rowCells[i] = parsed
    }
    staff.push({ id, name: name.slice(0, 20), group: guessGroup(staff.length, 20) })
    cells[id] = rowCells
  }

  if (staff.length === 0) {
    throw new Error('沒有辨識到姓名列。請複製「姓名 + 各日班別」的範圍再貼上。')
  }

  staff.forEach((s, i) => {
    s.group = guessGroup(i, staff.length)
  })

  return emptyMonthShell(staff, cells, { year: ym.year, month: ym.month })
}
