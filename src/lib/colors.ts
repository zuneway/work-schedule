import type { ScheduleColors, ShiftKind } from './types'

export const DEFAULT_COLORS: ScheduleColors = {
  shifts: {
    A: '#3fad8c',
    P: '#7ec8e3',
    OFF: '#ffe1d6',
    STAR: '#ffd56a',
    CUSTOM: '#c4b5fd',
    SPLIT: '#ff8f6b',
  },
  duty: '#fff7ea',
}

export const SHIFT_COLOR_LABELS: { key: Exclude<ShiftKind, 'EMPTY'>; label: string }[] = [
  { key: 'A', label: 'A 班' },
  { key: 'P', label: 'P 班' },
  { key: 'OFF', label: '休' },
  { key: 'STAR', label: '★' },
  { key: 'CUSTOM', label: '自訂時段' },
  { key: 'SPLIT', label: '兩段班' },
]

/** 依背景色選深／淺字 */
export function readableText(bg: string): string {
  const hex = bg.replace('#', '')
  if (hex.length !== 6) return '#1f2a2e'
  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000
  return yiq >= 160 ? '#1f2a2e' : '#ffffff'
}

export function mergeColors(partial?: Partial<ScheduleColors> | null): ScheduleColors {
  return {
    shifts: { ...DEFAULT_COLORS.shifts, ...partial?.shifts },
    duty: partial?.duty ?? DEFAULT_COLORS.duty,
    groups: partial?.groups,
  }
}
