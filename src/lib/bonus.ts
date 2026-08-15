import { persist } from './persist'

export type BonusShare = {
  id: string
  /** 占比名稱（＝評分項目名稱） */
  name: string
  /** 占比（%） */
  percent: number
  /** 此占比下的人員 */
  staffIds: string[]
}

export type BonusConfig = {
  total: number
  shares: BonusShare[]
  /** staffId -> shareId -> 該占比評分 */
  scores: Record<string, Record<string, number>>
}

export type BonusPayout = {
  staffId: string
  staffName: string
  shareId: string
  shareName: string
  percent: number
  /** 該占比池金額 */
  pool: number
  /** 個人實拿 */
  amount: number
  peers: number
  /** 此占比個人評分 */
  score: number
  /** 此池評分合計 */
  scorePool: number
  weighted: boolean
}

const STORAGE_KEY = 'work-schedule:bonus:v1'

export function createShare(partial?: Partial<BonusShare>): BonusShare {
  return {
    id: partial?.id ?? `share-${crypto.randomUUID()}`,
    name: partial?.name ?? '新占比',
    percent: partial?.percent ?? 0,
    staffIds: partial?.staffIds ?? [],
  }
}

export const DEFAULT_BONUS: BonusConfig = {
  total: 10000,
  shares: [
    createShare({ id: 'share-a', name: '主力', percent: 50 }),
    createShare({ id: 'share-b', name: '協助', percent: 30 }),
    createShare({ id: 'share-c', name: '支援', percent: 20 }),
  ],
  scores: {},
}

/** 各項評分滿分 100 */
export const SCORE_MAX = 100

export function clampScore(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.min(SCORE_MAX, Math.max(0, n))
}

function parseScores(raw: unknown): Record<string, Record<string, number>> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, Record<string, number>> = {}
  for (const [staffId, rowRaw] of Object.entries(raw as Record<string, unknown>)) {
    if (!rowRaw || typeof rowRaw !== 'object') continue
    const row: Record<string, number> = {}
    for (const [key, v] of Object.entries(rowRaw as Record<string, unknown>)) {
      const n = typeof v === 'number' ? v : Number(v)
      if (Number.isFinite(n)) row[key] = clampScore(n)
    }
    out[staffId] = row
  }
  return out
}

/** 清除不存在占比的分數欄 */
export function pruneScores(
  scores: Record<string, Record<string, number>>,
  shareIds: string[],
): Record<string, Record<string, number>> {
  const allow = new Set(shareIds)
  const out: Record<string, Record<string, number>> = {}
  for (const [staffId, row] of Object.entries(scores)) {
    const next: Record<string, number> = {}
    for (const [shareId, v] of Object.entries(row)) {
      if (allow.has(shareId)) next[shareId] = v
    }
    out[staffId] = next
  }
  return out
}

export function loadBonusConfig(): BonusConfig {
  try {
    const raw = persist.getItem(STORAGE_KEY)
    if (!raw) return structuredClone(DEFAULT_BONUS)
    const parsed = JSON.parse(raw) as Partial<BonusConfig> & {
      metrics?: { id: string; name: string }[]
    }
    const total = typeof parsed.total === 'number' && parsed.total >= 0 ? parsed.total : DEFAULT_BONUS.total
    let shares = Array.isArray(parsed.shares)
      ? parsed.shares
          .filter((s) => s && typeof s === 'object')
          .map((s) =>
            createShare({
              id: typeof s.id === 'string' ? s.id : undefined,
              name: typeof s.name === 'string' && s.name.trim() ? s.name : '占比',
              percent: typeof s.percent === 'number' ? Math.max(0, s.percent) : 0,
              staffIds: Array.isArray(s.staffIds)
                ? s.staffIds.filter((id): id is string => typeof id === 'string')
                : [],
            }),
          )
      : structuredClone(DEFAULT_BONUS.shares)
    if (!shares.length) shares = structuredClone(DEFAULT_BONUS.shares)

    let scores = parseScores(parsed.scores)

    // 舊版 metrics 與 shares 分離：若分數 key 對不到占比，依順序對應遷移
    if (Array.isArray(parsed.metrics) && parsed.metrics.length) {
      const shareIds = new Set(shares.map((s) => s.id))
      const metricIds = parsed.metrics.map((m) => m.id).filter(Boolean)
      const needsMigrate = metricIds.some((id) => !shareIds.has(id))
      if (needsMigrate) {
        const migrated: Record<string, Record<string, number>> = {}
        for (const [staffId, row] of Object.entries(scores)) {
          const next: Record<string, number> = { ...row }
          metricIds.forEach((metricId, i) => {
            const share = shares[i]
            if (!share || !(metricId in row)) return
            if (!(share.id in next)) next[share.id] = row[metricId]
            delete next[metricId]
          })
          migrated[staffId] = next
        }
        scores = migrated
      }
    }

    scores = pruneScores(scores, shares.map((s) => s.id))
    return { total, shares, scores }
  } catch {
    return structuredClone(DEFAULT_BONUS)
  }
}

export function saveBonusConfig(config: BonusConfig): void {
  const cleaned: BonusConfig = {
    ...config,
    scores: pruneScores(
      config.scores,
      config.shares.map((s) => s.id),
    ),
  }
  persist.setItem(STORAGE_KEY, JSON.stringify(cleaned))
}

export function sumPercents(shares: BonusShare[]): number {
  return shares.reduce((n, s) => n + (Number.isFinite(s.percent) ? s.percent : 0), 0)
}

export function formatMoney(n: number): string {
  return new Intl.NumberFormat('zh-TW', {
    style: 'currency',
    currency: 'TWD',
    maximumFractionDigits: 0,
  }).format(Math.round(n))
}

export function shareScore(
  scores: Record<string, Record<string, number>>,
  staffId: string,
  shareId: string,
): number {
  const v = scores[staffId]?.[shareId]
  return Number.isFinite(v) ? clampScore(v as number) : 0
}

export function staffScoreTotal(
  scores: Record<string, Record<string, number>>,
  staffId: string,
  shares: BonusShare[],
): number {
  return shares.reduce((n, s) => n + shareScore(scores, staffId, s.id), 0)
}

/**
 * 同一占比池：依「該占比」評分加權；全為 0 則均分。
 */
export function calcBonusPayouts(
  total: number,
  shares: BonusShare[],
  staffNameById: Map<string, string>,
  scores: Record<string, Record<string, number>>,
): BonusPayout[] {
  const rows: BonusPayout[] = []
  for (const share of shares) {
    const ids = share.staffIds.filter((id) => staffNameById.has(id))
    if (!ids.length || share.percent <= 0) continue
    const pool = (total * share.percent) / 100
    const scoreById = Object.fromEntries(
      ids.map((id) => [id, shareScore(scores, id, share.id)]),
    )
    const scorePool = ids.reduce((n, id) => n + scoreById[id], 0)
    const weighted = scorePool > 0

    for (const staffId of ids) {
      const score = scoreById[staffId]
      const amount = weighted ? (pool * score) / scorePool : pool / ids.length
      rows.push({
        staffId,
        staffName: staffNameById.get(staffId) ?? staffId,
        shareId: share.id,
        shareName: share.name,
        percent: share.percent,
        pool,
        amount,
        peers: ids.length,
        score,
        scorePool,
        weighted,
      })
    }
  }
  return rows
}

export function sumByStaff(
  payouts: BonusPayout[],
  scores: Record<string, Record<string, number>>,
  shares: BonusShare[],
): { staffId: string; staffName: string; amount: number; score: number }[] {
  const map = new Map<
    string,
    { staffId: string; staffName: string; amount: number; score: number }
  >()
  for (const p of payouts) {
    const cur = map.get(p.staffId)
    if (cur) cur.amount += p.amount
    else
      map.set(p.staffId, {
        staffId: p.staffId,
        staffName: p.staffName,
        amount: p.amount,
        score: staffScoreTotal(scores, p.staffId, shares),
      })
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount)
}
