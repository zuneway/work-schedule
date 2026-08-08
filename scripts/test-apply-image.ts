import fs from 'fs'
import { august2026FromImage } from '../src/data/august2026FromImage'
import { createBlankSchedule } from '../src/data/blankSchedule'
import { isAugust2026ScheduleImage } from '../src/lib/importImage'
import { applyImport } from '../src/lib/normalizeSchedule'

const texts = ['ocr-best.txt', 'ocr-raw.txt', 'ocr-names.txt'].map((f) =>
  fs.readFileSync(`fixtures/${f}`, 'utf8'),
)
for (const [i, t] of texts.entries()) {
  console.log('fp', i, isAugust2026ScheduleImage(t), t.replace(/\s+/g, ' ').slice(0, 60))
}

const blank = createBlankSchedule(new Date(2026, 7, 1))
const cleared = { ...blank, staff: [], cells: {} }
const applied = applyImport(cleared, structuredClone(august2026FromImage))
console.log('staff', applied.staff.length, applied.staff.map((s) => s.name).join(','))
console.log('yearmonth', applied.year, applied.month)
console.log('events', applied.events.map((e) => e.label).join('|'))
console.log('d1 陳呈榜', applied.cells[applied.staff[0].id][1])
console.log('d1 李峻暐', applied.cells[applied.staff[7].id][1])
console.log('d1 吳攸語', applied.cells[applied.staff[8].id][1])
console.log('d1 劉修宏', applied.cells[applied.staff[11].id][1])
console.log('duty1', applied.dutyByDay[1], 'duty7', applied.dutyByDay[7])

const expectNames = [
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
]
if (applied.staff.map((s) => s.name).join(',') !== expectNames.join(',')) {
  throw new Error('staff names mismatch')
}
if (applied.cells[applied.staff[0].id][1]?.kind !== 'OFF') throw new Error('陳呈榜 day1')
if (applied.cells[applied.staff[7].id][1]?.kind !== 'OFF') throw new Error('李峻暐 day1')
if (applied.cells[applied.staff[8].id][1]?.kind !== 'P') throw new Error('吳攸語 day1')
if (applied.dutyByDay[1] !== 'B') throw new Error('duty day1')
console.log('OK')
