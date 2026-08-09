import { DEFAULT_COLORS, mergeColors, readableText } from './colors'
import { daysInMonth, isWeekend, weekdayLabel } from './hours'
import { eventsToDayMap } from './planner'
import { getRowStyle } from './staffGroups'
import type { DayCell, ScheduleMonth } from './types'

/** A4 橫向 @ 150dpi */
export const A4_LANDSCAPE_PX = {
  w: Math.round((297 / 25.4) * 150),
  h: Math.round((210 / 25.4) * 150),
} as const

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function cellLabel(cell: DayCell | undefined): string {
  if (!cell || cell.kind === 'EMPTY') return ''
  if (cell.kind === 'OFF') return '休'
  if (cell.kind === 'STAR') return '★'
  if (cell.kind === 'A' || cell.kind === 'P') return cell.kind
  if (cell.kind === 'CUSTOM' && cell.segments?.[0]) {
    const a = cell.segments[0].start.slice(0, 5)
    const b = cell.segments[0].end.slice(0, 5)
    return `${a}\n${b}`
  }
  if (cell.kind === 'SPLIT') return '兩段'
  return cell.note?.slice(0, 4) || ''
}

function cellBg(cell: DayCell | undefined, colors: ReturnType<typeof mergeColors>): string {
  if (!cell || cell.kind === 'EMPTY') return 'transparent'
  return colors.shifts[cell.kind] ?? '#eee'
}

/**
 * 全新扁平橫向班表（SVG）——短列高、鋪滿 A4 橫向，不截網頁畫面。
 */
export function buildFlatScheduleSvg(schedule: ScheduleMonth): string {
  const { w: W, h: H } = A4_LANDSCAPE_PX
  const pad = 6
  const colors = mergeColors(schedule.colors)
  const dim = daysInMonth(schedule.year, schedule.month)
  const eventLane = eventsToDayMap(schedule.events)
  const staff = schedule.staff
  const rows = staff.length + 3 // 活動 + 日期 + 人員… + 值日

  const titleH = 28
  const gridTop = pad + titleH
  const gridH = H - gridTop - pad
  const nameW = 78
  const gridW = W - pad * 2 - nameW
  const dayW = gridW / dim
  const rowH = gridH / rows

  const parts: string[] = []
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
  )
  parts.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`)

  // 標題列（扁）
  parts.push(
    `<text x="${pad}" y="${pad + 20}" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="18" font-weight="700" fill="#2a8f72">${esc(
      `${schedule.year} 年 ${schedule.month} 月 班表`,
    )}</text>`,
  )
  parts.push(
    `<text x="${W - pad}" y="${pad + 18}" text-anchor="end" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="10" fill="#5a6b70">${esc(
      `${schedule.notes.shiftA}　${schedule.notes.shiftP}`,
    )}</text>`,
  )

  const gx = pad + nameW
  let y = gridTop

  const drawRowBg = (yy: number, fill: string) => {
    parts.push(`<rect x="${pad}" y="${yy}" width="${W - pad * 2}" height="${rowH}" fill="${fill}"/>`)
  }

  // —— 活動列 ——
  drawRowBg(y, '#f3faf7')
  parts.push(
    `<text x="${pad + 8}" y="${y + rowH * 0.68}" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="12" font-weight="600" fill="#1f2a2e">活動</text>`,
  )
  for (let d = 1; d <= dim; d++) {
    const label = eventLane[d] || ''
    const x = gx + (d - 1) * dayW
    if (label) {
      parts.push(`<rect x="${x + 0.5}" y="${y + 1}" width="${dayW - 1}" height="${rowH - 2}" rx="2" fill="#d8f0e6"/>`)
      parts.push(
        `<text x="${x + dayW / 2}" y="${y + rowH * 0.7}" text-anchor="middle" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="11" font-weight="600" fill="#2a8f72">${esc(label)}</text>`,
      )
    }
  }
  y += rowH

  // —— 日期列 ——
  drawRowBg(y, '#eef5f2')
  parts.push(
    `<text x="${pad + 8}" y="${y + rowH * 0.68}" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="12" font-weight="600" fill="#1f2a2e">日期</text>`,
  )
  for (let d = 1; d <= dim; d++) {
    const x = gx + (d - 1) * dayW
    const weekend = isWeekend(schedule.year, schedule.month, d)
    const fill = weekend ? '#ffe8e8' : 'transparent'
    if (fill !== 'transparent') {
      parts.push(`<rect x="${x}" y="${y}" width="${dayW}" height="${rowH}" fill="${fill}"/>`)
    }
    parts.push(
      `<text x="${x + dayW / 2}" y="${y + rowH * 0.45}" text-anchor="middle" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="12" font-weight="700" fill="${
        weekend ? '#e85d75' : '#1f2a2e'
      }">${d}</text>`,
    )
    parts.push(
      `<text x="${x + dayW / 2}" y="${y + rowH * 0.82}" text-anchor="middle" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="8" fill="${
        weekend ? '#e85d75' : '#7a8a8e'
      }">週${weekdayLabel(schedule.year, schedule.month, d)}</text>`,
    )
  }
  y += rowH

  // —— 人員列 ——
  for (const s of staff) {
    const rowBg = getRowStyle(schedule, s.group).color || '#ffffff'
    drawRowBg(y, rowBg)
    parts.push(
      `<text x="${pad + 8}" y="${y + rowH * 0.68}" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="12" font-weight="600" fill="#1f2a2e">${esc(
        s.name,
      )}</text>`,
    )
    for (let d = 1; d <= dim; d++) {
      const cell = schedule.cells[s.id]?.[d]
      const label = cellLabel(cell)
      const x = gx + (d - 1) * dayW
      if (isWeekend(schedule.year, schedule.month, d)) {
        parts.push(
          `<rect x="${x}" y="${y}" width="${dayW}" height="${rowH}" fill="rgba(255,255,255,0.35)"/>`,
        )
      }
      if (label) {
        const bg = cellBg(cell, colors)
        const fg = readableText(bg === 'transparent' ? '#ffffff' : bg)
        const lines = label.split('\n')
        const bw = Math.min(dayW - 3, lines.length > 1 ? dayW - 2 : 22)
        const bh = Math.min(rowH - 3, lines.length > 1 ? rowH - 3 : 16)
        const bx = x + (dayW - bw) / 2
        const by = y + (rowH - bh) / 2
        parts.push(
          `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="3" fill="${bg}"/>`,
        )
        if (lines.length === 1) {
          parts.push(
            `<text x="${x + dayW / 2}" y="${y + rowH * 0.7}" text-anchor="middle" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="11" font-weight="700" fill="${fg}">${esc(
              lines[0],
            )}</text>`,
          )
        } else {
          parts.push(
            `<text x="${x + dayW / 2}" y="${y + rowH * 0.42}" text-anchor="middle" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="7.5" font-weight="600" fill="${fg}">${esc(
              lines[0],
            )}</text>`,
          )
          parts.push(
            `<text x="${x + dayW / 2}" y="${y + rowH * 0.78}" text-anchor="middle" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="7.5" font-weight="600" fill="${fg}">${esc(
              lines[1],
            )}</text>`,
          )
        }
      }
    }
    y += rowH
  }

  // —— 值日生 ——
  drawRowBg(y, colors.duty || DEFAULT_COLORS.duty)
  parts.push(
    `<text x="${pad + 8}" y="${y + rowH * 0.68}" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="12" font-weight="600" fill="#1f2a2e">★ 值日</text>`,
  )
  for (let d = 1; d <= dim; d++) {
    const code = schedule.dutyByDay[d] || ''
    const x = gx + (d - 1) * dayW
    if (code) {
      parts.push(
        `<text x="${x + dayW / 2}" y="${y + rowH * 0.7}" text-anchor="middle" font-family="Microsoft JhengHei, Noto Sans TC, sans-serif" font-size="12" font-weight="700" fill="#1f2a2e">${esc(
          code,
        )}</text>`,
      )
    }
  }

  // 格線（細）
  const gridBottom = gridTop + gridH
  parts.push(
    `<rect x="${pad}" y="${gridTop}" width="${W - pad * 2}" height="${gridH}" fill="none" stroke="#c5d8cf" stroke-width="1"/>`,
  )
  for (let i = 1; i < rows; i++) {
    const ly = gridTop + i * rowH
    parts.push(
      `<line x1="${pad}" y1="${ly}" x2="${W - pad}" y2="${ly}" stroke="#d5ebe3" stroke-width="0.7"/>`,
    )
  }
  parts.push(
    `<line x1="${gx}" y1="${gridTop}" x2="${gx}" y2="${gridBottom}" stroke="#c5d8cf" stroke-width="1"/>`,
  )
  for (let d = 1; d < dim; d++) {
    const lx = gx + d * dayW
    parts.push(
      `<line x1="${lx}" y1="${gridTop}" x2="${lx}" y2="${gridBottom}" stroke="#e3efe9" stroke-width="0.6"/>`,
    )
  }

  parts.push('</svg>')
  return parts.join('')
}

export async function renderFlatSchedulePng(schedule: ScheduleMonth): Promise<Blob> {
  const svg = buildFlatScheduleSvg(schedule)
  // 瀏覽器端：用 Image + canvas
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('班表圖載入失敗'))
      el.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = A4_LANDSCAPE_PX.w
    canvas.height = A4_LANDSCAPE_PX.h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('無法建立畫布')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0)
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG 產生失敗'))), 'image/png')
    })
    return png
  } finally {
    URL.revokeObjectURL(url)
  }
}
