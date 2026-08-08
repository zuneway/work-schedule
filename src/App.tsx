import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { CalendarDays, Clock3, Download, MonitorSmartphone, Settings, Sparkles, Upload } from 'lucide-react'
import { createBlankSchedule } from './data/blankSchedule'
import { applyImport, clearScheduleKeepStaff, normalizeSchedule } from './lib/normalizeSchedule'
import { loadSettings, matchesShortcut, saveSettings, type AppSettings } from './lib/settings'
import { loadSchedule, saveSchedule } from './lib/storage'
import type { AppTab, BoardMode, ScheduleMonth } from './lib/types'
import { ExportPanel } from './components/ExportPanel'
import { HoursPanel } from './components/HoursPanel'
import { ImportPanel } from './components/ImportPanel'
import { InstallPanel } from './components/InstallPanel'
import { PlanPanel } from './components/PlanPanel'
import { ScheduleBoard } from './components/ScheduleBoard'
import { SettingsPanel } from './components/SettingsPanel'

const TABS: { id: AppTab; label: string; icon: typeof CalendarDays }[] = [
  { id: 'board', label: '班表', icon: CalendarDays },
  { id: 'plan', label: '排班', icon: Sparkles },
  { id: 'import', label: '匯入', icon: Upload },
  { id: 'export', label: '匯出', icon: Download },
  { id: 'hours', label: '時數', icon: Clock3 },
  { id: 'install', label: '安裝', icon: MonitorSmartphone },
  { id: 'settings', label: '設定', icon: Settings },
]

export default function App() {
  const [tab, setTab] = useState<AppTab>('board')
  const [boardKey, setBoardKey] = useState(0)
  const [boardMode, setBoardMode] = useState<BoardMode>('edit')
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  const [recordingShortcut, setRecordingShortcut] = useState(false)
  const [schedule, setSchedule] = useState<ScheduleMonth>(() => {
    const saved = loadSchedule()
    return normalizeSchedule(saved ?? createBlankSchedule())
  })
  const [toast, setToast] = useState<string | null>(null)
  const [importBackup, setImportBackup] = useState<ScheduleMonth | null>(null)
  const scheduleRef = useRef(schedule)
  const recordingRef = useRef(recordingShortcut)
  const settingsRef = useRef(settings)

  useEffect(() => {
    scheduleRef.current = schedule
    saveSchedule(schedule)
  }, [schedule])

  useEffect(() => {
    settingsRef.current = settings
    saveSettings(settings)
  }, [settings])

  useEffect(() => {
    recordingRef.current = recordingShortcut
  }, [recordingShortcut])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(t)
  }, [toast])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (recordingRef.current) return
      if (!matchesShortcut(e, settingsRef.current.toggleBoardMode)) return
      e.preventDefault()
      setBoardMode((m) => (m === 'edit' ? 'browse' : 'edit'))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  function replaceSchedule(
    next: ScheduleMonth,
    options?: { toastText?: string; goToBoard?: boolean },
  ) {
    const normalized = normalizeSchedule(next)
    flushSync(() => {
      setSchedule(normalized)
      setBoardKey((k) => k + 1)
      if (options?.goToBoard) setTab('board')
    })
    scheduleRef.current = normalized
    saveSchedule(normalized)
    if (options?.toastText) setToast(options.toastText)
  }

  function update(next: ScheduleMonth) {
    const normalized = normalizeSchedule(next)
    setSchedule(normalized)
    scheduleRef.current = normalized
  }

  function handleImported(imported: ScheduleMonth) {
    try {
      const current = scheduleRef.current
      const before = structuredClone(current)
      const applied = applyImport(current, imported)
      console.info('[app] apply import', {
        from: current.staff.length,
        to: applied.staff.length,
        names: applied.staff.map((s) => s.name),
        cellRows: Object.keys(applied.cells).filter((id) => Object.keys(applied.cells[id] ?? {}).length),
      })
      if (!applied.staff.length) {
        setToast('匯入失敗：沒有辨識到人員')
        return false
      }
      setImportBackup(before)
      const normalized = normalizeSchedule(applied)
      setSchedule(normalized)
      scheduleRef.current = normalized
      saveSchedule(normalized)
      setToast(`已匯入班表（${normalized.staff.length} 人）`)
      return true
    } catch (e) {
      console.error('[app] import apply error', e)
      setToast(e instanceof Error ? e.message : '套用失敗')
      return false
    }
  }

  function handleUndoImport() {
    if (!importBackup) return
    replaceSchedule(importBackup, { toastText: '已撤回匯入', goToBoard: true })
    setImportBackup(null)
  }

  function handleBoardModeChange(next: BoardMode) {
    setBoardMode(next)
  }

  return (
    <div className="min-h-screen px-4 py-5 md:px-8 md:py-8 max-w-[1400px] mx-auto">
      <header className="mb-6 md:mb-8 no-print">
        <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-6">
          <img
            src={`${import.meta.env.BASE_URL}mascot-calendar.png`}
            alt="班表小幫手"
            className="h-20 w-20 md:h-24 md:w-24 anim-float anim-wiggle drop-shadow-sm"
          />
          <div className="flex-1">
            <p className="font-display text-4xl md:text-5xl tracking-tight text-mint-deep leading-none">
              班表小幫手
            </p>
            <p className="mt-2 text-ink/65 max-w-xl">
              保證好用 不好用是你的問題。
            </p>
            <p className="mt-1 text-sm text-mint-deep">目前班表 {schedule.staff.length} 人</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (
                !window.confirm(
                  schedule.staff.length
                    ? '載入空白班表會清空班別／活動／值日，但會保留人員名單，確定嗎？'
                    : '載入空白班表會清空目前內容，確定嗎？',
                )
              ) {
                return
              }
              const blank = clearScheduleKeepStaff(schedule)
              setImportBackup(null)
              replaceSchedule(blank, {
                toastText: blank.staff.length
                  ? `已清空班表（保留 ${blank.staff.length} 人）`
                  : `已載入空白班表（${blank.year} 年 ${blank.month} 月）`,
                goToBoard: true,
              })
            }}
            className="self-start rounded-2xl border border-line bg-cloud/80 px-4 py-2.5 text-sm font-medium hover:bg-mist"
          >
            載入空白班表
          </button>
        </div>

        <nav className="mt-5 flex gap-2 overflow-x-auto scrollbar-soft pb-1">
          {TABS.map((t) => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setRecordingShortcut(false)
                  setTab(t.id)
                }}
                className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-medium whitespace-nowrap transition ${
                  active
                    ? 'bg-mint text-white shadow-sm'
                    : 'bg-cloud/75 text-ink/70 border border-line hover:bg-mist'
                }`}
              >
                <Icon size={16} />
                {t.label}
              </button>
            )
          })}
        </nav>
      </header>

      <main>
        <div id="board-panel" className={tab === 'board' ? '' : 'hidden'}>
          <ScheduleBoard
            key={boardKey}
            schedule={schedule}
            mode={boardMode}
            onModeChange={handleBoardModeChange}
            onChange={update}
          />
        </div>
        <div className={`no-print ${tab === 'plan' ? '' : 'hidden'}`}>
          <PlanPanel schedule={schedule} onChange={update} />
        </div>
        <div className={`no-print ${tab === 'import' ? '' : 'hidden'}`}>
          <ImportPanel
            schedule={schedule}
            canUndo={Boolean(importBackup)}
            onUndoImport={handleUndoImport}
            onImported={handleImported}
          />
        </div>
        <div className={`no-print ${tab === 'export' ? '' : 'hidden'}`}>
          <ExportPanel schedule={schedule} onToast={setToast} />
        </div>
        <div className={`no-print ${tab === 'hours' ? '' : 'hidden'}`}>
          <HoursPanel schedule={schedule} />
        </div>
        <div className={`no-print ${tab === 'install' ? '' : 'hidden'}`}>
          <InstallPanel />
        </div>
        <div className={`no-print ${tab === 'settings' ? '' : 'hidden'}`}>
          <SettingsPanel
            settings={settings}
            onChange={setSettings}
            recording={recordingShortcut}
            onRecordingChange={setRecordingShortcut}
          />
        </div>
      </main>

      {toast && (
        <div className="no-print fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-full bg-ink text-white px-4 py-2 text-sm shadow-lg anim-pop">
          {toast}
        </div>
      )}
    </div>
  )
}
