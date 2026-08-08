export type KeyShortcut = {
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
  /** KeyboardEvent.key，空白鍵為 ' ' */
  key: string
}

export type AppSettings = {
  toggleBoardMode: KeyShortcut
}

const KEY = 'work-schedule:settings:v1'

export const DEFAULT_SETTINGS: AppSettings = {
  toggleBoardMode: {
    ctrl: true,
    alt: false,
    shift: false,
    meta: false,
    key: ' ',
  },
}

export function normalizeShortcutKey(key: string): string {
  if (key === 'Spacebar' || key === 'Space') return ' '
  if (key.length === 1) return key.toLowerCase()
  return key
}

export function formatShortcut(s: KeyShortcut): string {
  const parts: string[] = []
  if (s.ctrl) parts.push('Ctrl')
  if (s.alt) parts.push('Alt')
  if (s.shift) parts.push('Shift')
  if (s.meta) parts.push('Meta')
  const keyLabel =
    s.key === ' ' ? 'Space' : s.key.length === 1 ? s.key.toUpperCase() : s.key
  parts.push(keyLabel)
  return parts.join(' + ')
}

export function shortcutFromEvent(e: KeyboardEvent): KeyShortcut | null {
  const key = normalizeShortcutKey(e.key)
  if (key === 'control' || key === 'alt' || key === 'shift' || key === 'meta') return null
  if (!e.ctrlKey && !e.altKey && !e.metaKey && key === ' ') return null
  return {
    ctrl: e.ctrlKey,
    alt: e.altKey,
    shift: e.shiftKey,
    meta: e.metaKey,
    key,
  }
}

export function matchesShortcut(e: KeyboardEvent, s: KeyShortcut): boolean {
  return (
    e.ctrlKey === s.ctrl &&
    e.altKey === s.alt &&
    e.shiftKey === s.shift &&
    e.metaKey === s.meta &&
    normalizeShortcutKey(e.key) === s.key
  )
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return structuredClone(DEFAULT_SETTINGS)
    const parsed = JSON.parse(raw) as Partial<AppSettings>
    const t = parsed.toggleBoardMode
    if (
      t &&
      typeof t.ctrl === 'boolean' &&
      typeof t.alt === 'boolean' &&
      typeof t.shift === 'boolean' &&
      typeof t.meta === 'boolean' &&
      typeof t.key === 'string' &&
      t.key.length > 0
    ) {
      return {
        toggleBoardMode: {
          ctrl: t.ctrl,
          alt: t.alt,
          shift: t.shift,
          meta: t.meta,
          key: normalizeShortcutKey(t.key),
        },
      }
    }
  } catch {
    /* ignore */
  }
  return structuredClone(DEFAULT_SETTINGS)
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(KEY, JSON.stringify(settings))
}
