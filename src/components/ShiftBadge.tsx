import { mergeColors, readableText } from '../lib/colors'
import type { DayCell, ScheduleColors } from '../lib/types'

export function ShiftBadge({
  cell,
  compact = false,
  colors,
}: {
  cell?: DayCell
  compact?: boolean
  colors?: ScheduleColors
}) {
  const palette = mergeColors(colors)

  if (!cell || cell.kind === 'EMPTY') {
    return <span className="shift-badge shift-badge-empty text-ink/20 text-xs">·</span>
  }

  if (cell.kind === 'CUSTOM' || cell.kind === 'SPLIT') {
    const bg = palette.shifts[cell.kind]
    const label =
      cell.segments && cell.segments.length
        ? cell.kind === 'CUSTOM' && cell.segments.length === 1
          ? `${cell.segments[0].start.slice(0, 5)}\n${cell.segments[0].end.slice(0, 5)}`
          : cell.segments.map((s) => `${s.start.slice(0, 5)}-${s.end.slice(0, 5)}`).join('\n')
        : cell.note || '自訂'
    return (
      <span
        className={`shift-badge shift-badge-custom inline-flex max-w-full max-h-full overflow-hidden whitespace-pre-line text-center leading-tight font-medium rounded-lg px-0.5 py-0.5 ${
          compact ? 'text-[8px]' : 'text-[10px]'
        }`}
        style={{ backgroundColor: bg, color: readableText(bg) }}
      >
        {cell.kind === 'SPLIT' ? `兩段\n${label}` : label}
      </span>
    )
  }

  const bg = palette.shifts[cell.kind]
  const text = cell.kind === 'OFF' ? '休' : cell.kind === 'STAR' ? '★' : cell.kind
  return (
    <span
      className={`shift-badge shift-badge-code inline-flex items-center justify-center rounded-full font-display font-semibold shrink-0 ${
        compact ? 'h-7 w-7 text-xs' : 'h-8 min-w-8 px-2 text-sm'
      }`}
      style={{ backgroundColor: bg, color: readableText(bg) }}
    >
      {text}
    </span>
  )
}
