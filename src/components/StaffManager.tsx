import { useMemo, useState } from 'react'
import { addStaff, removeStaff, renameStaff, updateStaffGroup } from '../lib/planner'
import { resolveRowStyles } from '../lib/staffGroups'
import type { ScheduleMonth } from '../lib/types'

interface Props {
  schedule: ScheduleMonth
  onChange: (next: ScheduleMonth) => void
  compact?: boolean
}

export function StaffManager({ schedule, onChange, compact = false }: Props) {
  const rowStyles = useMemo(() => resolveRowStyles(schedule), [schedule.rowStyles, schedule.colors])
  const defaultGroup = rowStyles.find((s) => s.id === 'fulltime')?.id ?? rowStyles[0]?.id ?? 'fulltime'
  const [name, setName] = useState('')
  /** 新增列：職稱預設空白，新增後清空 */
  const [group, setGroup] = useState('')

  function handleAdd() {
    if (!name.trim() || !group) return
    onChange(addStaff(schedule, name, group))
    setName('')
    setGroup('')
  }

  return (
    <section
      className={`rounded-3xl border border-line bg-cloud/85 ${compact ? 'p-3' : 'p-5'}`}
    >
      <div className="flex flex-wrap items-end justify-between gap-2 mb-3">
        <div>
          <h3 className="font-display text-xl text-mint-deep">人員管理</h3>
          <p className="text-sm text-ink/60 mt-0.5">
            新增、改名、刪除人員。列別名稱可在「班表 → 調整顏色」自訂。
          </p>
        </div>
        <span className="text-xs text-ink/45">{schedule.staff.length} 人</span>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleAdd()
          }}
          placeholder="輸入姓名"
          className="flex-1 min-w-36 rounded-2xl border border-line bg-mist px-3 py-2.5 text-sm"
        />
        <select
          value={rowStyles.some((s) => s.id === group) ? group : ''}
          onChange={(e) => setGroup(e.target.value)}
          className="rounded-2xl border border-line bg-mist px-3 py-2.5 text-sm max-w-44"
        >
          <option value="">選擇職稱</option>
          {rowStyles.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleAdd}
          disabled={!name.trim() || !group}
          className="rounded-2xl bg-mint px-4 py-2.5 text-white text-sm font-medium hover:brightness-105 disabled:opacity-40"
        >
          新增
        </button>
      </div>

      <div className={`space-y-2 ${compact ? 'max-h-48' : 'max-h-72'} overflow-auto scrollbar-soft`}>
        {schedule.staff.length === 0 && (
          <p className="text-sm text-ink/50 px-1">還沒有人員，先新增一位吧。</p>
        )}
        {schedule.staff.map((s) => (
          <div
            key={s.id}
            className="flex flex-wrap items-center gap-2 rounded-2xl bg-mist px-3 py-2"
          >
            <span
              className="h-3 w-3 rounded-full shrink-0 border border-black/5"
              style={{
                backgroundColor: rowStyles.find((r) => r.id === s.group)?.color ?? '#e8f8ef',
              }}
            />
            <input
              value={s.name}
              onChange={(e) => onChange(renameStaff(schedule, s.id, e.target.value))}
              onBlur={(e) => {
                const trimmed = e.target.value.trim()
                if (!trimmed) {
                  onChange(renameStaff(schedule, s.id, '未命名'))
                } else if (trimmed !== s.name) {
                  onChange(renameStaff(schedule, s.id, trimmed))
                }
              }}
              className="flex-1 min-w-24 rounded-xl border border-transparent bg-cloud px-2 py-1.5 text-sm font-medium focus:border-mint/40"
            />
            <select
              value={rowStyles.some((r) => r.id === s.group) ? s.group : defaultGroup}
              onChange={(e) => onChange(updateStaffGroup(schedule, s.id, e.target.value))}
              className="rounded-xl border border-line bg-cloud px-2 py-1.5 text-xs max-w-36"
            >
              {rowStyles.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`確定刪除「${s.name}」？其班表資料會一併清除。`)) {
                  onChange(removeStaff(schedule, s.id))
                }
              }}
              className="rounded-full bg-peach-soft text-berry px-3 py-1.5 text-xs font-medium hover:brightness-105"
            >
              刪除
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
