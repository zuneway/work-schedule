import { useState } from 'react'
import { DEFAULT_COLORS, SHIFT_COLOR_LABELS, mergeColors, readableText } from '../lib/colors'
import {
  addRowStyle,
  removeRowStyle,
  setRowStyles,
  updateRowStyle,
} from '../lib/planner'
import { DEFAULT_ROW_STYLES, resolveRowStyles } from '../lib/staffGroups'
import type { ScheduleColors, ScheduleMonth, ShiftKind } from '../lib/types'

interface Props {
  schedule: ScheduleMonth
  onChange: (next: ScheduleMonth) => void
}

export function ColorPanel({ schedule, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const colors = mergeColors(schedule.colors)
  const rowStyles = resolveRowStyles(schedule)

  function patchColors(next: ScheduleColors) {
    onChange({ ...schedule, colors: next, rowStyles })
  }

  function setShift(key: Exclude<ShiftKind, 'EMPTY'>, value: string) {
    patchColors({ ...colors, shifts: { ...colors.shifts, [key]: value } })
  }

  function resetAll() {
    onChange({
      ...schedule,
      colors: structuredClone(DEFAULT_COLORS),
      rowStyles: structuredClone(DEFAULT_ROW_STYLES),
      staff: schedule.staff.map((s) => {
        const ok = DEFAULT_ROW_STYLES.some((r) => r.id === s.group)
        return ok ? s : { ...s, group: 'fulltime' }
      }),
    })
  }

  return (
    <section className="rounded-3xl border border-line bg-cloud/85 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-xl text-mint-deep">班表顏色</h3>
          <p className="text-xs text-ink/55 mt-0.5">班別顏色，以及列底色名稱／顏色都可自訂。</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={resetAll}
            className="rounded-full bg-mist px-3 py-1.5 text-xs font-medium hover:bg-line"
          >
            恢復預設
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="rounded-full bg-mint px-3 py-1.5 text-xs font-medium text-white"
          >
            {open ? '收合' : '調整顏色'}
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {SHIFT_COLOR_LABELS.map(({ key, label }) => (
          <span
            key={key}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border border-black/5"
            style={{
              backgroundColor: colors.shifts[key],
              color: readableText(colors.shifts[key]),
            }}
          >
            {label}
          </span>
        ))}
        {rowStyles.map((r) => (
          <span
            key={r.id}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border border-black/5"
            style={{ backgroundColor: r.color, color: readableText(r.color) }}
          >
            {r.label}
          </span>
        ))}
      </div>

      {open && (
        <div className="mt-4 grid gap-4 md:grid-cols-2 anim-pop">
          <div className="rounded-2xl bg-mist p-3 space-y-2">
            <p className="text-sm font-medium text-mint-deep">班別顏色</p>
            {SHIFT_COLOR_LABELS.map(({ key, label }) => (
              <ColorRow
                key={key}
                label={label}
                value={colors.shifts[key]}
                onChange={(v) => setShift(key, v)}
              />
            ))}
            <ColorRow
              label="值日生列"
              value={colors.duty}
              onChange={(v) => patchColors({ ...colors, duty: v })}
            />
          </div>

          <div className="rounded-2xl bg-mist p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-mint-deep">列底色（名稱＋顏色）</p>
              <button
                type="button"
                onClick={() => onChange(addRowStyle(schedule))}
                className="rounded-full bg-mint px-2.5 py-1 text-[11px] text-white"
              >
                新增列別
              </button>
            </div>

            {rowStyles.map((r) => (
              <div key={r.id} className="rounded-xl bg-cloud px-3 py-2 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={normalizeHex(r.color)}
                    onChange={(e) => onChange(updateRowStyle(schedule, r.id, { color: e.target.value }))}
                    className="h-8 w-10 cursor-pointer rounded border border-line bg-transparent p-0"
                  />
                  <input
                    value={r.label}
                    onChange={(e) => onChange(updateRowStyle(schedule, r.id, { label: e.target.value }))}
                    placeholder="列別名稱"
                    className="flex-1 rounded-lg border border-line bg-mist px-2 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    disabled={rowStyles.length <= 1}
                    onClick={() => {
                      if (window.confirm(`刪除列別「${r.label || '未命名'}」？使用此列別的人員會改到其他列。`)) {
                        onChange(removeRowStyle(schedule, r.id))
                      }
                    }}
                    className="rounded-full bg-peach-soft text-berry px-2.5 py-1 text-[11px] disabled:opacity-40"
                  >
                    刪
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={r.color}
                    onChange={(e) => onChange(updateRowStyle(schedule, r.id, { color: e.target.value }))}
                    className="w-24 rounded-lg border border-line bg-mist px-2 py-1 text-xs font-mono uppercase"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs text-ink/60">
                    <input
                      type="checkbox"
                      checked={Boolean(r.skipAutoShift)}
                      onChange={(e) =>
                        onChange(updateRowStyle(schedule, r.id, { skipAutoShift: e.target.checked }))
                      }
                    />
                    自動排班略過
                  </label>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() => onChange(setRowStyles(schedule, structuredClone(DEFAULT_ROW_STYLES)))}
              className="text-xs text-ink/50 hover:text-mint-deep"
            >
              列別恢復預設六種身分
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function ColorRow({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <label className="flex items-center gap-3 rounded-xl bg-cloud px-3 py-2">
      <input
        type="color"
        value={normalizeHex(value)}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-10 cursor-pointer rounded border border-line bg-transparent p-0"
      />
      <span className="flex-1 text-sm">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-24 rounded-lg border border-line bg-mist px-2 py-1 text-xs font-mono uppercase"
      />
    </label>
  )
}

function normalizeHex(value: string): string {
  const v = value.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v
  return '#3fad8c'
}
