import { useMemo } from 'react'
import { formatHours, summarizeMonth } from '../lib/hours'
import type { ScheduleMonth } from '../lib/types'

interface Props {
  schedule: ScheduleMonth
}

export function HoursPanel({ schedule }: Props) {
  const rows = useMemo(() => summarizeMonth(schedule), [schedule])
  const maxMin = Math.max(...rows.map((r) => r.minutes), 1)

  return (
    <div className="anim-pop space-y-5">
      <h2 className="font-display text-2xl md:text-3xl text-mint-deep">上班時數偵測</h2>

      <div className="grid gap-3">
        {rows.map((r) => (
          <div key={r.staffId} className="rounded-2xl border border-line bg-cloud/85 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="font-medium">{r.name}</div>
              <div className="font-display text-mint-deep">{formatHours(r.minutes)}</div>
            </div>
            <div className="h-2.5 rounded-full bg-mist overflow-hidden mb-2">
              <div
                className="h-full rounded-full bg-gradient-to-r from-mint to-sky transition-all"
                style={{ width: `${(r.minutes / maxMin) * 100}%` }}
              />
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-ink/60">
              <span>上班 {r.workDays} 天</span>
              <span>休假 {r.offDays} 天</span>
              {Object.entries(r.byKind).map(([k, n]) => (
                <span key={k} className="rounded-full bg-mist px-2 py-0.5">
                  {labelKind(k)} ×{n}
                </span>
              ))}
            </div>
          </div>
        ))}
        {rows.length === 0 && (
          <p className="text-sm text-ink/50">尚無人員，請先新增。</p>
        )}
      </div>
    </div>
  )
}

function labelKind(k: string): string {
  if (k === 'OFF') return '休'
  if (k === 'STAR') return '★'
  if (k === 'CUSTOM') return '自訂'
  if (k === 'SPLIT') return '兩段'
  if (k === 'FULL') return '全天11h'
  return k
}
