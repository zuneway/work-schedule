import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'
import { flushSync } from 'react-dom'
import { Download, Droplets, Plus, Printer, RotateCcw } from 'lucide-react'
import {
  RED_LINE_TOP,
  clampZoneGeom,
  createCleaningZone,
  loadCleaningConfig,
  resetCleaningConfig,
  roomForTop,
  saveCleaningConfig,
  staffColor,
  type CleaningConfig,
  type CleaningZone,
} from '../lib/cleaning'
import {
  buildCleaningExportPng,
  exportCleaningMapPng,
  printCleaningMap,
} from '../lib/exportCleaning'
import type { ScheduleMonth, StaffMember } from '../lib/types'
import { PrintPreviewModal } from './PrintPreviewModal'

interface Props {
  schedule: ScheduleMonth
  onToast?: (msg: string) => void
}

const EDGE_PX = 10

type HitKind =
  | 'move'
  | 'n'
  | 's'
  | 'e'
  | 'w'
  | 'nw'
  | 'ne'
  | 'sw'
  | 'se'

type DragState = {
  kind: HitKind
  pointerId: number
  startClientX: number
  startClientY: number
  orig: Pick<CleaningZone, 'left' | 'top' | 'width' | 'height'>
  aspect: number
}

function hitTest(clientX: number, clientY: number, el: HTMLElement): HitKind {
  const r = el.getBoundingClientRect()
  const x = clientX - r.left
  const y = clientY - r.top
  const edge = Math.min(EDGE_PX, Math.max(4, Math.min(r.width, r.height) * 0.22))
  const nearL = x <= edge
  const nearR = x >= r.width - edge
  const nearT = y <= edge
  const nearB = y >= r.height - edge
  if (nearT && nearL) return 'nw'
  if (nearT && nearR) return 'ne'
  if (nearB && nearL) return 'sw'
  if (nearB && nearR) return 'se'
  if (nearT) return 'n'
  if (nearB) return 's'
  if (nearL) return 'w'
  if (nearR) return 'e'
  return 'move'
}

function cursorForHit(kind: HitKind): string {
  switch (kind) {
    case 'n':
    case 's':
      return 'ns-resize'
    case 'e':
    case 'w':
      return 'ew-resize'
    case 'nw':
    case 'se':
      return 'nwse-resize'
    case 'ne':
    case 'sw':
      return 'nesw-resize'
    default:
      return 'move'
  }
}

function applyDrag(
  kind: HitKind,
  orig: DragState['orig'],
  aspect: number,
  dxPct: number,
  dyPct: number,
): Pick<CleaningZone, 'left' | 'top' | 'width' | 'height'> {
  if (kind === 'move') {
    return clampZoneGeom(orig.left + dxPct, orig.top + dyPct, orig.width, orig.height)
  }

  if (kind === 'e' || kind === 'w' || kind === 'n' || kind === 's') {
    let { left, top, width, height } = orig
    if (kind === 'e') width = orig.width + dxPct
    if (kind === 'w') {
      width = orig.width - dxPct
      left = orig.left + dxPct
    }
    if (kind === 's') height = orig.height + dyPct
    if (kind === 'n') {
      height = orig.height - dyPct
      top = orig.top + dyPct
    }
    return clampZoneGeom(left, top, width, height)
  }

  // 四角等比例：以對角為錨點
  let dW = 0
  let dH = 0
  if (kind === 'se') {
    dW = dxPct
    dH = dyPct
  } else if (kind === 'sw') {
    dW = -dxPct
    dH = dyPct
  } else if (kind === 'ne') {
    dW = dxPct
    dH = -dyPct
  } else {
    dW = -dxPct
    dH = -dyPct
  }

  const scaleW = (orig.width + dW) / Math.max(0.01, orig.width)
  const scaleH = (orig.height + dH) / Math.max(0.01, orig.height)
  const scale = Math.abs(scaleW - 1) >= Math.abs(scaleH - 1) ? scaleW : scaleH
  const width = Math.max(3, orig.width * scale)
  const height = width / aspect

  let left = orig.left
  let top = orig.top
  if (kind === 'sw' || kind === 'nw') left = orig.left + orig.width - width
  if (kind === 'ne' || kind === 'nw') top = orig.top + orig.height - height
  return clampZoneGeom(left, top, width, height)
}

export function CleaningPanel({ schedule, onToast }: Props) {
  const [config, setConfig] = useState<CleaningConfig>(() => loadCleaningConfig())
  const [busy, setBusy] = useState<'export' | 'print' | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [printPreviewUrl, setPrintPreviewUrl] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const mapRef = useRef<HTMLDivElement>(null)
  const addMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    saveCleaningConfig(config)
  }, [config])

  useEffect(() => {
    if (!addMenuOpen) return
    function onDocDown(e: MouseEvent) {
      if (!addMenuRef.current?.contains(e.target as Node)) setAddMenuOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setAddMenuOpen(false)
    }
    document.addEventListener('mousedown', onDocDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [addMenuOpen])

  const staffIndex = useMemo(
    () => Object.fromEntries(schedule.staff.map((s, i) => [s.id, i])),
    [schedule.staff],
  )
  const staffById = useMemo(
    () => new Map(schedule.staff.map((s) => [s.id, s])),
    [schedule.staff],
  )

  function patchZone(id: string, patch: Partial<CleaningZone>) {
    setConfig((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => {
        if (z.id !== id) return z
        const next = { ...z, ...patch }
        const geom = clampZoneGeom(next.left, next.top, next.width, next.height)
        return {
          ...next,
          ...geom,
          room: roomForTop(geom.top, geom.height),
        }
      }),
    }))
  }

  function renameZone(id: string, name: string) {
    setConfig((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => (z.id === id ? { ...z, name } : z)),
    }))
  }

  function setAssignee(zoneId: string, staffId: string) {
    const zone = config.zones.find((z) => z.id === zoneId)
    if (zone?.assignable === false) return
    setConfig((prev) => {
      const next = { ...prev.assignments }
      if (!staffId) delete next[zoneId]
      else next[zoneId] = staffId
      return { ...prev, assignments: next }
    })
  }

  function deleteZone(id: string) {
    const zone = config.zones.find((z) => z.id === id)
    if (!zone) return
    if (!window.confirm(`刪除區塊「${zone.name}」？`)) return
    setConfig((prev) => {
      const assignments = { ...prev.assignments }
      delete assignments[id]
      return {
        zones: prev.zones.filter((z) => z.id !== id),
        assignments,
      }
    })
    setActiveId((cur) => (cur === id ? null : cur))
    onToast?.('已刪除區塊')
  }

  function addZone(shape?: 'circle') {
    const stagger = (config.zones.length % 6) * 2.5
    const zone = createCleaningZone({
      name: shape === 'circle' ? '新圓區' : '新區塊',
      left: 36 + stagger,
      top: 16 + stagger,
      width: shape === 'circle' ? 14 : 14,
      height: shape === 'circle' ? 12 : 8,
      shape,
    })
    setConfig((prev) => ({ ...prev, zones: [...prev.zones, zone] }))
    setActiveId(zone.id)
    onToast?.(shape === 'circle' ? '已新增圓形區塊' : '已新增區塊')
  }

  async function withCapture<T>(_kind: 'export' | 'print', run: () => Promise<T>): Promise<T> {
    flushSync(() => setCapturing(true))
    try {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      return await run()
    } finally {
      flushSync(() => setCapturing(false))
    }
  }

  async function handleExport() {
    if (busy) return
    setBusy('export')
    try {
      await withCapture('export', () => exportCleaningMapPng(mapRef.current))
      onToast?.('已下載清潔區域圖')
    } catch (e) {
      console.error('[cleaning export]', e)
      onToast?.(e instanceof Error ? e.message : '匯出失敗')
    } finally {
      setBusy(null)
    }
  }

  async function openPrintPreview() {
    if (busy) return
    setBusy('print')
    try {
      const url = await withCapture('print', () => buildCleaningExportPng(mapRef.current))
      setPrintPreviewUrl(url)
      onToast?.('已產生列印預覽')
    } catch (e) {
      console.error('[cleaning print preview]', e)
      onToast?.(e instanceof Error ? e.message : '預覽失敗')
    } finally {
      setBusy(null)
    }
  }

  async function confirmPrint() {
    if (!printPreviewUrl || busy) return
    setBusy('print')
    try {
      await printCleaningMap(printPreviewUrl)
      onToast?.('已開啟列印視窗')
    } catch (e) {
      console.error('[cleaning print]', e)
      onToast?.(e instanceof Error ? e.message : '列印失敗')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="anim-pop space-y-4 max-w-4xl">
      <section className="no-print rounded-3xl border border-line bg-cloud/85 px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl md:text-3xl text-mint-deep flex items-center gap-2">
              <Droplets size={26} />
              清潔分配
            </h2>
            <p className="text-sm text-ink/60 mt-1">
              可新增區塊；拖動移動，四邊改長寬、四角等比例縮放，× 刪除。匯出圖不含操作鈕。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div ref={addMenuRef} className="relative">
              <button
                type="button"
                disabled={Boolean(busy) || schedule.staff.length === 0}
                onClick={() => setAddMenuOpen((o) => !o)}
                aria-expanded={addMenuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 rounded-full border border-mint/40 bg-mint/10 px-3 py-1.5 text-xs text-mint-deep disabled:opacity-40"
              >
                <Plus size={14} />
                新增區塊
              </button>
              {addMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-40 mt-1 min-w-[8.5rem] overflow-hidden rounded-xl border border-line bg-cloud py-1 shadow-md"
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-3 py-2 text-left text-xs hover:bg-mist"
                    onClick={() => {
                      setAddMenuOpen(false)
                      addZone()
                    }}
                  >
                    方形區塊
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-3 py-2 text-left text-xs hover:bg-mist"
                    onClick={() => {
                      setAddMenuOpen(false)
                      addZone('circle')
                    }}
                  >
                    圓形區塊
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={Boolean(busy) || schedule.staff.length === 0}
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1.5 rounded-full bg-mint px-3 py-1.5 text-xs text-white disabled:opacity-40"
            >
              <Download size={14} />
              {busy === 'export' ? '匯出中…' : '下載 .png'}
            </button>
            <button
              type="button"
              disabled={Boolean(busy) || schedule.staff.length === 0}
              onClick={() => void openPrintPreview()}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-cloud px-3 py-1.5 text-xs disabled:opacity-40"
            >
              <Printer size={14} />
              {busy === 'print' && !printPreviewUrl ? '產生預覽…' : '先預覽再列印'}
            </button>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => {
                if (!window.confirm('恢復預設區塊位置／名稱並清空分配？')) return
                setConfig(resetCleaningConfig())
                setActiveId(null)
              }}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-cloud px-3 py-1.5 text-xs disabled:opacity-40"
            >
              <RotateCcw size={12} />
              恢復預設
            </button>
          </div>
        </div>
      </section>

      {schedule.staff.length === 0 ? (
        <p className="text-sm text-ink/50">請先在班表新增人員。</p>
      ) : (
        <section className="rounded-3xl border-2 border-ink/30 bg-[#f3efe8] p-3 md:p-5 shadow-sm overflow-x-auto">
          <div
            ref={mapRef}
            id="cleaning-export-root"
            className="relative mx-auto w-full max-w-[720px] border-2 border-ink/80 bg-[#faf8f4] select-none"
            style={{ aspectRatio: '3 / 4' }}
            onPointerDown={() => setActiveId(null)}
          >
            <span className="absolute left-2 top-1 z-30 rounded bg-mint px-2 py-0.5 text-[11px] font-medium text-white pointer-events-none">
              A 間
            </span>
            <span
              className="absolute left-2 z-30 rounded bg-peach px-2 py-0.5 text-[11px] font-medium text-white pointer-events-none"
              style={{ top: `${RED_LINE_TOP + 1}%` }}
            >
              B 間
            </span>

            <div
              className="absolute left-0 right-0 z-20 pointer-events-none"
              style={{ top: `${RED_LINE_TOP}%` }}
            >
              <div className="h-[3px] w-full bg-berry shadow-sm" />
            </div>

            <div
              className="absolute z-0 border border-dashed border-ink/15 rounded-sm pointer-events-none"
              style={{ left: '70%', top: '18%', width: '22%', height: '16%' }}
              aria-hidden
            />

            {config.zones.map((zone) => (
              <ZoneCell
                key={zone.id}
                zone={zone}
                staff={schedule.staff}
                staffById={staffById}
                staffIndex={staffIndex}
                assignee={config.assignments[zone.id]}
                capturing={capturing}
                active={activeId === zone.id}
                mapRef={mapRef}
                onActivate={() => setActiveId(zone.id)}
                onRename={renameZone}
                onAssign={setAssignee}
                onGeometry={(id, geom) => patchZone(id, geom)}
                onDelete={deleteZone}
              />
            ))}
          </div>
        </section>
      )}

      <PrintPreviewModal
        open={Boolean(printPreviewUrl)}
        imageUrl={printPreviewUrl}
        imageAlt="清潔區域圖預覽"
        title="清潔區域圖預覽"
        hint="確認內容後會開列印視窗（A4 直式）。Win11 可在 App 預覽先看清楚。"
        busy={busy === 'print'}
        onClose={() => setPrintPreviewUrl(null)}
        onConfirm={() => void confirmPrint()}
      />
    </div>
  )
}

function ZoneCell({
  zone,
  staff,
  staffById,
  staffIndex,
  assignee,
  capturing,
  active,
  mapRef,
  onActivate,
  onRename,
  onAssign,
  onGeometry,
  onDelete,
}: {
  zone: CleaningZone
  staff: StaffMember[]
  staffById: Map<string, StaffMember>
  staffIndex: Record<string, number>
  assignee?: string
  capturing: boolean
  active: boolean
  mapRef: RefObject<HTMLDivElement | null>
  onActivate: () => void
  onRename: (id: string, name: string) => void
  onAssign: (id: string, staffId: string) => void
  onGeometry: (
    id: string,
    geom: Pick<CleaningZone, 'left' | 'top' | 'width' | 'height'>,
  ) => void
  onDelete: (id: string) => void
}) {
  const elRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const draftRef = useRef<Pick<CleaningZone, 'left' | 'top' | 'width' | 'height'> | null>(null)
  const [draft, setDraft] = useState<Pick<
    CleaningZone,
    'left' | 'top' | 'width' | 'height'
  > | null>(null)
  const [cursor, setCursor] = useState('move')

  const assignable = zone.assignable !== false
  const person =
    assignable && assignee ? staffById.get(assignee) ?? staff.find((s) => s.id === assignee) : null
  const color =
    person && staffIndex[person.id] != null ? staffColor(staffIndex[person.id]) : undefined

  const geom = draft ?? zone
  const compact = geom.width < 12 || geom.height < 8

  function updateDraft(next: Pick<CleaningZone, 'left' | 'top' | 'width' | 'height'>) {
    draftRef.current = next
    setDraft(next)
  }

  function onPointerMoveHover(e: ReactPointerEvent) {
    if (capturing || dragRef.current || !elRef.current) return
    const t = e.target as HTMLElement
    if (t.closest('input, select, button, textarea, a')) {
      setCursor('default')
      return
    }
    setCursor(cursorForHit(hitTest(e.clientX, e.clientY, elRef.current)))
  }

  function onPointerDown(e: ReactPointerEvent) {
    if (capturing || e.button !== 0) return
    const t = e.target as HTMLElement
    if (t.closest('input, select, button, textarea, a')) return
    if (!elRef.current || !mapRef.current) return

    e.preventDefault()
    e.stopPropagation()
    onActivate()

    const kind = hitTest(e.clientX, e.clientY, elRef.current)
    const orig = {
      left: zone.left,
      top: zone.top,
      width: zone.width,
      height: zone.height,
    }
    dragRef.current = {
      kind,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      orig,
      aspect: Math.max(0.15, orig.width / Math.max(0.01, orig.height)),
    }
    setCursor(cursorForHit(kind))
    elRef.current.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: ReactPointerEvent) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId || !mapRef.current) {
      onPointerMoveHover(e)
      return
    }
    const map = mapRef.current.getBoundingClientRect()
    if (map.width < 1 || map.height < 1) return
    const dxPct = ((e.clientX - drag.startClientX) / map.width) * 100
    const dyPct = ((e.clientY - drag.startClientY) / map.height) * 100
    updateDraft(applyDrag(drag.kind, drag.orig, drag.aspect, dxPct, dyPct))
  }

  function endDrag(e: ReactPointerEvent) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    dragRef.current = null
    try {
      elRef.current?.releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
    const finalGeom = draftRef.current
    draftRef.current = null
    setDraft(null)
    if (finalGeom) onGeometry(zone.id, finalGeom)
  }

  return (
    <div
      ref={elRef}
      className={`absolute border-2 border-ink/75 bg-white/95 flex flex-col justify-center gap-0.5 shadow-sm touch-none ${
        zone.shape === 'circle' ? 'rounded-full items-center px-1.5' : 'rounded-sm px-1'
      } ${active ? 'ring-2 ring-mint/50' : ''}`}
      style={{
        left: `${geom.left}%`,
        top: `${geom.top}%`,
        width: `${geom.width}%`,
        height: `${geom.height}%`,
        backgroundColor: person && color ? `${color}35` : undefined,
        borderColor: person && color ? color : undefined,
        zIndex: active || draft ? 25 : 10,
        cursor: capturing ? 'default' : cursor,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {!capturing && (
        <button
          type="button"
          title="刪除區塊"
          aria-label={`刪除 ${zone.name}`}
          onClick={(e) => {
            e.stopPropagation()
            onDelete(zone.id)
          }}
          className="absolute -right-1.5 -top-1.5 z-40 flex h-5 w-5 items-center justify-center rounded-full border border-ink/20 bg-white text-[11px] leading-none text-berry shadow-sm hover:bg-berry hover:text-white"
        >
          ×
        </button>
      )}

      {capturing ? (
        <>
          <div
            className={`font-medium text-ink text-center leading-tight pointer-events-none ${
              compact ? 'text-[9px]' : 'text-[11px]'
            }`}
          >
            {zone.name}
          </div>
          {assignable && person ? (
            <div
              className={`cleaning-export-assignee text-center leading-tight pointer-events-none font-bold text-black ${
                compact ? 'text-[12px]' : 'text-[14px]'
              }`}
            >
              {person.name}
            </div>
          ) : null}
        </>
      ) : (
        <>
          <input
            type="text"
            value={zone.name}
            onChange={(e) => onRename(zone.id, e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            className={`w-full bg-transparent font-medium text-ink border-b border-transparent focus:border-mint outline-none text-center leading-tight cursor-text ${
              compact ? 'text-[9px]' : 'text-[11px] sm:text-xs'
            }`}
            aria-label="區塊名稱"
            title="編輯區塊名稱"
          />
          {assignable ? (
            <select
              value={person ? person.id : ''}
              onChange={(e) => onAssign(zone.id, e.target.value)}
              onPointerDown={(e) => e.stopPropagation()}
              className={`w-full max-w-full rounded border border-ink/20 bg-white text-ink cursor-pointer ${
                compact ? 'text-[9px] px-0.5 py-0' : 'text-[10px] sm:text-xs px-0.5 py-0.5'
              }`}
              aria-label={`${zone.name} 負責員工`}
            >
              <option value="">無</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : null}
        </>
      )}
    </div>
  )
}
