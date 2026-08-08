import type { DayCell, MonthEvent, ScheduleMonth, StaffMember } from './types'

export function parseCellText(raw: unknown): DayCell | null {
  if (raw == null || raw === '') return null
  const text = String(raw).trim().replace(/\s+/g, '')
  if (!text) return null

  if (text === '休' || text === '—' || text === '-' || text === '–' || text.toUpperCase() === 'OFF') {
    return { kind: 'OFF' }
  }
  if (text === '★' || text === '*' || text === '星') return { kind: 'STAR' }
  if (text === 'A' || text === 'ａ' || text === 'Ａ') return { kind: 'A' }
  if (text === 'P' || text === 'ｐ' || text === 'Ｐ') return { kind: 'P' }

  const splitParts = text.split(/[/／、,+＋]/).map((p) => p.trim()).filter(Boolean)
  const ranges = splitParts
    .map((p) => {
      const m = p.match(/(\d{1,2}:\d{2})\s*[-~～—–]\s*(\d{1,2}:\d{2})/)
      return m ? { start: m[1], end: m[2] } : null
    })
    .filter(Boolean) as { start: string; end: string }[]

  if (ranges.length >= 2) return { kind: 'SPLIT', segments: ranges }
  if (ranges.length === 1) return { kind: 'CUSTOM', segments: ranges }

  if (/^\d{1,2}$/.test(text)) return null
  if (/^[A-Ga-g]$/.test(text)) return null
  if (text.length > 24) return null

  return { kind: 'CUSTOM', note: text, segments: [] }
}

export function guessGroup(index: number, total: number): string {
  if (index === 0) return 'boss'
  if (index === 1) return 'bossWife'
  if (index < 6) return 'manager'
  if (index < total - 3) return 'fulltime'
  if (index === total - 1) return 'intern'
  return 'parttime'
}

const SKIP_NAME =
  /值日|活動|姓名|人員|名稱|日期|星期|備註|合計|小計|職稱|班別|出國|演習|務農|職業|公會|考察/

/** 去掉班表常見的值日代號前綴：A李峻暐 / A 李峻暐 */
export function splitDutyPrefix(raw: string): { duty?: string; name: string } {
  const text = raw.trim()
  const m = text.match(/^([A-Ga-g])[\s．.、:：\-]*([\u4e00-\u9fffA-Za-z].*)$/)
  if (m) return { duty: m[1].toUpperCase(), name: m[2].trim() }
  return { name: text }
}

export function isLikelyPersonName(raw: string): boolean {
  const { name } = splitDutyPrefix(raw)
  if (!name || name.length > 20) return false
  if (SKIP_NAME.test(name)) return false
  if (/^\d+$/.test(name)) return false
  if (/^[A-Za-z]$/.test(name)) return false
  const hasChinese = /[\u4e00-\u9fff]{2,}/.test(name)
  const hasEnglish = /^[A-Za-z][A-Za-z\s.\-]{1,}$/.test(name)
  if (!hasChinese && !hasEnglish) return false
  if (/^週[一二三四五六日天]$/.test(name)) return false
  if (/^星期[一二三四五六日天]$/.test(name)) return false
  if (/^[一二三四五六日天]$/.test(name)) return false
  return true
}

function cellDayNumber(raw: unknown): number | null {
  if (raw == null || raw === '') return null
  const text = String(raw).trim()
  if (/^\d{1,2}$/.test(text)) {
    const n = Number(text)
    return n >= 1 && n <= 31 ? n : null
  }
  // Excel 日期字串：2026/8/1、8/1、2026-08-01
  const m = text.match(/(?:^|[^\d])(?:\d{4}[-\/])?(\d{1,2})[-\/](\d{1,2})(?:$|[^\d])/)
  if (m) {
    const day = Number(m[2])
    return day >= 1 && day <= 31 ? day : null
  }
  // Excel serial（raw 模式）約在 40000+；這裡只接受已格式化字串
  return null
}

function shiftHitScore(raw: unknown): number {
  const cell = parseCellText(raw)
  if (!cell) return 0
  if (cell.kind === 'A' || cell.kind === 'P' || cell.kind === 'OFF' || cell.kind === 'STAR') return 3
  if (cell.kind === 'CUSTOM' || cell.kind === 'SPLIT') return 2
  return 0
}

export type DateHeader = {
  dateRow: number
  dateStartCol: number
  dates: number[]
}

/**
 * 找日期列：優先「下方班別最密」的 1…N 連續日期。
 */
export function findDateHeader(
  rows: (string | number | null | undefined)[][],
  minLen = 7,
): DateHeader | null {
  let best: (DateHeader & { score: number }) | null = null

  for (let r = 0; r < Math.min(rows.length, 60); r++) {
    const row = rows[r] ?? []
    for (let c = 0; c < row.length; c++) {
      const dates: number[] = []
      let cc = c
      while (cc < row.length && dates.length < 31) {
        const expect = dates.length + 1
        const n = cellDayNumber(row[cc])
        if (n !== expect) break
        dates.push(n)
        cc++
      }
      if (dates.length < minLen) continue

      // 下方 20 列內班別密度
      let density = 0
      for (let rr = r + 1; rr < Math.min(rows.length, r + 24); rr++) {
        for (let i = 0; i < dates.length; i++) {
          density += shiftHitScore(rows[rr]?.[c + i])
        }
      }
      const score = dates.length * 10 + density
      if (!best || score > best.score) {
        best = { dateRow: r, dateStartCol: c, dates, score }
      }
    }
  }

  if (!best) return null
  return { dateRow: best.dateRow, dateStartCol: best.dateStartCol, dates: best.dates }
}

function isDutyRowLabel(name: string): boolean {
  return /值日/.test(name)
}

function isWeekdayRow(row: (string | number | null | undefined)[], dateStartCol: number, len: number): boolean {
  let hits = 0
  for (let i = 0; i < len; i++) {
    const t = String(row[dateStartCol + i] ?? '').trim()
    if (/^(週|星期)?[一二三四五六日天]$/.test(t)) hits++
  }
  return hits >= Math.min(5, len)
}

/** 從日期列上方解析活動列（相同非空白標籤才合併；空白不延伸） */
export function extractEventsFromRows(
  rows: (string | number | null | undefined)[][],
  dateRow: number,
  dateStartCol: number,
  dates: number[],
): MonthEvent[] {
  if (dateRow <= 0) return []
  const row = rows[dateRow - 1] ?? []
  const events: MonthEvent[] = []
  let i = 0
  while (i < dates.length) {
    const label = String(row[dateStartCol + i] ?? '').trim()
    if (!label || /^\d+$/.test(label) || /^(週|星期)?[一二三四五六日天]$/.test(label)) {
      i++
      continue
    }
    let j = i + 1
    while (j < dates.length) {
      const next = String(row[dateStartCol + j] ?? '').trim()
      if (next !== label) break
      j++
    }
    events.push({ startDay: dates[i], endDay: dates[j - 1], label: label.slice(0, 20) })
    i = j
  }
  return events
}

export type MergeRange = { s: { r: number; c: number }; e: { r: number; c: number } }

/** 把 Excel 合併儲存格的值填進矩陣，讓活動列／跨欄標題可正確還原 */
export function expandMergedCells(
  rows: (string | number | null | undefined)[][],
  merges: MergeRange[] | undefined,
): (string | number | null)[][] {
  if (!merges?.length) return rows as (string | number | null)[][]
  const grid = rows.map((row) => [...(row ?? [])]) as (string | number | null)[][]
  for (const range of merges) {
    const r0 = range.s.r
    const c0 = range.s.c
    const value = grid[r0]?.[c0]
    if (value == null || value === '') continue
    for (let r = range.s.r; r <= range.e.r; r++) {
      if (!grid[r]) grid[r] = []
      for (let c = range.s.c; c <= range.e.c; c++) {
        if (r === r0 && c === c0) continue
        const cur = grid[r][c]
        if (cur == null || cur === '') grid[r][c] = value as string | number
      }
    }
  }
  return grid
}

export function extractStaffFromRows(
  rows: (string | number | null | undefined)[][],
  dateRow: number,
  dateStartCol: number,
  dates: number[],
  idPrefix: string,
): {
  staff: StaffMember[]
  cells: ScheduleMonth['cells']
  dutyByDay: Record<number, string>
  events: MonthEvent[]
} {
  const maxProbe = Math.min(dateStartCol, 4)
  const candidateCols =
    maxProbe <= 0
      ? [0]
      : Array.from({ length: maxProbe }, (_, i) => dateStartCol - 1 - i).filter((c) => c >= 0)

  let bestCol = candidateCols[0] ?? 0
  let bestScore = -1
  for (const col of candidateCols) {
    let score = 0
    for (let r = dateRow + 1; r < rows.length; r++) {
      const row = rows[r] ?? []
      if (isWeekdayRow(row, dateStartCol, dates.length)) continue
      const rawName = String(row[col] ?? '').trim()
      if (isDutyRowLabel(rawName)) continue
      if (!isLikelyPersonName(rawName)) continue
      let hits = 0
      for (let i = 0; i < dates.length; i++) hits += shiftHitScore(row[dateStartCol + i]) > 0 ? 1 : 0
      score += 5 + Math.min(hits, 20)
    }
    if (score > bestScore) {
      bestScore = score
      bestCol = col
    }
  }

  const staff: StaffMember[] = []
  const cells: ScheduleMonth['cells'] = {}
  const dutyByDay: Record<number, string> = {}

  for (let r = dateRow + 1; r < rows.length; r++) {
    const row = rows[r] ?? []
    if (isWeekdayRow(row, dateStartCol, dates.length)) continue

    const rawName = String(row[bestCol] ?? '').trim()
    if (!rawName) continue

    if (isDutyRowLabel(rawName)) {
      for (let i = 0; i < dates.length; i++) {
        const code = String(row[dateStartCol + i] ?? '')
          .trim()
          .toUpperCase()
        if (/^[A-Z]$/.test(code)) dutyByDay[dates[i]] = code
      }
      continue
    }

    if (!isLikelyPersonName(rawName)) continue

    const { name } = splitDutyPrefix(rawName)
    const id = `${idPrefix}-${staff.length + 1}`
    const rowCells: Record<number, DayCell> = {}
    for (let i = 0; i < dates.length; i++) {
      const parsed = parseCellText(row[dateStartCol + i])
      if (parsed) rowCells[dates[i]] = parsed
    }

    staff.push({ id, name: name.slice(0, 20), group: guessGroup(staff.length, 20) })
    cells[id] = rowCells
  }

  staff.forEach((s, i) => {
    s.group = guessGroup(i, staff.length)
  })

  const events = extractEventsFromRows(rows, dateRow, dateStartCol, dates)

  return { staff, cells, dutyByDay, events }
}

export function emptyMonthShell(
  staff: StaffMember[],
  cells: ScheduleMonth['cells'],
  extras?: {
    pNote?: string
    events?: MonthEvent[]
    dutyByDay?: Record<number, string>
    year?: number
    month?: number
  },
): ScheduleMonth {
  const now = new Date()
  const year = extras?.year || now.getFullYear()
  const month = extras?.month || now.getMonth() + 1
  return {
    year,
    month,
    title: `${year} 年 ${month} 月 班表`,
    staff,
    cells,
    events: extras?.events ?? [],
    dutyByDay: extras?.dutyByDay ?? {},
    notes: {
      shiftA: 'A 班 10:30–18:30',
      shiftP: 'P 班 13:30–21:30',
      mealMinutes: 30,
      pNote: extras?.pNote || '',
      holidayRule: '一季 2 人同時休「假日」最多 5 天',
    },
  }
}

/** 從表格文字猜年月 */
export function detectYearMonth(
  rows: (string | number | null | undefined)[][],
): { year?: number; month?: number } {
  for (let r = 0; r < Math.min(rows.length, 8); r++) {
    const line = (rows[r] ?? []).map((c) => String(c ?? '')).join(' ')
    const m = line.match(/(20\d{2})\s*年\s*(\d{1,2})\s*月/)
    if (m) return { year: Number(m[1]), month: Number(m[2]) }
    const m2 = line.match(/(20\d{2})\s*[-\/]\s*(\d{1,2})/)
    if (m2) return { year: Number(m2[1]), month: Number(m2[2]) }
  }
  return {}
}
