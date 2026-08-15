import { persist } from './persist'

export type KeyShortcut = {
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
  /** KeyboardEvent.key，空白鍵為 ' ' */
  key: string
}

export type ShortcutAction =
  | 'toggleBoardMode'
  | 'cellA'
  | 'cellP'
  | 'cellStar'
  | 'cellClear'

export type AppSettings = {
  toggleBoardMode: KeyShortcut
  cellA: KeyShortcut
  cellP: KeyShortcut
  cellStar: KeyShortcut
  cellClear: KeyShortcut
}

const KEY = 'work-schedule:settings:v1'

function keyOnly(key: string): KeyShortcut {
  return { ctrl: false, alt: false, shift: false, meta: false, key }
}

export const DEFAULT_SETTINGS: AppSettings = {
  toggleBoardMode: {
    ctrl: true,
    alt: false,
    shift: false,
    meta: false,
    key: ' ',
  },
  cellA: keyOnly('a'),
  cellP: keyOnly('p'),
  cellStar: keyOnly('q'),
  cellClear: keyOnly('d'),
}

export const SHORTCUT_DEFS: {
  id: ShortcutAction
  label: string
  hint: string
}[] = [
  {
    id: 'toggleBoardMode',
    label: '編輯／瀏覽切換',
    hint: '在班表頁切換編輯與瀏覽模式',
  },
  { id: 'cellA', label: '設為 A 班', hint: '調整班別視窗' },
  { id: 'cellP', label: '設為 P 班', hint: '調整班別視窗' },
  { id: 'cellStar', label: '設為 ★', hint: '調整班別視窗' },
  { id: 'cellClear', label: '清空格子', hint: '調整班別視窗' },
]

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

export function shortcutsEqual(a: KeyShortcut, b: KeyShortcut): boolean {
  return (
    a.ctrl === b.ctrl &&
    a.alt === b.alt &&
    a.shift === b.shift &&
    a.meta === b.meta &&
    a.key === b.key
  )
}

function parseShortcut(raw: unknown): KeyShortcut | null {
  if (!raw || typeof raw !== 'object') return null
  const t = raw as Partial<KeyShortcut>
  if (
    typeof t.ctrl === 'boolean' &&
    typeof t.alt === 'boolean' &&
    typeof t.shift === 'boolean' &&
    typeof t.meta === 'boolean' &&
    typeof t.key === 'string' &&
    t.key.length > 0
  ) {
    return {
      ctrl: t.ctrl,
      alt: t.alt,
      shift: t.shift,
      meta: t.meta,
      key: normalizeShortcutKey(t.key),
    }
  }
  return null
}

export function loadSettings(): AppSettings {
  try {
    const raw = persist.getItem(KEY)
    if (!raw) return structuredClone(DEFAULT_SETTINGS)
    const parsed = JSON.parse(raw) as Partial<AppSettings>
    return {
      toggleBoardMode:
        parseShortcut(parsed.toggleBoardMode) ??
        structuredClone(DEFAULT_SETTINGS.toggleBoardMode),
      cellA: parseShortcut(parsed.cellA) ?? structuredClone(DEFAULT_SETTINGS.cellA),
      cellP: parseShortcut(parsed.cellP) ?? structuredClone(DEFAULT_SETTINGS.cellP),
      cellStar:
        parseShortcut(parsed.cellStar) ?? structuredClone(DEFAULT_SETTINGS.cellStar),
      cellClear:
        parseShortcut(parsed.cellClear) ?? structuredClone(DEFAULT_SETTINGS.cellClear),
    }
  } catch {
    /* ignore */
  }
  return structuredClone(DEFAULT_SETTINGS)
}

export function saveSettings(settings: AppSettings): void {
  persist.setItem(KEY, JSON.stringify(settings))
}

export function resetSettings(): AppSettings {
  const next = structuredClone(DEFAULT_SETTINGS)
  saveSettings(next)
  return next
}
