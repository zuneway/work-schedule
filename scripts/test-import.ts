import { createBlankSchedule } from '../src/data/blankSchedule'
import { importScheduleFromText } from '../src/lib/importText'
import { applyImport } from '../src/lib/normalizeSchedule'

const dates = Array.from({ length: 31 }, (_, i) => String(i + 1))
const weeks = [
  '週六',
  '週日',
  '週一',
  '週二',
  '週三',
  '週四',
  '週五',
  '週六',
  '週日',
  '週一',
  '週二',
  '週三',
  '週四',
  '週五',
  '週六',
  '週日',
  '週一',
  '週二',
  '週三',
  '週四',
  '週五',
  '週六',
  '週日',
  '週一',
  '週二',
  '週三',
  '週四',
  '週五',
  '週六',
  '週日',
  '週一',
]
const ev = Array.from({ length: 31 }, (_, i) => (i < 6 ? '出國考察' : i === 6 ? '演習' : ''))
const row = (name: string, cells: string[]) => [name, ...cells].join('\t')
const shifts = (fill: (d: number) => string) => Array.from({ length: 31 }, (_, i) => fill(i + 1))

const text = [
  '2026 年 8 月 班表',
  ['', ...ev].join('\t'),
  ['', ...dates].join('\t'),
  ['', ...weeks].join('\t'),
  row(
    '陳呈榜',
    shifts((d) => (d <= 6 ? '休' : d === 9 ? '★' : '')),
  ),
  row(
    '王耀賢',
    shifts((d) => (d === 1 ? '★' : d === 2 ? '休' : '')),
  ),
  row(
    'A李峻暐',
    shifts((d) => (d === 6 || d === 7 ? '休' : d % 2 ? 'A' : 'P')),
  ),
  row(
    'B吳攸語',
    shifts((d) => (d % 2 ? 'P' : 'A')),
  ),
  row(
    'E劉修宏',
    shifts((d) => (d === 1 ? '10:30-21:30' : d === 6 ? '休' : '')),
  ),
  row(
    '★值日生',
    shifts((d) => 'ABCDEFG'[(d - 1) % 7]),
  ),
].join('\n')

const imported = importScheduleFromText(text)
console.log('staff', imported.staff.map((s) => s.name).join(','))
console.log('yearmonth', imported.year, imported.month)
console.log('events', JSON.stringify(imported.events))
console.log('duty1-3', imported.dutyByDay[1], imported.dutyByDay[2], imported.dutyByDay[3])
const li = imported.staff.find((s) => s.name === '李峻暐')!
const chen = imported.staff.find((s) => s.name === '陳呈榜')!
const liu = imported.staff.find((s) => s.name === '劉修宏')!
console.log('李峻暐 day1', imported.cells[li.id][1])
console.log('陳呈榜 day1', imported.cells[chen.id][1])
console.log('劉修宏 day1', imported.cells[liu.id][1])

const applied = applyImport(createBlankSchedule(), imported)
console.log('applied', applied.staff.length, applied.staff.map((s) => s.name).join(','))
const eventOk =
  applied.events.some((e) => e.label === '出國考察' && e.startDay === 1 && e.endDay === 6) &&
  applied.events.some((e) => e.label === '演習' && e.startDay === 7 && e.endDay === 7)
console.log('ok', applied.staff.length === 5 && eventOk)
