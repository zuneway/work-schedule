import { useState } from 'react'

interface Props {
  day: number
  maxDay: number
  initialLabel: string
  onSave: (label: string, endDay: number) => void
  onClose: () => void
}

export function EventEditor({ day, maxDay, initialLabel, onSave, onClose }: Props) {
  const [label, setLabel] = useState(initialLabel)
  const [endDay, setEndDay] = useState(day)

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/35 p-4" onClick={onClose}>
      <div
        className="anim-pop w-full max-w-md rounded-3xl bg-cloud p-5 shadow-xl border border-line"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <p className="font-display text-xl text-mint-deep">編輯活動</p>
            <p className="text-sm text-ink/60 mt-0.5">
              從 {day} 日開始，可拉到結束日一次填同一活動
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full h-9 w-9 bg-mist text-ink/70 hover:bg-line"
          >
            ✕
          </button>
        </div>

        <label className="block mb-3">
          <span className="text-xs text-ink/50">活動名稱</span>
          <input
            autoFocus
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSave(label, endDay)
            }}
            placeholder="例如：出國考察、務農…"
            className="mt-1 w-full rounded-2xl border border-line bg-mist px-3 py-2.5 text-sm"
          />
        </label>

        <label className="block mb-4">
          <span className="text-xs text-ink/50">結束日（含）</span>
          <input
            type="number"
            min={day}
            max={maxDay}
            value={endDay}
            onChange={(e) => {
              const n = Number(e.target.value)
              if (!Number.isFinite(n)) return
              setEndDay(Math.min(maxDay, Math.max(day, n)))
            }}
            className="mt-1 w-full rounded-2xl border border-line bg-mist px-3 py-2.5 text-sm"
          />
        </label>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onSave('', day)}
            className="rounded-2xl bg-peach-soft text-berry px-4 py-3 text-sm font-medium"
          >
            清除這天
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl py-3 bg-mist font-medium hover:bg-line"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => onSave(label, endDay)}
            className="flex-1 rounded-2xl py-3 bg-mint text-white font-medium hover:brightness-105"
          >
            儲存
          </button>
        </div>
      </div>
    </div>
  )
}
