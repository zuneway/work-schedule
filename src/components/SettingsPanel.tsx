import { useEffect, useState } from 'react'
import { Keyboard } from 'lucide-react'
import {
  DEFAULT_SETTINGS,
  SHORTCUT_DEFS,
  formatShortcut,
  resetSettings,
  shortcutFromEvent,
  shortcutsEqual,
  type AppSettings,
  type KeyShortcut,
  type ShortcutAction,
} from '../lib/settings'
import { InstallPanel } from './InstallPanel'

interface Props {
  settings: AppSettings
  onChange: (next: AppSettings) => void
  recording: boolean
  onRecordingChange: (recording: boolean) => void
  onToast?: (msg: string) => void
}

export function SettingsPanel({
  settings,
  onChange,
  recording,
  onRecordingChange,
  onToast,
}: Props) {
  const [recordingId, setRecordingId] = useState<ShortcutAction | null>(null)
  const [draft, setDraft] = useState<KeyShortcut | null>(null)

  useEffect(() => {
    if (!recording || !recordingId) {
      setDraft(null)
      return
    }

    const actionId = recordingId

    function onKeyDown(e: KeyboardEvent) {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        onRecordingChange(false)
        setRecordingId(null)
        setDraft(null)
        return
      }
      const next = shortcutFromEvent(e)
      if (!next) return

      const conflict = SHORTCUT_DEFS.find(
        (d) => d.id !== actionId && shortcutsEqual(settings[d.id], next),
      )
      onChange({ ...settings, [actionId]: next })
      setDraft(next)
      onRecordingChange(false)
      setRecordingId(null)
      if (conflict) {
        onToast?.(`此組合與「${conflict.label}」相同，請再調整其中一個`)
      }
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [recording, recordingId, settings, onChange, onRecordingChange, onToast])

  function startRecord(id: ShortcutAction) {
    setRecordingId(id)
    setDraft(null)
    onRecordingChange(true)
  }

  function restoreOne(id: ShortcutAction) {
    onChange({ ...settings, [id]: structuredClone(DEFAULT_SETTINGS[id]) })
    onRecordingChange(false)
    setRecordingId(null)
    onToast?.('已恢復預設')
  }

  function restoreAll() {
    onChange(resetSettings())
    onRecordingChange(false)
    setRecordingId(null)
    onToast?.('已恢復全部快捷鍵預設')
  }

  return (
    <div className="anim-pop space-y-5 max-w-3xl">
      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <h2 className="font-display text-2xl text-mint-deep flex items-center gap-2">
          <Keyboard size={22} />
          快捷鍵
        </h2>
        <p className="text-sm text-ink/60 mt-1">
          點「變更」後按下新組合鍵即可；Esc 取消。設定會自動儲存在此裝置。
        </p>
      </section>

      <section className="rounded-3xl border border-line bg-cloud/85 p-5 space-y-3">
        {SHORTCUT_DEFS.map((def) => {
          const active = recording && recordingId === def.id
          const shown = active && draft ? draft : settings[def.id]
          return (
            <div
              key={def.id}
              className="rounded-2xl border border-line bg-mist/70 px-4 py-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <p className="font-medium text-ink">{def.label}</p>
                <p className="text-sm text-ink/50 mt-0.5">
                  {def.hint} · {formatShortcut(shown)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => startRecord(def.id)}
                  className={`rounded-2xl px-4 py-2.5 text-sm font-medium ${
                    active
                      ? 'bg-peach text-white'
                      : 'bg-mint text-white hover:brightness-105'
                  }`}
                >
                  {active ? '請按下快捷鍵…' : '變更'}
                </button>
                <button
                  type="button"
                  disabled={recording}
                  onClick={() => restoreOne(def.id)}
                  className="rounded-2xl border border-line bg-cloud px-4 py-2.5 text-sm disabled:opacity-40"
                >
                  預設
                </button>
              </div>
            </div>
          )
        })}

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            disabled={recording}
            onClick={restoreAll}
            className="rounded-2xl border border-line bg-cloud px-4 py-2.5 text-sm disabled:opacity-40"
          >
            全部恢復預設
          </button>
        </div>
      </section>

      <InstallPanel />
    </div>
  )
}
