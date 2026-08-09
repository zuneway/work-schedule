import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Download, Droplets, Printer, RotateCcw } from 'lucide-react'
import {
  RED_LINE_TOP,
  loadCleaningConfig,
  resetCleaningConfig,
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

export function CleaningPanel({ schedule, onToast }: Props) {
  const [config, setConfig] = useState<CleaningConfig>(() => loadCleaningConfig())
  const [busy, setBusy] = useState<'export' | 'print' | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [printPreviewUrl, setPrintPreviewUrl] = useState<string | null>(null)
  const mapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    saveCleaningConfig(config)
  }, [config])

  const staffIndex = useMemo(
    () => Object.fromEntries(schedule.staff.map((s, i) => [s.id, i])),
    [schedule.staff],
  )
  const staffById = useMemo(
    () => new Map(schedule.staff.map((s) => [s.id, s])),
    [schedule.staff],
  )

  function patchZone(id: string, name: string) {
    setConfig({
      ...config,
      zones: config.zones.map((z) => (z.id === id ? { ...z, name } : z)),
    })
  }

  function setAssignee(zoneId: string, staffId: string) {
    const zone = config.zones.find((z) => z.id === zoneId)
    if (zone?.assignable === false) return
    const next = { ...config.assignments }
    if (!staffId) delete next[zoneId]
    else next[zoneId] = staffId
    setConfig({ ...config, assignments: next })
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
              紅線上 A 間、紅線下 B 間。可下載圖檔，或先預覽再列印（適用 Win11）。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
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
                if (!window.confirm('恢復預設區塊名稱並清空分配？')) return
                setConfig(resetCleaningConfig())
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
            className="relative mx-auto w-full max-w-[720px] border-2 border-ink/80 bg-[#faf8f4]"
            style={{ aspectRatio: '3 / 4' }}
          >
            <span className="absolute left-2 top-1 z-30 rounded bg-mint px-2 py-0.5 text-[11px] font-medium text-white">
              A 間
            </span>
            <span
              className="absolute left-2 z-30 rounded bg-peach px-2 py-0.5 text-[11px] font-medium text-white"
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
                onRename={patchZone}
                onAssign={setAssignee}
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
  onRename,
  onAssign,
}: {
  zone: CleaningZone
  staff: StaffMember[]
  staffById: Map<string, StaffMember>
  staffIndex: Record<string, number>
  assignee?: string
  capturing: boolean
  onRename: (id: string, name: string) => void
  onAssign: (id: string, staffId: string) => void
}) {
  const assignable = zone.assignable !== false
  const person =
    assignable && assignee ? staffById.get(assignee) ?? staff.find((s) => s.id === assignee) : null
  const color =
    person && staffIndex[person.id] != null ? staffColor(staffIndex[person.id]) : undefined
  const compact = zone.width < 12 || zone.height < 8

  return (
    <div
      className={`absolute z-10 border-2 border-ink/75 bg-white/95 flex flex-col justify-center gap-0.5 shadow-sm ${
        zone.shape === 'circle' ? 'rounded-full items-center px-1.5' : 'rounded-sm px-1'
      }`}
      style={{
        left: `${zone.left}%`,
        top: `${zone.top}%`,
        width: `${zone.width}%`,
        height: `${zone.height}%`,
        backgroundColor: person && color ? `${color}35` : undefined,
        borderColor: person && color ? color : undefined,
      }}
    >
      {capturing ? (
        <>
          <div
            className={`font-medium text-ink text-center leading-tight ${
              compact ? 'text-[9px]' : 'text-[11px]'
            }`}
          >
            {zone.name}
          </div>
          {assignable ? (
            <div
              className={`text-center leading-tight ${
                compact ? 'text-[9px]' : 'text-[10px]'
              } ${person ? 'text-ink/80' : 'text-ink/35'}`}
            >
              {person?.name ?? '未分配'}
            </div>
          ) : null}
        </>
      ) : (
        <>
          <input
            type="text"
            value={zone.name}
            onChange={(e) => onRename(zone.id, e.target.value)}
            className={`w-full bg-transparent font-medium text-ink border-b border-transparent focus:border-mint outline-none text-center leading-tight ${
              compact ? 'text-[9px]' : 'text-[11px] sm:text-xs'
            }`}
            aria-label="區塊名稱"
            title="編輯區塊名稱"
          />
          {assignable ? (
            <select
              value={person ? person.id : ''}
              onChange={(e) => onAssign(zone.id, e.target.value)}
              className={`w-full max-w-full rounded border border-ink/20 bg-white text-ink ${
                compact ? 'text-[9px] px-0.5 py-0' : 'text-[10px] sm:text-xs px-0.5 py-0.5'
              }`}
              aria-label={`${zone.name} 負責員工`}
            >
              <option value="">負責人</option>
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
