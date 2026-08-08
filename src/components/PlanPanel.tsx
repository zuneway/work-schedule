import { useEffect, useMemo, useState } from 'react'
import {
  SHIFT_RULES,
  autoFillShifts,
  checkHolidayOverlap,
  checkShiftRules,
  clearWorkKeepLeave,
  markDaysOff,
} from '../lib/planner'
import { daysInMonth, isWeekend, weekdayLabel } from '../lib/hours'
import { resolveRowStyles } from '../lib/staffGroups'
import type { ScheduleMonth } from '../lib/types'
import { StaffManager } from './StaffManager'

interface Props {
  schedule: ScheduleMonth
  onChange: (next: ScheduleMonth) => void
}

export function PlanPanel({ schedule, onChange }: Props) {
  const rowStyles = useMemo(
    () => resolveRowStyles(schedule),
    [schedule.rowStyles, schedule.colors],
  )
  const [selectedStaff, setSelectedStaff] = useState<string[]>(() =>
    schedule.staff.map((s) => s.id),
  )
  const [selectedDays, setSelectedDays] = useState<number[]>([])
  const [overlapGroups, setOverlapGroups] = useState<string[]>(() =>
    resolveRowStyles(schedule).map((r) => r.id),
  )
  const [minOverlap, setMinOverlap] = useState(2)
  const [autoMode, setAutoMode] = useState<'name' | 'title'>('name')
  const [autoStaff, setAutoStaff] = useState<string[]>(() =>
    schedule.staff.map((s) => s.id),
  )
  const [autoTitles, setAutoTitles] = useState<string[]>(() =>
    resolveRowStyles(schedule)
      .filter((r) => !r.skipAutoShift)
      .map((r) => r.id),
  )

  const overlaps = useMemo(
    () =>
      checkHolidayOverlap(schedule, {
        groupIds: overlapGroups,
        minCount: minOverlap,
      }),
    [schedule, overlapGroups, minOverlap],
  )
  const shiftIssues = useMemo(() => checkShiftRules(schedule), [schedule])
  const issuesByRule = useMemo(() => {
    const map = new Map<string, typeof shiftIssues>()
    for (const issue of shiftIssues) {
      const list = map.get(issue.ruleId) ?? []
      list.push(issue)
      map.set(issue.ruleId, list)
    }
    return map
  }, [shiftIssues])
  const dim = daysInMonth(schedule.year, schedule.month)
  const days = useMemo(() => Array.from({ length: dim }, (_, i) => i + 1), [dim])
  const groupLabel = useMemo(
    () => Object.fromEntries(rowStyles.map((r) => [r.id, r.label])),
    [rowStyles],
  )

  useEffect(() => {
    const ids = new Set(schedule.staff.map((s) => s.id))
    const sync = (prev: string[]) => {
      const kept = prev.filter((id) => ids.has(id))
      const added = schedule.staff.map((s) => s.id).filter((id) => !prev.includes(id))
      return [...kept, ...added]
    }
    setSelectedStaff(sync)
    setAutoStaff(sync)
  }, [schedule.staff])

  useEffect(() => {
    const ids = rowStyles.map((r) => r.id)
    const idSet = new Set(ids)
    const sync = (prev: string[]) => {
      const kept = prev.filter((id) => idSet.has(id))
      const added = ids.filter((id) => !prev.includes(id))
      return [...kept, ...added]
    }
    setOverlapGroups(sync)
    setAutoTitles((prev) => {
      const kept = prev.filter((id) => idSet.has(id))
      const added = ids.filter((id) => !prev.includes(id) && !rowStyles.find((r) => r.id === id)?.skipAutoShift)
      return [...kept, ...added]
    })
  }, [rowStyles])

  const autoTargetIds = useMemo(() => {
    if (autoMode === 'name') return autoStaff
    const titles = new Set(autoTitles)
    return schedule.staff.filter((s) => titles.has(s.group)).map((s) => s.id)
  }, [autoMode, autoStaff, autoTitles, schedule.staff])

  function toggleStaff(id: string) {
    setSelectedStaff((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  function toggleDay(day: number) {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    )
  }

  function applyLeave() {
    if (selectedStaff.length === 0 || selectedDays.length === 0) return
    onChange(markDaysOff(schedule, selectedStaff, selectedDays))
  }

  return (
    <div className="anim-pop space-y-5 max-w-4xl">
      <StaffManager schedule={schedule} onChange={onChange} />

      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <div className="flex items-start gap-4 mb-4">
          <img src={`${import.meta.env.BASE_URL}mascot-calendar.png`} alt="" className="h-14 w-14 anim-float" />
          <div>
            <h2 className="font-display text-2xl text-mint-deep">快捷休假</h2>
            <p className="text-sm text-ink/60 mt-1">
              先選人員與日期，再套用休假（不限週末）。
            </p>
          </div>
        </div>

        <p className="text-xs font-medium text-ink/70 mb-1.5">1. 選擇人員</p>
        <div className="flex flex-wrap gap-2 mb-2">
          <button
            type="button"
            onClick={() => setSelectedStaff(schedule.staff.map((s) => s.id))}
            className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
          >
            全選人員
          </button>
          <button
            type="button"
            onClick={() => setSelectedStaff([])}
            className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
          >
            清空人員
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mb-5">
          {schedule.staff.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => toggleStaff(s.id)}
              className={`rounded-full px-3 py-1.5 text-sm border transition ${
                selectedStaff.includes(s.id)
                  ? 'bg-mint text-white border-mint'
                  : 'bg-cloud border-line text-ink/70'
              }`}
            >
              {s.name}
            </button>
          ))}
          {schedule.staff.length === 0 && (
            <p className="text-sm text-ink/50">請先在上方新增人員。</p>
          )}
        </div>

        <p className="text-xs font-medium text-ink/70 mb-1.5">2. 選擇日期</p>
        <div className="flex flex-wrap gap-2 mb-3">
          <button
            type="button"
            onClick={() => setSelectedDays(days)}
            className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
          >
            全選日期
          </button>
          <button
            type="button"
            onClick={() =>
              setSelectedDays(days.filter((d) => isWeekend(schedule.year, schedule.month, d)))
            }
            className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
          >
            只選週末
          </button>
          <button
            type="button"
            onClick={() => setSelectedDays([])}
            className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
          >
            清空日期
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5 mb-4">
          {days.map((d) => {
            const weekend = isWeekend(schedule.year, schedule.month, d)
            const on = selectedDays.includes(d)
            return (
              <button
                key={d}
                type="button"
                onClick={() => toggleDay(d)}
                className={`rounded-xl py-2 text-center transition border ${
                  on
                    ? 'bg-peach text-white border-peach'
                    : weekend
                      ? 'bg-peach-soft/50 border-transparent text-berry'
                      : 'bg-mist border-transparent text-ink/80 hover:border-mint/40'
                }`}
              >
                <div className="font-display text-sm leading-none">{d}</div>
                <div className="text-[10px] mt-1 opacity-80">
                  週{weekdayLabel(schedule.year, schedule.month, d)}
                </div>
              </button>
            )
          })}
        </div>

        <p className="text-xs text-ink/50 mb-3">
          已選 {selectedStaff.length} 人 · {selectedDays.length} 天
          {selectedDays.length > 0 ? `（${selectedDays.join('、')}）` : ''}
        </p>

        <button
          type="button"
          disabled={selectedStaff.length === 0 || selectedDays.length === 0}
          onClick={applyLeave}
          className="w-full rounded-2xl bg-peach px-4 py-3 text-white font-medium hover:brightness-105 disabled:opacity-40 disabled:hover:brightness-100"
        >
          套用休假到選定日期
        </button>

        <div className="mt-5 rounded-2xl border border-peach/30 bg-peach-soft/60 p-4">
          <h4 className="font-display text-peach mb-1">同時休假提醒</h4>
          <p className="text-xs text-ink/60 mb-2">{schedule.notes.holidayRule}</p>

          <p className="text-xs font-medium text-ink/70 mb-1.5">偵測類別</p>
          <div className="flex flex-wrap gap-1.5 mb-2">
            <button
              type="button"
              onClick={() => setOverlapGroups(rowStyles.map((r) => r.id))}
              className="text-[11px] rounded-full bg-cloud/80 px-2.5 py-1 hover:bg-cloud"
            >
              全選
            </button>
            <button
              type="button"
              onClick={() => setOverlapGroups([])}
              className="text-[11px] rounded-full bg-cloud/80 px-2.5 py-1 hover:bg-cloud"
            >
              清空
            </button>
            {rowStyles.map((r) => {
              const on = overlapGroups.includes(r.id)
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() =>
                    setOverlapGroups((prev) =>
                      prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id],
                    )
                  }
                  className={`text-[11px] rounded-full px-2.5 py-1 border transition ${
                    on
                      ? 'bg-peach text-white border-peach'
                      : 'bg-cloud/70 border-transparent text-ink/60'
                  }`}
                  style={on ? undefined : { backgroundColor: `${r.color}99` }}
                >
                  {r.label}
                </button>
              )
            })}
          </div>

          <label className="flex items-center gap-2 text-xs text-ink/65 mb-3">
            至少同時休假
            <input
              type="number"
              min={2}
              max={20}
              value={minOverlap}
              onChange={(e) => setMinOverlap(Math.max(2, Number(e.target.value) || 2))}
              className="w-14 rounded-lg border border-line bg-cloud px-2 py-1 text-center"
            />
            人
          </label>

          {overlapGroups.length === 0 ? (
            <p className="text-sm text-ink/50">請先選至少一個偵測類別。</p>
          ) : overlaps.length === 0 ? (
            <p className="text-sm text-mint-deep">
              選定類別中，目前沒有 ≥{minOverlap} 人同一天休假。
            </p>
          ) : (
            <ul className="space-y-1 text-sm max-h-40 overflow-auto">
              {overlaps.map((o) => (
                <li key={o.day}>
                  {o.day} 日：
                  {o.names
                    .map((n, i) => {
                      const g = o.groups[i]
                      const label = groupLabel[g]
                      return label ? `${n}（${label}）` : n
                    })
                    .join('、')}
                  <span className="text-ink/50"> · {o.names.length} 人</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <h2 className="font-display text-2xl text-mint-deep mb-1">自動排班</h2>
        <p className="text-sm text-ink/60 mb-3">
          休假排完後，對空格自動排 A / P（已排與休假不會被覆蓋）。會盡量符合下方規則。
        </p>
        <ul className="mb-4 space-y-1 text-sm text-ink/70 list-disc pl-5">
          {SHIFT_RULES.map((r) => (
            <li key={r.id}>{r.label}</li>
          ))}
        </ul>

        <div className="flex gap-2 mb-4">
          <button
            type="button"
            onClick={() => setAutoMode('name')}
            className={`rounded-full px-4 py-1.5 text-sm border transition ${
              autoMode === 'name'
                ? 'bg-mint text-white border-mint'
                : 'bg-mist border-transparent text-ink/70'
            }`}
          >
            依人名
          </button>
          <button
            type="button"
            onClick={() => setAutoMode('title')}
            className={`rounded-full px-4 py-1.5 text-sm border transition ${
              autoMode === 'title'
                ? 'bg-mint text-white border-mint'
                : 'bg-mist border-transparent text-ink/70'
            }`}
          >
            依職稱
          </button>
        </div>

        {autoMode === 'name' ? (
          <div className="mb-4">
            <div className="flex flex-wrap gap-2 mb-2">
              <button
                type="button"
                onClick={() => setAutoStaff(schedule.staff.map((s) => s.id))}
                className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
              >
                全選
              </button>
              <button
                type="button"
                onClick={() => setAutoStaff([])}
                className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
              >
                清空
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {schedule.staff.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() =>
                    setAutoStaff((prev) =>
                      prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id],
                    )
                  }
                  className={`rounded-full px-3 py-1.5 text-sm border transition ${
                    autoStaff.includes(s.id)
                      ? 'bg-mint text-white border-mint'
                      : 'bg-cloud border-line text-ink/70'
                  }`}
                >
                  {s.name}
                  {groupLabel[s.group] ? (
                    <span className="opacity-70 text-xs ml-1">·{groupLabel[s.group]}</span>
                  ) : null}
                </button>
              ))}
              {schedule.staff.length === 0 && (
                <p className="text-sm text-ink/50">請先在上方新增人員。</p>
              )}
            </div>
          </div>
        ) : (
          <div className="mb-4">
            <div className="flex flex-wrap gap-2 mb-2">
              <button
                type="button"
                onClick={() => setAutoTitles(rowStyles.map((r) => r.id))}
                className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
              >
                全選職稱
              </button>
              <button
                type="button"
                onClick={() => setAutoTitles([])}
                className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
              >
                清空
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {rowStyles.map((r) => {
                const count = schedule.staff.filter((s) => s.group === r.id).length
                const on = autoTitles.includes(r.id)
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() =>
                      setAutoTitles((prev) =>
                        prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id],
                      )
                    }
                    className={`rounded-full px-3 py-1.5 text-sm border transition ${
                      on
                        ? 'bg-mint text-white border-mint'
                        : 'bg-cloud border-line text-ink/70'
                    }`}
                    style={on ? undefined : { backgroundColor: `${r.color}aa` }}
                  >
                    {r.label}
                    <span className="opacity-70 text-xs ml-1">({count})</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <p className="text-xs text-ink/50 mb-4">
          將套用 {autoTargetIds.length} 人
          {autoTargetIds.length > 0 && (
            <>
              ：
              {schedule.staff
                .filter((s) => autoTargetIds.includes(s.id))
                .map((s) => s.name)
                .join('、')}
            </>
          )}
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChange(autoFillShifts(schedule, { onlyStaffIds: autoTargetIds }))}
            disabled={autoTargetIds.length === 0}
            className="rounded-2xl bg-peach px-4 py-3 text-white font-medium hover:brightness-105 disabled:opacity-40"
          >
            依休假自動排班
          </button>
          <button
            type="button"
            onClick={() => onChange(clearWorkKeepLeave(schedule))}
            className="rounded-2xl bg-mist px-4 py-3 font-medium hover:bg-line"
          >
            清除班別（保留休假）
          </button>
        </div>
      </section>

      <section className="rounded-3xl border border-berry/25 bg-peach-soft/40 p-5">
        <h2 className="font-display text-2xl text-berry mb-1">問題排班</h2>
        <p className="text-sm text-ink/60 mb-3">依下列偵測規則檢查目前班表：</p>
        <ul className="mb-4 space-y-1 text-sm text-ink/75 list-disc pl-5">
          {SHIFT_RULES.map((r) => {
            const count = issuesByRule.get(r.id)?.length ?? 0
            return (
              <li key={r.id}>
                {r.label}
                {count > 0 ? (
                  <span className="text-berry ml-1">· {count} 筆不符</span>
                ) : (
                  <span className="text-mint-deep ml-1">· 通過</span>
                )}
              </li>
            )
          })}
        </ul>

        {shiftIssues.length === 0 ? (
          <p className="text-sm text-mint-deep">目前沒有偵測到問題排班。</p>
        ) : (
          <div className="rounded-2xl border border-berry/20 bg-cloud/80 px-4 py-3 max-h-64 overflow-auto">
            <p className="text-xs text-berry font-medium mb-2">
              共 {shiftIssues.length} 筆問題
            </p>
            <ul className="space-y-1.5 text-sm">
              {shiftIssues.map((issue, i) => (
                <li key={`${issue.ruleId}-${issue.day}-${i}`}>
                  <span className="text-berry/90 font-medium">[{issue.ruleLabel}]</span>{' '}
                  {issue.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  )
}
