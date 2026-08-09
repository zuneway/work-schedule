import { useEffect, useMemo, useState } from 'react'
import {
  autoFillLeave,
  autoFillShifts,
  checkHolidayOverlap,
  checkShiftRules,
  clearStaffLeave,
  clearWorkKeepLeave,
  markDaysOff,
} from '../lib/planner'
import { daysInMonth, isWeekend, weekdayLabel } from '../lib/hours'
import {
  addShiftRule,
  buildShiftRuleLabel,
  createShiftRule,
  removeShiftRule,
  resolveShiftRules,
  updateShiftRule,
} from '../lib/shiftRules'
import { resolveRowStyles } from '../lib/staffGroups'
import type { ScheduleMonth, ShiftRule, ShiftRuleOp, ShiftRuleShift } from '../lib/types'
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
  const [selectedStaff, setSelectedStaff] = useState<string[]>([])
  const [selectedDays, setSelectedDays] = useState<number[]>([])
  const [overlapGroups, setOverlapGroups] = useState<string[]>([])
  const [minOverlap, setMinOverlap] = useState(2)
  const [autoMode, setAutoMode] = useState<'name' | 'title'>('name')
  const [autoStaff, setAutoStaff] = useState<string[]>([])
  const [autoTitles, setAutoTitles] = useState<string[]>([])
  const [leaveMode, setLeaveMode] = useState<'name' | 'title'>('name')
  const [leaveStaff, setLeaveStaff] = useState<string[]>([])
  const [leaveTitles, setLeaveTitles] = useState<string[]>([])
  const [leaveDaysPerPerson, setLeaveDaysPerPerson] = useState(8)
  const [leavePreferWeekend, setLeavePreferWeekend] = useState(true)
  const [leaveResultMsg, setLeaveResultMsg] = useState<string | null>(null)
  const [clearLeaveStaff, setClearLeaveStaff] = useState<string[]>([])
  const [clearLeaveMsg, setClearLeaveMsg] = useState<string | null>(null)

  const overlaps = useMemo(
    () =>
      checkHolidayOverlap(schedule, {
        groupIds: overlapGroups,
        minCount: minOverlap,
      }),
    [schedule, overlapGroups, minOverlap],
  )
  const shiftRules = useMemo(() => resolveShiftRules(schedule), [schedule.shiftRules])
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

  const [draftOp, setDraftOp] = useState<ShiftRuleOp>('min')
  const [draftShift, setDraftShift] = useState<ShiftRuleShift>('A')
  const [draftCount, setDraftCount] = useState(1)
  const [draftScope, setDraftScope] = useState<ShiftRule['scope']>('all')

  function patchRule(id: string, patch: Partial<Omit<ShiftRule, 'id'>>) {
    onChange(updateShiftRule(schedule, id, patch))
  }

  function handleAddRule() {
    const draft = createShiftRule(
      { op: draftOp, shift: draftShift, count: draftCount, scope: draftScope },
      rowStyles,
    )
    onChange(addShiftRule(schedule, draft))
  }

  const staffIdsKey = schedule.staff.map((s) => s.id).join('|')
  const rowStyleIdsKey = rowStyles.map((r) => r.id).join('|')

  // 人員／職稱異動時只清掉失效選項，不自動勾選
  useEffect(() => {
    const ids = new Set(staffIdsKey ? staffIdsKey.split('|') : [])
    setSelectedStaff((prev) => prev.filter((id) => ids.has(id)))
    setAutoStaff((prev) => prev.filter((id) => ids.has(id)))
    setLeaveStaff((prev) => prev.filter((id) => ids.has(id)))
    setClearLeaveStaff((prev) => prev.filter((id) => ids.has(id)))
  }, [staffIdsKey])

  useEffect(() => {
    const idSet = new Set(rowStyleIdsKey ? rowStyleIdsKey.split('|') : [])
    setOverlapGroups((prev) => prev.filter((id) => idSet.has(id)))
    setAutoTitles((prev) => prev.filter((id) => idSet.has(id)))
    setLeaveTitles((prev) => prev.filter((id) => idSet.has(id)))
  }, [rowStyleIdsKey])

  const autoTargetIds = useMemo(() => {
    if (autoMode === 'name') return autoStaff
    const titles = new Set(autoTitles)
    return schedule.staff.filter((s) => titles.has(s.group)).map((s) => s.id)
  }, [autoMode, autoStaff, autoTitles, schedule.staff])

  const leaveTargetIds = useMemo(() => {
    if (leaveMode === 'name') return leaveStaff
    const titles = new Set(leaveTitles)
    return schedule.staff.filter((s) => titles.has(s.group)).map((s) => s.id)
  }, [leaveMode, leaveStaff, leaveTitles, schedule.staff])

  function toggleStaff(id: string) {
    setSelectedStaff((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  function toggleDay(day: number) {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    )
  }

  function clearLeaveSelections() {
    setSelectedStaff([])
    setSelectedDays([])
  }

  function clearAutoSelections() {
    setAutoStaff([])
    setAutoTitles([])
  }

  function clearAutoLeaveSelections() {
    setLeaveStaff([])
    setLeaveTitles([])
  }

  function applyLeave() {
    if (selectedStaff.length === 0 || selectedDays.length === 0) return
    onChange(markDaysOff(schedule, selectedStaff, selectedDays))
    clearLeaveSelections()
  }

  function applyAutoFill() {
    if (autoTargetIds.length === 0) return
    onChange(autoFillShifts(schedule, { onlyStaffIds: autoTargetIds }))
    clearAutoSelections()
  }

  function applyClearWork() {
    onChange(clearWorkKeepLeave(schedule))
    clearAutoSelections()
  }

  function applyAutoLeave() {
    if (leaveTargetIds.length === 0) return
    const { schedule: next, added, issues } = autoFillLeave(schedule, {
      onlyStaffIds: leaveTargetIds,
      daysPerPerson: leaveDaysPerPerson,
      preferWeekend: leavePreferWeekend,
    })
    onChange(next)
    clearAutoLeaveSelections()
    if (issues.length === 0) {
      setLeaveResultMsg(added > 0 ? `已新增 ${added} 天休假，可到「班表」查看` : '沒有變更')
    } else {
      const head =
        added > 0 ? `已新增 ${added} 天休假，但部分未排滿：` : '未能排滿休假，原因：'
      setLeaveResultMsg(`${head}\n${issues.map((x, i) => `${i + 1}. ${x}`).join('\n')}`)
    }
  }

  function applyClearStaffLeave() {
    if (clearLeaveStaff.length === 0) return
    const names = schedule.staff
      .filter((s) => clearLeaveStaff.includes(s.id))
      .map((s) => s.name)
    if (!window.confirm(`確定清空「${names.join('、')}」的所有休假？`)) return
    onChange(clearStaffLeave(schedule, clearLeaveStaff))
    setClearLeaveStaff([])
    setClearLeaveMsg(`已清空 ${names.length} 人的休假`)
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
        <h2 className="font-display text-2xl text-mint-deep mb-1">自動排班規則</h2>
        <p className="text-sm text-ink/60 mb-3">
          可自行增加／刪除規則；自動排班與下方「問題排班」偵測都會套用目前啟用的規則。
        </p>

        <div className="space-y-2 mb-4">
          {shiftRules.map((r) => {
            const issueCount = issuesByRule.get(r.id)?.length ?? 0
            return (
              <div
                key={r.id}
                className={`rounded-2xl border px-3 py-2.5 ${
                  r.enabled ? 'border-line bg-mist/50' : 'border-line/60 bg-mist/20 opacity-70'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-ink/60 shrink-0">
                    <input
                      type="checkbox"
                      checked={r.enabled}
                      onChange={(e) => patchRule(r.id, { enabled: e.target.checked })}
                      className="rounded border-line"
                    />
                    啟用
                  </label>
                  <input
                    value={r.label}
                    onChange={(e) => patchRule(r.id, { label: e.target.value })}
                    className="min-w-[10rem] flex-1 rounded-lg border border-transparent bg-cloud/80 px-2 py-1 text-sm font-medium focus:border-mint/40"
                  />
                  <button
                    type="button"
                    title="刪除規則"
                    onClick={() => {
                      if (window.confirm(`刪除規則「${r.label}」？`)) {
                        onChange(removeShiftRule(schedule, r.id))
                      }
                    }}
                    className="rounded-full h-7 w-7 text-sm text-berry/80 hover:bg-white/80"
                  >
                    ×
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                  <select
                    value={r.op}
                    onChange={(e) => {
                      const op = e.target.value as ShiftRuleOp
                      const next = { ...r, op }
                      patchRule(r.id, {
                        op,
                        label: buildShiftRuleLabel(next, rowStyles),
                      })
                    }}
                    className="rounded-lg border border-line bg-cloud px-2 py-1"
                  >
                    <option value="min">至少</option>
                    <option value="max">最多</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={r.count}
                    onChange={(e) => {
                      const count = Math.max(0, Number(e.target.value) || 0)
                      const next = { ...r, count }
                      patchRule(r.id, {
                        count,
                        label: buildShiftRuleLabel(next, rowStyles),
                      })
                    }}
                    className="w-14 rounded-lg border border-line bg-cloud px-2 py-1 text-center"
                  />
                  <span>人</span>
                  <select
                    value={r.shift}
                    onChange={(e) => {
                      const shift = e.target.value as ShiftRuleShift
                      const next = { ...r, shift }
                      patchRule(r.id, {
                        shift,
                        label: buildShiftRuleLabel(next, rowStyles),
                      })
                    }}
                    className="rounded-lg border border-line bg-cloud px-2 py-1"
                  >
                    <option value="A">A 班</option>
                    <option value="P">P 班</option>
                    <option value="OFF">休假</option>
                  </select>
                  <select
                    value={r.scope}
                    onChange={(e) => {
                      const scope = e.target.value as ShiftRule['scope']
                      const next = { ...r, scope }
                      patchRule(r.id, {
                        scope,
                        label: buildShiftRuleLabel(next, rowStyles),
                      })
                    }}
                    className="rounded-lg border border-line bg-cloud px-2 py-1"
                  >
                    <option value="all">全員</option>
                    <option value="intern">實習生</option>
                    {rowStyles.map((rs) => (
                      <option key={rs.id} value={rs.id}>
                        {rs.label}
                      </option>
                    ))}
                  </select>
                  {r.enabled ? (
                    issueCount > 0 ? (
                      <span className="text-berry ml-auto">偵測 {issueCount} 筆不符</span>
                    ) : (
                      <span className="text-mint-deep ml-auto">偵測通過</span>
                    )
                  ) : (
                    <span className="text-ink/40 ml-auto">未啟用</span>
                  )}
                </div>
              </div>
            )
          })}
          {shiftRules.length === 0 && (
            <p className="text-sm text-ink/50">尚無規則，請下方新增。</p>
          )}
        </div>

        <div className="rounded-2xl border border-mint/25 bg-foam/70 p-3 mb-5">
          <p className="text-xs font-medium text-ink/70 mb-2">新增規則</p>
          <div className="flex flex-wrap items-center gap-1.5 text-xs mb-2">
            <select
              value={draftOp}
              onChange={(e) => setDraftOp(e.target.value as ShiftRuleOp)}
              className="rounded-lg border border-line bg-cloud px-2 py-1.5"
            >
              <option value="min">至少</option>
              <option value="max">最多</option>
            </select>
            <input
              type="number"
              min={0}
              max={99}
              value={draftCount}
              onChange={(e) => setDraftCount(Math.max(0, Number(e.target.value) || 0))}
              className="w-14 rounded-lg border border-line bg-cloud px-2 py-1.5 text-center"
            />
            <span>人</span>
            <select
              value={draftShift}
              onChange={(e) => setDraftShift(e.target.value as ShiftRuleShift)}
              className="rounded-lg border border-line bg-cloud px-2 py-1.5"
            >
              <option value="A">A 班</option>
              <option value="P">P 班</option>
              <option value="OFF">休假</option>
            </select>
            <select
              value={draftScope}
              onChange={(e) => setDraftScope(e.target.value as ShiftRule['scope'])}
              className="rounded-lg border border-line bg-cloud px-2 py-1.5"
            >
              <option value="all">全員</option>
              <option value="intern">實習生</option>
              {rowStyles.map((rs) => (
                <option key={rs.id} value={rs.id}>
                  {rs.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddRule}
              className="rounded-full bg-mint px-3 py-1.5 text-white hover:brightness-105"
            >
              ＋ 新增
            </button>
          </div>
          <p className="text-[11px] text-ink/45">
            預覽：
            {buildShiftRuleLabel(
              { op: draftOp, shift: draftShift, count: draftCount, scope: draftScope },
              rowStyles,
            )}
          </p>
        </div>

        <h3 className="font-display text-lg text-mint-deep mb-2">執行自動排班</h3>
        <p className="text-sm text-ink/60 mb-3">
          休假排完後，對空格自動排 A / P（已排與休假不會被覆蓋）。
        </p>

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
            onClick={applyAutoFill}
            disabled={autoTargetIds.length === 0}
            className="rounded-2xl bg-peach px-4 py-3 text-white font-medium hover:brightness-105 disabled:opacity-40"
          >
            依休假自動排班
          </button>
          <button
            type="button"
            onClick={applyClearWork}
            className="rounded-2xl bg-mist px-4 py-3 font-medium hover:bg-line"
          >
            清除班別（保留休假）
          </button>
        </div>
      </section>

      <section className="rounded-3xl border border-berry/25 bg-peach-soft/40 p-5">
        <h2 className="font-display text-2xl text-berry mb-1">問題排班</h2>
        <p className="text-sm text-ink/60 mb-3">
          依上方「自動排班規則」中已啟用的項目偵測（新增／刪除／關閉會立刻反映）：
        </p>
        <ul className="mb-4 space-y-1 text-sm text-ink/75 list-disc pl-5">
          {shiftRules.filter((r) => r.enabled).map((r) => {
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
          {shiftRules.filter((r) => r.enabled).length === 0 && (
            <li className="list-none text-ink/50 -ml-5">目前沒有啟用的偵測規則。</li>
          )}
        </ul>

        {shiftRules.filter((r) => r.enabled).length === 0 ? (
          <p className="text-sm text-ink/50">請先在上方啟用或新增規則。</p>
        ) : shiftIssues.length === 0 ? (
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

      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <h2 className="font-display text-2xl text-mint-deep mb-1">清空休假</h2>
        <p className="text-sm text-ink/60 mb-3">
          選擇人員後，清除其本月所有「休」（不影響 A／P／★）。套用後選項會清空。
        </p>
        <div className="flex flex-wrap gap-2 mb-2">
          <button
            type="button"
            onClick={() => setClearLeaveStaff(schedule.staff.map((s) => s.id))}
            className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
          >
            全選
          </button>
          <button
            type="button"
            onClick={() => setClearLeaveStaff([])}
            className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
          >
            清空
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mb-4">
          {schedule.staff.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() =>
                setClearLeaveStaff((prev) =>
                  prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id],
                )
              }
              className={`rounded-full px-3 py-1.5 text-sm border transition ${
                clearLeaveStaff.includes(s.id)
                  ? 'bg-berry text-white border-berry'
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
        <button
          type="button"
          disabled={clearLeaveStaff.length === 0}
          onClick={applyClearStaffLeave}
          className="w-full rounded-2xl bg-mist px-4 py-3 font-medium hover:bg-line disabled:opacity-40"
        >
          清空選定人員休假
        </button>
        {clearLeaveMsg && (
          <p className="mt-3 text-sm text-mint-deep">{clearLeaveMsg}</p>
        )}
      </section>

      <section className="rounded-3xl border border-peach/35 bg-cloud/85 p-5">
        <h2 className="font-display text-2xl text-peach mb-1">自動排休假</h2>
        <p className="text-sm text-ink/60 mb-3">
          每人每個禮拜至少一天假，再補足目標天數。只填空格；A／P／★ 不改。同日上限不放寬，排不滿會顯示原因。套用後選項清空。
        </p>

        <div className="flex flex-wrap gap-3 mb-4 text-sm">
          <label className="inline-flex items-center gap-1.5">
            每人
            <input
              type="number"
              min={0}
              max={31}
              value={leaveDaysPerPerson}
              onChange={(e) =>
                setLeaveDaysPerPerson(Math.max(0, Math.min(31, Number(e.target.value) || 0)))
              }
              className="w-14 rounded-lg border border-line bg-mist px-2 py-1 text-center"
            />
            天休假
          </label>
          <label className="inline-flex items-center gap-1.5 text-ink/70">
            <input
              type="checkbox"
              checked={leavePreferWeekend}
              onChange={(e) => setLeavePreferWeekend(e.target.checked)}
              className="rounded border-line"
            />
            優先週末
          </label>
        </div>

        <div className="flex gap-2 mb-4">
          <button
            type="button"
            onClick={() => setLeaveMode('name')}
            className={`rounded-full px-4 py-1.5 text-sm border transition ${
              leaveMode === 'name'
                ? 'bg-peach text-white border-peach'
                : 'bg-mist border-transparent text-ink/70'
            }`}
          >
            依人名
          </button>
          <button
            type="button"
            onClick={() => setLeaveMode('title')}
            className={`rounded-full px-4 py-1.5 text-sm border transition ${
              leaveMode === 'title'
                ? 'bg-peach text-white border-peach'
                : 'bg-mist border-transparent text-ink/70'
            }`}
          >
            依職稱
          </button>
        </div>

        {leaveMode === 'name' ? (
          <div className="mb-4">
            <div className="flex flex-wrap gap-2 mb-2">
              <button
                type="button"
                onClick={() => setLeaveStaff(schedule.staff.map((s) => s.id))}
                className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
              >
                全選
              </button>
              <button
                type="button"
                onClick={() => setLeaveStaff([])}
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
                    setLeaveStaff((prev) =>
                      prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id],
                    )
                  }
                  className={`rounded-full px-3 py-1.5 text-sm border transition ${
                    leaveStaff.includes(s.id)
                      ? 'bg-peach text-white border-peach'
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
                onClick={() => setLeaveTitles(rowStyles.map((r) => r.id))}
                className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
              >
                全選職稱
              </button>
              <button
                type="button"
                onClick={() => setLeaveTitles([])}
                className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
              >
                清空
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {rowStyles.map((r) => {
                const count = schedule.staff.filter((s) => s.group === r.id).length
                const on = leaveTitles.includes(r.id)
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() =>
                      setLeaveTitles((prev) =>
                        prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id],
                      )
                    }
                    className={`rounded-full px-3 py-1.5 text-sm border transition ${
                      on
                        ? 'bg-peach text-white border-peach'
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
          將套用 {leaveTargetIds.length} 人
          {leaveTargetIds.length > 0 && (
            <>
              ：
              {schedule.staff
                .filter((s) => leaveTargetIds.includes(s.id))
                .map((s) => s.name)
                .join('、')}
            </>
          )}
        </p>

        <button
          type="button"
          onClick={applyAutoLeave}
          disabled={leaveTargetIds.length === 0 || leaveDaysPerPerson <= 0}
          className="w-full rounded-2xl bg-peach px-4 py-3 text-white font-medium hover:brightness-105 disabled:opacity-40"
        >
          自動排休假
        </button>
        {leaveResultMsg && (
          <div
            className={`mt-3 rounded-2xl border px-3 py-2 text-sm whitespace-pre-wrap ${
              leaveResultMsg.includes('原因') || leaveResultMsg.includes('未排滿')
                ? 'border-berry/25 bg-peach-soft/50 text-berry'
                : 'border-mint/25 bg-foam text-mint-deep'
            }`}
          >
            {leaveResultMsg}
          </div>
        )}
      </section>
    </div>
  )
}
