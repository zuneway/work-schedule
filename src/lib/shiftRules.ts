import type { ScheduleMonth, ShiftRule, ShiftRuleOp, ShiftRuleScope, ShiftRuleShift } from './types'

export const DEFAULT_SHIFT_RULES: ShiftRule[] = [
  {
    id: 'intern-off',
    label: '實習生每天至少一位休假',
    enabled: true,
    op: 'min',
    shift: 'OFF',
    count: 1,
    scope: 'intern',
  },
  {
    id: 'need-A',
    label: '每日 A 班至少一人',
    enabled: true,
    op: 'min',
    shift: 'A',
    count: 1,
    scope: 'all',
  },
  {
    id: 'need-P',
    label: '每日 P 班至少一人',
    enabled: true,
    op: 'min',
    shift: 'P',
    count: 1,
    scope: 'all',
  },
  {
    id: 'max-A',
    label: '每日 A 班最多兩人',
    enabled: true,
    op: 'max',
    shift: 'A',
    count: 2,
    scope: 'all',
  },
  {
    id: 'max-P',
    label: '每日 P 班最多兩人',
    enabled: true,
    op: 'max',
    shift: 'P',
    count: 2,
    scope: 'all',
  },
  {
    id: 'max-off',
    label: '全員每天休假最多 2 人',
    enabled: true,
    op: 'max',
    shift: 'OFF',
    count: 2,
    scope: 'all',
  },
]

function newRuleId(): string {
  return `rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

const SHIFT_LABEL: Record<ShiftRuleShift, string> = {
  A: 'A 班',
  P: 'P 班',
  OFF: '休假',
}

export function scopeLabel(
  scope: ShiftRuleScope,
  rowStyles?: { id: string; label: string }[],
): string {
  if (scope === 'all') return '全員'
  if (scope === 'intern') return '實習生'
  return rowStyles?.find((r) => r.id === scope)?.label || scope
}

export function buildShiftRuleLabel(
  rule: Pick<ShiftRule, 'op' | 'shift' | 'count' | 'scope'>,
  rowStyles?: { id: string; label: string }[],
): string {
  const who = scopeLabel(rule.scope, rowStyles)
  const what = SHIFT_LABEL[rule.shift]
  if (rule.op === 'min') return `${who}每天至少 ${rule.count} 人${what}`
  return `${who}每天${what}最多 ${rule.count} 人`
}

function sanitizeRule(raw: Partial<ShiftRule> | null | undefined, index: number): ShiftRule | null {
  if (!raw || typeof raw !== 'object') return null
  const op: ShiftRuleOp = raw.op === 'max' ? 'max' : 'min'
  const shift: ShiftRuleShift =
    raw.shift === 'P' || raw.shift === 'OFF' ? raw.shift : 'A'
  const count = Math.max(0, Math.min(99, Math.round(Number(raw.count) || 0)))
  const scope = (typeof raw.scope === 'string' && raw.scope.trim()
    ? raw.scope.trim()
    : 'all') as ShiftRuleScope
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `rule-${index + 1}`
  const enabled = raw.enabled !== false
  const label =
    typeof raw.label === 'string' && raw.label.trim()
      ? raw.label.trim()
      : buildShiftRuleLabel({ op, shift, count, scope })
  return { id, label, enabled, op, shift, count, scope }
}

/** 舊版「自動排休假→偵測」規則 id，讀取時併入 max-off */
export const AUTO_LEAVE_MAX_SAME_DAY_RULE_ID = 'auto-leave-max-same-day'

const LEGACY_MAX_LABELS: Record<string, string> = {
  'max-A': '每日 A 班最多兩人',
  'max-P': '每日 P 班最多兩人',
  'max-off': '全員每天休假最多 2 人',
  [AUTO_LEAVE_MAX_SAME_DAY_RULE_ID]: '全員每天休假最多 2 人',
}

/**
 * 讀取班表規則。
 * - shiftRules 未設定（undefined/null）→ 預設規則
 * - 空陣列 [] → 尊重使用者已全部刪除，不再自動補回
 */
export function resolveShiftRules(schedule?: Pick<ScheduleMonth, 'shiftRules'> | null): ShiftRule[] {
  const list = schedule?.shiftRules
  if (list == null) {
    return structuredClone(DEFAULT_SHIFT_RULES)
  }
  if (!Array.isArray(list)) {
    return structuredClone(DEFAULT_SHIFT_RULES)
  }
  // 明確空清單：允許刪光，勿還原預設
  if (list.length === 0) return []

  const out: ShiftRule[] = []
  const seen = new Set<string>()
  list.forEach((raw, i) => {
    const rule = sanitizeRule(raw, i)
    if (!rule) return
    let id = rule.id
    if (id === AUTO_LEAVE_MAX_SAME_DAY_RULE_ID) id = 'max-off'
    if (seen.has(id)) id = `${id}-${i}`
    seen.add(id)

    // 同日最多休假：改套用全員（勿只限實習生）
    if (rule.op === 'max' && rule.shift === 'OFF' && rule.scope === 'intern') {
      rule.scope = 'all'
      rule.label = buildShiftRuleLabel(rule)
    }
    if (id === 'max-off') {
      rule.scope = 'all'
      if (
        !rule.label.trim() ||
        /不可超過/.test(rule.label) ||
        rule.id === AUTO_LEAVE_MAX_SAME_DAY_RULE_ID
      ) {
        rule.label = LEGACY_MAX_LABELS['max-off']
      }
    }
    if (LEGACY_MAX_LABELS[id] && /不可超過/.test(rule.label)) {
      rule.label = LEGACY_MAX_LABELS[id]
    }
    if (rule.label.includes('不可超過')) {
      rule.label = rule.label.replace(/不可超過/g, '最多')
    }

    out.push({ ...rule, id })
  })

  return out
}

export function createShiftRule(
  partial?: Partial<Pick<ShiftRule, 'op' | 'shift' | 'count' | 'scope' | 'label' | 'enabled'>>,
  rowStyles?: { id: string; label: string }[],
): ShiftRule {
  const op = partial?.op === 'max' ? 'max' : 'min'
  const shift: ShiftRuleShift =
    partial?.shift === 'P' || partial?.shift === 'OFF' ? partial.shift : 'A'
  const count = Math.max(0, Math.min(99, Math.round(partial?.count ?? (op === 'max' ? 2 : 1))))
  const scope = (partial?.scope || 'all') as ShiftRuleScope
  const label =
    partial?.label?.trim() || buildShiftRuleLabel({ op, shift, count, scope }, rowStyles)
  return {
    id: newRuleId(),
    label,
    enabled: partial?.enabled !== false,
    op,
    shift,
    count,
    scope,
  }
}

export function setShiftRules(schedule: ScheduleMonth, rules: ShiftRule[]): ScheduleMonth {
  const normalized = resolveShiftRules({ shiftRules: rules })
  return { ...schedule, shiftRules: normalized }
}

export function addShiftRule(
  schedule: ScheduleMonth,
  partial?: Partial<Pick<ShiftRule, 'op' | 'shift' | 'count' | 'scope' | 'label'>>,
): ScheduleMonth {
  const rules = resolveShiftRules(schedule)
  const next = createShiftRule(partial)
  return { ...schedule, shiftRules: [...rules, next] }
}

export function updateShiftRule(
  schedule: ScheduleMonth,
  id: string,
  patch: Partial<Omit<ShiftRule, 'id'>>,
): ScheduleMonth {
  const rules = resolveShiftRules(schedule).map((r) => {
    if (r.id !== id) return r
    const merged = { ...r, ...patch, id: r.id }
    merged.count = Math.max(0, Math.min(99, Math.round(Number(merged.count) || 0)))
    if (!merged.label.trim()) {
      merged.label = buildShiftRuleLabel(merged)
    }
    return merged
  })
  return { ...schedule, shiftRules: rules }
}

export function removeShiftRule(schedule: ScheduleMonth, id: string): ScheduleMonth {
  const rules = resolveShiftRules(schedule).filter((r) => r.id !== id)
  // 即使刪到空陣列也要寫回，避免被當成「未設定」又還原預設
  return { ...schedule, shiftRules: rules }
}

/** 自動排班用：彙總 A/P 的下限／上限（只看 enabled + scope=all 的 A/P 規則） */
export function summarizeAPBounds(rules: ShiftRule[]): {
  minA: number
  minP: number
  maxA: number
  maxP: number
} {
  const enabled = rules.filter((r) => r.enabled && r.scope === 'all')
  let minA = 0
  let minP = 0
  let maxA = Number.POSITIVE_INFINITY
  let maxP = Number.POSITIVE_INFINITY
  for (const r of enabled) {
    if (r.shift === 'A') {
      if (r.op === 'min') minA = Math.max(minA, r.count)
      else maxA = Math.min(maxA, r.count)
    }
    if (r.shift === 'P') {
      if (r.op === 'min') minP = Math.max(minP, r.count)
      else maxP = Math.min(maxP, r.count)
    }
  }
  if (!Number.isFinite(maxA)) maxA = 99
  if (!Number.isFinite(maxP)) maxP = 99
  return { minA, minP, maxA, maxP }
}

/** 實習生休假下限：enabled 的 intern + OFF + min 規則中取最大 count；無則 0 */
export function internOffMin(rules: ShiftRule[]): number {
  let min = 0
  for (const r of rules) {
    if (!r.enabled) continue
    if (r.scope === 'intern' && r.shift === 'OFF' && r.op === 'min') {
      min = Math.max(min, r.count)
    }
  }
  return min
}

/** 全員同日休假人數上限（enabled 的 max + OFF + all）；無則 null */
export function maxOffSameDay(rules: ShiftRule[]): number | null {
  let max = Number.POSITIVE_INFINITY
  for (const r of rules) {
    if (!r.enabled || r.op !== 'max' || r.shift !== 'OFF' || r.scope !== 'all') continue
    max = Math.min(max, r.count)
  }
  return Number.isFinite(max) ? max : null
}
