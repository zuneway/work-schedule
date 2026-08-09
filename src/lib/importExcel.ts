import * as XLSX from 'xlsx'
import { nextDownloadFilename, scheduleExportBaseName } from './downloadName'
import { daysInMonth } from './hours'
import {
  detectYearMonth,
  emptyMonthShell,
  expandMergedCells,
  extractStaffFromRows,
  findDateHeader,
} from './importShared'
import type { DayCell, ScheduleMonth, ShiftKind } from './types'

/**
 * 嘗試解析類似「人名在左、日期在上」的班表 Excel。
 */
export async function importScheduleFromExcel(file: File): Promise<ScheduleMonth> {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array', cellDates: true })

  let lastError = '找不到可用工作表'
  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName]
    const rows = XLSX.utils.sheet_to_json<(string | number | Date | null)[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
      dateNF: 'yyyy/m/d',
    })

    // 把 Date 物件轉成日字串，方便日期列辨識
    const normalized = rows.map((row) =>
      (row ?? []).map((cell) => {
        if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
          return String(cell.getDate())
        }
        return cell as string | number | null
      }),
    )
    const expanded = expandMergedCells(normalized, sheet['!merges'])

    try {
      return parseGrid(expanded)
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e)
    }
  }

  throw new Error(lastError)
}

function parseGrid(rows: (string | number | null)[][]): ScheduleMonth {
  const header = findDateHeader(rows, 7)
  if (!header) {
    throw new Error('找不到日期列（需要 1、2、3… 連續日期）。請確認 Excel 上方有日期。')
  }

  const { staff, cells, dutyByDay, events } = extractStaffFromRows(
    rows,
    header.dateRow,
    header.dateStartCol,
    header.dates,
    'imp',
  )

  if (staff.length === 0) {
    throw new Error('沒有辨識到人員列。請確認姓名在日期左側、上方是日期。')
  }

  const ym = detectYearMonth(rows)
  return emptyMonthShell(staff, cells, {
    events,
    dutyByDay,
    year: ym.year,
    month: ym.month,
    pNote: 'P 班上班前請先用餐完畢',
  })
}

export function exportScheduleToExcel(schedule: ScheduleMonth): void {
  const dim = daysInMonth(schedule.year, schedule.month)
  const header = ['姓名', ...Array.from({ length: dim }, (_, i) => String(i + 1))]
  const body = schedule.staff.map((s) => {
    const row: string[] = [s.name]
    for (let d = 1; d <= dim; d++) {
      row.push(cellToExcel(schedule.cells[s.id]?.[d]))
    }
    return row
  })
  const ws = XLSX.utils.aoa_to_sheet([header, ...body])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '班表')
  XLSX.writeFile(
    wb,
    nextDownloadFilename(scheduleExportBaseName(schedule.year, schedule.month), 'xlsx'),
  )
}

function cellToExcel(cell: DayCell | undefined): string {
  if (!cell) return ''
  const kind = cell.kind as ShiftKind
  if (kind === 'OFF') return '休'
  if (kind === 'STAR') return '★'
  if (kind === 'A' || kind === 'P') return kind
  if ((kind === 'CUSTOM' || kind === 'SPLIT') && cell.segments?.length) {
    return cell.segments.map((seg) => `${seg.start}-${seg.end}`).join('/')
  }
  return cell.note ?? ''
}
