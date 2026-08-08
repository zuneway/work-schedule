import { useEffect, useState } from 'react'
import { Settings } from 'lucide-react'
import {
  DEFAULT_SETTINGS,
  formatShortcut,
  shortcutFromEvent,
  type AppSettings,
  type KeyShortcut,
} from '../lib/settings'

interface Props {
  settings: AppSettings
  onChange: (next: AppSettings) => void
  recording: boolean
  onRecordingChange: (recording: boolean) => void
}

export function SettingsPanel({ settings, onChange, recording, onRecordingChange }: Props) {
  const [draft, setDraft] = useState<KeyShortcut | null>(null)

  useEffect(() => {
    if (!recording) {
      setDraft(null)
      return
    }

    function onKeyDown(e: KeyboardEvent) {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        onRecordingChange(false)
        setDraft(null)
        return
      }
      const next = shortcutFromEvent(e)
      if (!next) return
      setDraft(next)
      onChange({ ...settings, toggleBoardMode: next })
      onRecordingChange(false)
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [recording, settings, onChange, onRecordingChange])

  return (
    <div className="anim-pop space-y-5">
      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <h2 className="font-display text-2xl text-mint-deep flex items-center gap-2">
          <Settings size={22} />
          設定
        </h2>
        <p className="text-sm text-ink/60 mt-1 mb-5">自訂快捷鍵。點「變更」後按下新組合鍵即可。</p>

        <div className="rounded-2xl border border-line bg-mist/70 px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-medium text-ink">編輯／瀏覽切換</p>
            <p className="text-sm text-ink/50 mt-0.5">
              目前：{formatShortcut(draft ?? settings.toggleBoardMode)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onRecordingChange(true)}
              className={`rounded-2xl px-4 py-2.5 text-sm font-medium ${
                recording
                  ? 'bg-peach text-white'
                  : 'bg-mint text-white hover:brightness-105'
              }`}
            >
              {recording ? '請按下快捷鍵…' : '變更'}
            </button>
            <button
              type="button"
              disabled={recording}
              onClick={() => {
                onChange({
                  ...settings,
                  toggleBoardMode: structuredClone(DEFAULT_SETTINGS.toggleBoardMode),
                })
                onRecordingChange(false)
              }}
              className="rounded-2xl border border-line bg-cloud px-4 py-2.5 text-sm disabled:opacity-40"
            >
              恢復預設
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
