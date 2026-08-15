import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Hand, Pencil } from 'lucide-react'
import { mergeColors, readableText, SHIFT_COLOR_LABELS } from '../lib/colors'
import { daysInMonth, isWeekend, weekdayLabel } from '../lib/hours'
import {
  DUTY_CODES,
  addStaff,
  eventsToDayMap,
  removeStaff,
  renameStaff,
  reorderStaffAt,
  setCell,
  setDutyDay,
  setEventRange,
  setYearMonth,
  updateStaffGroup,
} from '../lib/planner'
import { getRowStyle, resolveRowStyles } from '../lib/staffGroups'
import type { AppSettings } from '../lib/settings'
import type { BoardMode, DayCell, ScheduleMonth } from '../lib/types'
import { CellEditor } from './CellEditor'
import { ColorPanel } from './ColorPanel'
import { EventEditor } from './EventEditor'
import { ShiftBadge } from './ShiftBadge'

interface Props {
  schedule: ScheduleMonth
  mode: BoardMode
  settings: AppSettings
  onModeChange: (mode: BoardMode) => void
  onChange: (next: ScheduleMonth) => void
}

const INTERACTIVE = 'input, select, button, textarea, a, label, option'
const DRAG_THRESHOLD = 6

type RowDrag = {
  id: string
  startX: number
  startY: number
  moved: boolean
  clickDay?: number
}

type PanDrag = {
  pointerId: number
  startX: number
  startY: number
  scrollLeft: number
  scrollTop: number
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(INTERACTIVE))
}

export function ScheduleBoard({ schedule, mode, settings, onModeChange, onChange }: Props) {
  const dim = daysInMonth(schedule.year, schedule.month)
  const days = useMemo(() => Array.from({ length: dim }, (_, i) => i + 1), [dim])
  const colCount = days.length + 1
  const [panning, setPanning] = useState(false)
  const [edit, setEdit] = useState<{ staffId: string; day: number } | null>(null)
  const [eventEditDay, setEventEditDay] = useState<number | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const dragRef = useRef<RowDrag | null>(null)
  const dropIndexRef = useRef<number | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const panRef = useRef<PanDrag | null>(null)
  const colors = useMemo(() => mergeColors(schedule.colors), [schedule.colors])
  const rowStyles = useMemo(() => resolveRowStyles(schedule), [schedule.rowStyles, schedule.colors])
  const defaultGroup =
    rowStyles.find((s) => s.id === 'fulltime')?.id ?? rowStyles[0]?.id ?? 'fulltime'
  const eventLane = useMemo(() => eventsToDayMap(schedule.events), [schedule.events])
  const browsing = mode === 'browse'

  const editingStaff = edit ? schedule.staff.find((s) => s.id === edit.staffId) : null

  useEffect(() => {
    setEdit(null)
    setEventEditDay(null)
    dragRef.current = null
    dropIndexRef.current = null
    panRef.current = null
    setDragId(null)
    setDropIndex(null)
    setPanning(false)
  }, [mode])

  function switchMode(next: BoardMode) {
    if (next === mode) return
    onModeChange(next)
  }

  function insertAt(index: number) {
    onChange(addStaff(schedule, '未命名', defaultGroup, index))
  }

  function setDrop(next: number) {
    dropIndexRef.current = next
    setDropIndex((prev) => (prev === next ? prev : next))
  }

  function dropIndexFromY(clientY: number): number {
    const rows = document.querySelectorAll<HTMLElement>('[data-staff-row]')
    for (let i = 0; i < rows.length; i++) {
      const rect = rows[i].getBoundingClientRect()
      if (clientY < rect.top + rect.height / 2) return i
    }
    return schedule.staff.length
  }

  function onRowPointerDown(staffId: string, e: ReactPointerEvent<HTMLTableRowElement>) {
    if (browsing || e.button !== 0 || isInteractiveTarget(e.target)) return

    const dayEl = e.target instanceof Element ? e.target.closest('[data-day]') : null
    const dayRaw = dayEl?.getAttribute('data-day')
    const clickDay = dayRaw != null ? Number(dayRaw) : undefined

    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      id: staffId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      clickDay: Number.isFinite(clickDay) ? clickDay : undefined,
    }
    dropIndexRef.current = schedule.staff.findIndex((x) => x.id === staffId)
  }

  function onRowPointerMove(e: ReactPointerEvent<HTMLTableRowElement>) {
    if (browsing) return
    const drag = dragRef.current
    if (!drag) return
    const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY)
    if (!drag.moved && dist < DRAG_THRESHOLD) return
    if (!drag.moved) {
      drag.moved = true
      setDragId(drag.id)
      setDropIndex(dropIndexRef.current)
    }
    setDrop(dropIndexFromY(e.clientY))
  }

  function finishRowPointer(e: ReactPointerEvent<HTMLTableRowElement>) {
    if (browsing) return
    const drag = dragRef.current
    if (!drag) return
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }

    if (!drag.moved && drag.clickDay != null) {
      setEdit({ staffId: drag.id, day: drag.clickDay })
    } else if (drag.moved && dropIndexRef.current != null) {
      onChange(reorderStaffAt(schedule, drag.id, dropIndexRef.current))
    }

    dragRef.current = null
    dropIndexRef.current = null
    setDragId(null)
    setDropIndex(null)
  }

  function onPanPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (!browsing || e.button !== 0) return
    const el = scrollRef.current
    if (!el) return
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    panRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    }
    setPanning(true)
  }

  function onPanPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const pan = panRef.current
    const el = scrollRef.current
    if (!pan || !el || e.pointerId !== pan.pointerId) return
    el.scrollLeft = pan.scrollLeft - (e.clientX - pan.startX)
    el.scrollTop = pan.scrollTop - (e.clientY - pan.startY)
  }

  function finishPanPointer(e: ReactPointerEvent<HTMLDivElement>) {
    const pan = panRef.current
    if (!pan || e.pointerId !== pan.pointerId) return
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
    panRef.current = null
    setPanning(false)
  }

  return (
    <div className="anim-pop space-y-4">
      <div id="schedule-export-root" className="space-y-4 bg-cloud/90 rounded-3xl p-3 md:p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl md:text-3xl text-mint-deep leading-none">
            <span className="no-export no-print inline-flex flex-wrap items-baseline gap-x-1">
              <input
                type="number"
                min={2000}
                max={2100}
                value={schedule.year}
                disabled={browsing}
                onChange={(e) =>
                  onChange(setYearMonth(schedule, Number(e.target.value) || schedule.year, schedule.month))
                }
                className="ym-plain ym-plain-year font-display text-2xl md:text-3xl text-mint-deep text-right disabled:opacity-100"
                title={browsing ? '瀏覽模式' : '點擊編輯年份'}
                aria-label="年份"
              />
              <span>年</span>
              <input
                type="number"
                min={1}
                max={12}
                value={schedule.month}
                disabled={browsing}
                onChange={(e) =>
                  onChange(setYearMonth(schedule, schedule.year, Number(e.target.value) || schedule.month))
                }
                className="ym-plain ym-plain-month font-display text-2xl md:text-3xl text-mint-deep text-center disabled:opacity-100"
                title={browsing ? '瀏覽模式' : '點擊編輯月份'}
                aria-label="月份"
              />
              <span>月 班表</span>
            </span>
            <span className="view-export-only view-export-block export-title">
              {schedule.year}年{schedule.month}月 班表
            </span>
          </h2>
          <p className="text-sm text-ink/60 mt-1">
            {schedule.notes.shiftA} · {schedule.notes.shiftP} · 用餐 {schedule.notes.mealMinutes} 分
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="no-export no-print inline-flex rounded-2xl border border-line bg-mist p-1"
            role="group"
            aria-label="班表模式"
          >
            <button
              type="button"
              onClick={() => switchMode('edit')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                mode === 'edit' ? 'bg-mint text-white shadow-sm' : 'text-ink/65 hover:bg-cloud'
              }`}
            >
              <Pencil size={15} />
              編輯
            </button>
            <button
              type="button"
              onClick={() => switchMode('browse')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                mode === 'browse' ? 'bg-mint text-white shadow-sm' : 'text-ink/65 hover:bg-cloud'
              }`}
            >
              <Hand size={15} />
              瀏覽
            </button>
          </div>
          {browsing ? (
            <div className="no-export no-print rounded-2xl bg-peach-soft px-4 py-2 text-sm text-ink/80 max-w-sm">
              按住表格拖曳可移動畫面
            </div>
          ) : (
            <div className="rounded-2xl bg-peach-soft px-4 py-2 text-sm text-ink/80 max-w-sm">
              {schedule.notes.holidayRule}
            </div>
          )}
        </div>
      </div>

      {!browsing && (
        <div className="no-export no-print">
          <ColorPanel schedule={schedule} onChange={onChange} />
        </div>
      )}

      <div
        ref={scrollRef}
        onPointerDown={onPanPointerDown}
        onPointerMove={onPanPointerMove}
        onPointerUp={finishPanPointer}
        onPointerCancel={finishPanPointer}
        className={`schedule-scroll overflow-auto rounded-3xl border border-line bg-cloud/80 shadow-sm scrollbar-soft print:overflow-visible print:shadow-none touch-none ${
          browsing
            ? panning
              ? 'cursor-grabbing select-none'
              : 'cursor-grab select-none'
            : ''
        }`}
      >
        <table
          className={`min-w-max border-collapse text-sm ${browsing ? 'pointer-events-none' : ''}`}
        >
          <thead>
            <tr>
              <th className="sticky left-0 z-20 bg-mist px-3 py-2 text-left font-medium border-b border-line min-w-28">
                活動
              </th>
              {days.map((d) => (
                <th key={`ev-${d}`} className="px-0.5 py-1 border-b border-line min-w-11">
                  {browsing ? (
                    <div
                      className={`event-export-label w-full min-h-9 rounded-lg px-0.5 py-1 text-[10px] font-medium leading-tight flex items-center justify-center ${
                        eventLane[d] ? 'bg-mint/15 text-mint-deep' : 'text-ink/25'
                      }`}
                    >
                      {eventLane[d] || '·'}
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        title={eventLane[d] ? `活動：${eventLane[d]}（點擊編輯）` : '點擊新增活動'}
                        onClick={() => setEventEditDay(d)}
                        className={`no-export no-print w-full min-h-9 rounded-lg px-0.5 py-1 text-[10px] font-medium leading-tight transition hover:ring-2 hover:ring-mint/40 ${
                          eventLane[d]
                            ? 'bg-mint/15 text-mint-deep'
                            : 'text-ink/25 hover:bg-mist'
                        }`}
                      >
                        {eventLane[d] || '+'}
                      </button>
                      <div
                        className={`event-export-label view-export-only w-full min-h-9 rounded-lg px-0.5 py-1 text-[10px] font-medium leading-tight items-center justify-center ${
                          eventLane[d] ? 'bg-mint/15 text-mint-deep' : 'text-ink/25'
                        }`}
                      >
                        {eventLane[d] || '·'}
                      </div>
                    </>
                  )}
                </th>
              ))}
            </tr>
            <tr>
              <th className="sticky left-0 z-20 bg-cloud px-3 py-2 text-left font-display border-b border-line">
                人員
                <span className="no-export no-print block text-[10px] font-body font-normal text-ink/40 mt-0.5">
                  {browsing ? '瀏覽：拖曳移動畫面' : '列間 ＋ 可插入・可改名'}
                </span>
              </th>
              {days.map((d) => (
                <th
                  key={d}
                  className={`px-1 py-2 text-center border-b border-line ${
                    isWeekend(schedule.year, schedule.month, d) ? 'text-berry' : 'text-ink/70'
                  }`}
                >
                  <div className="font-display text-base leading-none">{d}</div>
                  <div className="text-[11px] mt-0.5">週{weekdayLabel(schedule.year, schedule.month, d)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!browsing && !dragId && (
              <InsertRowLine
                colSpan={colCount}
                emphasize={schedule.staff.length === 0}
                label={schedule.staff.length === 0 ? '新增第一列' : '在最上方插入'}
                onInsert={() => insertAt(0)}
              />
            )}
            {schedule.staff.map((s, rowIndex) => {
              const rowBg = getRowStyle(schedule, s.group).color
              const dragging = dragId === s.id
              const groupValue = rowStyles.some((r) => r.id === s.group) ? s.group : defaultGroup
              const groupLabel =
                rowStyles.find((r) => r.id === groupValue)?.label ?? groupValue
              return (
              <Fragment key={s.id}>
                {!browsing && dragId && dropIndex === rowIndex && (
                  <DropGuideLine colSpan={colCount} />
                )}
                <tr
                  data-staff-row={rowIndex}
                  style={{ backgroundColor: rowBg }}
                  className={`select-none touch-none ${
                    browsing ? '' : 'cursor-grab active:cursor-grabbing'
                  } ${dragging ? 'opacity-40' : ''}`}
                  title={
                    browsing ? '瀏覽模式：拖曳移動畫面' : '按住拖曳可排序；點格子編輯班別'
                  }
                  onPointerDown={(e) => onRowPointerDown(s.id, e)}
                  onPointerMove={onRowPointerMove}
                  onPointerUp={finishRowPointer}
                  onPointerCancel={finishRowPointer}
                >
                  <td
                    className="sticky left-0 z-10 px-2 py-2 font-medium border-b border-line/80 min-w-40"
                    style={{ backgroundColor: rowBg }}
                  >
                    {browsing ? (
                      <div className="flex items-center gap-1.5 px-1 py-1">
                        <span className="export-staff-name min-w-[5.5rem] text-sm font-medium">
                          {s.name}
                        </span>
                        <span className="export-group-label text-[10px] text-ink/55">
                          {groupLabel}
                        </span>
                      </div>
                    ) : (
                      <>
                        <div className="no-export no-print flex items-center gap-1">
                          <input
                            value={s.name}
                            title="點擊改名"
                            onChange={(e) => onChange(renameStaff(schedule, s.id, e.target.value))}
                            onBlur={(e) => {
                              const trimmed = e.target.value.trim()
                              if (!trimmed) onChange(renameStaff(schedule, s.id, '未命名'))
                              else if (trimmed !== s.name)
                                onChange(renameStaff(schedule, s.id, trimmed))
                            }}
                            className="w-[5.5rem] rounded-lg border border-transparent bg-white/55 px-1.5 py-1 text-sm font-medium truncate focus:border-mint/40 focus:bg-white cursor-text"
                          />
                          <select
                            value={groupValue}
                            title="列別"
                            onChange={(e) =>
                              onChange(updateStaffGroup(schedule, s.id, e.target.value))
                            }
                            className="max-w-[4.5rem] rounded-lg border border-black/5 bg-white/50 px-0.5 py-1 text-[10px] cursor-pointer"
                          >
                            {rowStyles.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            title="刪除人員"
                            onClick={() => {
                              if (window.confirm(`確定刪除「${s.name}」？`)) {
                                onChange(removeStaff(schedule, s.id))
                              }
                            }}
                            className="shrink-0 rounded-full h-5 w-5 text-[11px] text-berry/80 hover:bg-white/70 cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                        <div className="view-export-only items-center gap-1.5 px-1 py-1">
                          <span className="export-staff-name min-w-[5.5rem] text-sm font-medium">
                            {s.name}
                          </span>
                          <span className="export-group-label text-[10px] text-ink/55">
                            {groupLabel}
                          </span>
                        </div>
                      </>
                    )}
                  </td>
                  {days.map((d) => {
                    const cell = schedule.cells[s.id]?.[d]
                    return (
                      <td
                        key={`${s.id}-${d}`}
                        data-day={d}
                        className={`border-b border-line/70 p-1 text-center ${
                          isWeekend(schedule.year, schedule.month, d) ? 'bg-white/40' : ''
                        }`}
                        title={browsing ? undefined : '點擊編輯班別・拖曳排序'}
                      >
                        <div
                          className={`w-full min-h-11 rounded-xl flex items-center justify-center pointer-events-none ${
                            browsing ? '' : 'hover:ring-2 hover:ring-mint/40 transition'
                          }`}
                        >
                          <ShiftBadge cell={cell} compact colors={colors} />
                        </div>
                      </td>
                    )
                  })}
                </tr>
                {!browsing && !dragId && (
                  <InsertRowLine
                    colSpan={colCount}
                    label="在此插入一列"
                    onInsert={() => insertAt(rowIndex + 1)}
                  />
                )}
              </Fragment>
            )})}
            {!browsing && dragId && dropIndex === schedule.staff.length && (
              <DropGuideLine colSpan={colCount} />
            )}
            <tr style={{ backgroundColor: colors.duty }}>
              <td
                className="sticky left-0 z-10 px-3 py-2 font-display border-b border-line"
                style={{ backgroundColor: colors.duty, color: readableText(colors.duty) }}
              >
                ★ 值日生
              </td>
              {days.map((d) => {
                const code = schedule.dutyByDay[d] ?? ''
                return (
                  <td key={`duty-${d}`} className="border-b border-line p-1 text-center">
                    {browsing ? (
                      <div
                        className="w-full min-w-10 rounded-lg px-0.5 py-1.5 text-center font-display text-sm"
                        style={{ color: readableText(colors.duty) }}
                      >
                        {code || '·'}
                      </div>
                    ) : (
                      <>
                        <select
                          value={code}
                          title="值日生代號 A–Z（不需對應人名）"
                          onChange={(e) =>
                            onChange(setDutyDay(schedule, d, e.target.value || null))
                          }
                          className="no-export no-print w-full min-w-10 appearance-none rounded-lg bg-white/70 border border-black/10 px-0.5 py-1.5 text-center font-display text-sm cursor-pointer focus:outline-none focus:ring-2 focus:ring-mint/30"
                          style={{ color: readableText(colors.duty) }}
                        >
                          <option value="">·</option>
                          {DUTY_CODES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <div
                          className="view-export-only view-export-block w-full min-w-10 rounded-lg px-0.5 py-1.5 text-center font-display text-sm"
                          style={{ color: readableText(colors.duty) }}
                        >
                          {code || '·'}
                        </div>
                      </>
                    )}
                  </td>
                )
              })}
            </tr>
            <tr className="no-export no-print">
              <td className="sticky left-0 z-10 bg-cloud px-3 py-2 text-left font-display border-b border-line">
                日期
              </td>
              {days.map((d) => (
                <td
                  key={`duty-date-${d}`}
                  className={`border-b border-line px-1 py-2 text-center ${
                    isWeekend(schedule.year, schedule.month, d) ? 'text-berry' : 'text-ink/70'
                  }`}
                >
                  <div className="font-display text-base leading-none">{d}</div>
                  <div className="text-[11px] mt-0.5">
                    週{weekdayLabel(schedule.year, schedule.month, d)}
                  </div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <div className="no-export no-print flex flex-wrap gap-2 text-xs text-ink/60">
        {SHIFT_COLOR_LABELS.map(({ key, label }) => (
          <span
            key={key}
            className="inline-flex items-center gap-1.5 rounded-full bg-cloud/80 px-2.5 py-1 border border-line"
          >
            <span
              className="h-3.5 w-3.5 rounded-full"
              style={{ backgroundColor: colors.shifts[key] }}
            />
            {label}
          </span>
        ))}
        {rowStyles.map((r) => (
          <span
            key={r.id}
            className="inline-flex items-center gap-1.5 rounded-full bg-cloud/80 px-2.5 py-1 border border-line"
          >
            <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: r.color }} />
            {r.label}
          </span>
        ))}
      </div>
      </div>

      {edit && editingStaff && (
        <CellEditor
          staffName={editingStaff.name}
          day={edit.day}
          initial={schedule.cells[edit.staffId]?.[edit.day]}
          settings={settings}
          onClose={() => setEdit(null)}
          onSave={(cell: DayCell) => {
            onChange(setCell(schedule, edit.staffId, edit.day, cell))
            setEdit(null)
          }}
        />
      )}

      {eventEditDay != null && (
        <EventEditor
          day={eventEditDay}
          maxDay={dim}
          initialLabel={eventLane[eventEditDay] ?? ''}
          onClose={() => setEventEditDay(null)}
          onSave={(label, endDay) => {
            onChange(setEventRange(schedule, eventEditDay, endDay, label))
            setEventEditDay(null)
          }}
        />
      )}
    </div>
  )
}

function DropGuideLine({ colSpan }: { colSpan: number }) {
  return (
    <tr className="pointer-events-none">
      <td colSpan={colSpan} className="p-0 border-0 h-0 relative">
        <div className="absolute left-2 right-2 -top-px z-30 flex items-center gap-1">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-mint shadow-[0_0_0_3px_rgba(63,173,140,0.25)]" />
          <span className="h-[3px] flex-1 rounded-full bg-mint shadow-[0_0_8px_rgba(63,173,140,0.55)]" />
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-mint shadow-[0_0_0_3px_rgba(63,173,140,0.25)]" />
        </div>
      </td>
    </tr>
  )
}

/** 列與列之間的加號線：滑鼠移入才顯示，點 ＋ 插入人員列 */
function InsertRowLine({
  colSpan,
  onInsert,
  label,
  emphasize = false,
}: {
  colSpan: number
  onInsert: () => void
  label: string
  emphasize?: boolean
}) {
  return (
    <tr className="group/insert no-export no-print">
      <td
        colSpan={colSpan}
        className={`p-0 border-0 relative bg-transparent ${emphasize ? 'h-8' : 'h-3'}`}
      >
        <div className="absolute left-2 right-2 top-1/2 z-20 -translate-y-1/2 flex items-center gap-1.5 opacity-0 transition-opacity duration-150 group-hover/insert:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            title={label}
            aria-label={label}
            onClick={onInsert}
            className="shrink-0 flex h-5 w-5 items-center justify-center rounded-full bg-mint text-white text-sm leading-none font-medium shadow-sm hover:brightness-110"
          >
            +
          </button>
          <span className="h-[2px] flex-1 rounded-full bg-mint/70" />
          {emphasize && (
            <span className="text-xs text-mint-deep whitespace-nowrap pr-1">{label}</span>
          )}
        </div>
      </td>
    </tr>
  )
}
