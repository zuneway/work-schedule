import { useState } from 'react'
import type { DayCell, ShiftKind, TimeRange } from '../lib/types'

interface Props {
  staffName: string
  day: number
  initial?: DayCell
  onSave: (cell: DayCell) => void
  onClose: () => void
}

const PRESETS: { kind: ShiftKind; label: string }[] = [
  { kind: 'OFF', label: '休' },
  { kind: 'A', label: 'A 班' },
  { kind: 'P', label: 'P 班' },
  { kind: 'STAR', label: '★' },
  { kind: 'CUSTOM', label: '自訂時段' },
  { kind: 'SPLIT', label: '兩段班' },
  { kind: 'EMPTY', label: '清空' },
]

export function CellEditor({ staffName, day, initial, onSave, onClose }: Props) {
  const [kind, setKind] = useState<ShiftKind>(initial?.kind ?? 'A')
  const [seg1, setSeg1] = useState<TimeRange>(
    initial?.segments?.[0] ?? { start: '10:30', end: '18:30' },
  )
  const [seg2, setSeg2] = useState<TimeRange>(
    initial?.segments?.[1] ?? { start: '17:30', end: '21:30' },
  )

  function commit() {
    if (kind === 'EMPTY') {
      onSave({ kind: 'EMPTY' })
      return
    }
    if (kind === 'CUSTOM') {
      onSave({ kind, segments: [seg1] })
      return
    }
    if (kind === 'SPLIT') {
      onSave({ kind, segments: [seg1, seg2] })
      return
    }
    onSave({ kind })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/35 p-4" onClick={onClose}>
      <div
        className="anim-pop w-full max-w-md rounded-3xl bg-cloud p-5 shadow-xl border border-line"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <p className="font-display text-xl text-mint-deep">{staffName}</p>
            <p className="text-sm text-ink/60">{day} 日 · 調整班別</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full h-9 w-9 bg-mist text-ink/70 hover:bg-line"
          >
            ✕
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-4">
          {PRESETS.map((p) => (
            <button
              key={p.kind}
              type="button"
              onClick={() => setKind(p.kind)}
              className={`rounded-2xl py-2.5 text-sm font-medium border transition ${
                kind === p.kind
                  ? 'bg-mint text-white border-mint'
                  : 'bg-mist border-transparent hover:border-mint/40'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {(kind === 'CUSTOM' || kind === 'SPLIT') && (
          <div className="space-y-3 mb-4 rounded-2xl bg-mist p-3">
            <TimeFields label={kind === 'SPLIT' ? '第一段' : '時段'} value={seg1} onChange={setSeg1} />
            {kind === 'SPLIT' && (
              <TimeFields label="第二段" value={seg2} onChange={setSeg2} />
            )}
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl py-3 bg-mist font-medium hover:bg-line"
          >
            取消
          </button>
          <button
            type="button"
            onClick={commit}
            className="flex-1 rounded-2xl py-3 bg-peach text-white font-medium hover:brightness-105"
          >
            儲存
          </button>
        </div>
      </div>
    </div>
  )
}

function TimeFields({
  label,
  value,
  onChange,
}: {
  label: string
  value: TimeRange
  onChange: (v: TimeRange) => void
}) {
  return (
    <div>
      <p className="text-xs text-ink/50 mb-1">{label}</p>
      <div className="flex items-center gap-2">
        <input
          type="time"
          value={value.start}
          onChange={(e) => onChange({ ...value, start: e.target.value })}
          className="flex-1 rounded-xl border border-line bg-cloud px-3 py-2"
        />
        <span className="text-ink/40">→</span>
        <input
          type="time"
          value={value.end}
          onChange={(e) => onChange({ ...value, end: e.target.value })}
          className="flex-1 rounded-xl border border-line bg-cloud px-3 py-2"
        />
      </div>
    </div>
  )
}
