import { persist } from './persist'

export type CleaningRoom = 'A' | 'B'

export type CleaningZone = {
  id: string
  name: string
  room: CleaningRoom
  /** 相對平面圖 %（對齊手繪圖比例與留白） */
  left: number
  top: number
  width: number
  height: number
  shape?: 'rect' | 'circle'
  /** false＝不需指派負責人（僅顯示／可改名稱） */
  assignable?: boolean
}

export type CleaningConfig = {
  zones: CleaningZone[]
  assignments: Record<string, string>
}

const STORAGE_KEY = 'work-schedule:cleaning:v9'

/**
 * 版面比例對應 store-floorplan.png（768×1024）
 * 紅線約在 48%；區塊之間保留走道空白。
 */
export const DEFAULT_ZONES: CleaningZone[] = [
  // —— A 間（紅線上）左欄 5 塊 ——
  { id: 'a-optometry', name: '驗光室', room: 'A', left: 6, top: 4, width: 16, height: 7, assignable: false },
  { id: 'a-upstairs', name: '上樓', room: 'A', left: 6, top: 12, width: 16, height: 7, assignable: false },
  { id: 'a-downstairs', name: '下樓', room: 'A', left: 6, top: 20, width: 16, height: 7, assignable: false },
  { id: 'a-lens', name: '磨片室', room: 'A', left: 6, top: 28, width: 16, height: 7, assignable: false },
  { id: 'a-left-bot', name: '左下區', room: 'A', left: 6, top: 36.5, width: 16, height: 8.5 },

  { id: 'a-top', name: '前櫃', room: 'A', left: 26, top: 4, width: 42, height: 6 },

  { id: 'a-grid-1', name: '展區A1', room: 'A', left: 28, top: 14, width: 18, height: 11 },
  { id: 'a-grid-2', name: '展區A2', room: 'A', left: 48, top: 14, width: 18, height: 11 },
  { id: 'a-grid-3', name: '展區A3', room: 'A', left: 28, top: 26.5, width: 18, height: 11 },
  { id: 'a-grid-4', name: '展區A4', room: 'A', left: 48, top: 26.5, width: 18, height: 11 },

  { id: 'a-cashier', name: '收銀台', room: 'A', left: 28, top: 40, width: 18, height: 6 },
  { id: 'a-cashier-r', name: '收銀台旁', room: 'A', left: 48, top: 40, width: 18, height: 6 },

  { id: 'a-right-top', name: '門旁上', room: 'A', left: 78, top: 4, width: 14, height: 12 },
  { id: 'a-gate', name: '大門', room: 'A', left: 74, top: 20, width: 18, height: 12, assignable: false },
  { id: 'a-right-bot', name: '門旁下', room: 'A', left: 78, top: 36, width: 14, height: 10 },

  // —— B 間（紅線下）——
  { id: 'b-warehouse', name: '倉庫', room: 'B', left: 6, top: 51, width: 16, height: 9, assignable: false },
  { id: 'b-side-1', name: '側櫃1', room: 'B', left: 6, top: 62, width: 12, height: 6 },
  { id: 'b-side-2', name: '側櫃2', room: 'B', left: 6, top: 69, width: 12, height: 6 },
  { id: 'b-side-3', name: '側櫃3', room: 'B', left: 6, top: 76, width: 12, height: 6 },
  { id: 'b-rest', name: '休息室', room: 'B', left: 6, top: 88, width: 16, height: 8, assignable: false },

  { id: 'b-top-l', name: '中區上左', room: 'B', left: 28, top: 51, width: 16, height: 6 },
  { id: 'b-top-r', name: '中區上右', room: 'B', left: 46, top: 51, width: 22, height: 6 },

  { id: 'b-mid-1', name: '長桌1', room: 'B', left: 28, top: 62, width: 40, height: 6 },
  { id: 'b-mid-2', name: '長桌2', room: 'B', left: 28, top: 72, width: 40, height: 6 },

  { id: 'b-round-1', name: '圓桌1', room: 'B', left: 74, top: 52, width: 16, height: 14, shape: 'circle' },
  { id: 'b-round-2', name: '圓桌2', room: 'B', left: 74, top: 70, width: 16, height: 14, shape: 'circle' },

  // 底櫃：休息室右側一路接到右下角（5 格）
  { id: 'b-bot-1', name: '底櫃1', room: 'B', left: 24, top: 88, width: 13.2, height: 8 },
  { id: 'b-bot-2', name: '底櫃2', room: 'B', left: 37.2, top: 88, width: 13.2, height: 8 },
  { id: 'b-bot-3', name: '底櫃3', room: 'B', left: 50.4, top: 88, width: 13.2, height: 8 },
  { id: 'b-bot-4', name: '底櫃4', room: 'B', left: 63.6, top: 88, width: 13.2, height: 8 },
  { id: 'b-bot-5', name: '底櫃5', room: 'B', left: 76.8, top: 88, width: 15.2, height: 8 },
]

/** 紅線位置（%） */
export const RED_LINE_TOP = 48

const MIN_ZONE = 3

function asFinite(n: unknown, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback
}

function clampZoneGeom(
  left: number,
  top: number,
  width: number,
  height: number,
): Pick<CleaningZone, 'left' | 'top' | 'width' | 'height'> {
  const w = Math.max(MIN_ZONE, Math.min(100, width))
  const h = Math.max(MIN_ZONE, Math.min(100, height))
  const l = Math.max(0, Math.min(100 - w, left))
  const t = Math.max(0, Math.min(100 - h, top))
  return {
    left: Math.round(l * 100) / 100,
    top: Math.round(t * 100) / 100,
    width: Math.round(w * 100) / 100,
    height: Math.round(h * 100) / 100,
  }
}

export function normalizeCleaningZone(
  raw: Partial<CleaningZone> | null | undefined,
  fallback?: CleaningZone,
): CleaningZone | null {
  if (!raw || typeof raw.id !== 'string' || !raw.id) return null
  const name =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim()
      : (fallback?.name ?? '區塊')
  const room: CleaningRoom =
    raw.room === 'A' || raw.room === 'B'
      ? raw.room
      : (fallback?.room ?? 'A')
  const geom = clampZoneGeom(
    asFinite(raw.left, fallback?.left ?? 10),
    asFinite(raw.top, fallback?.top ?? 10),
    asFinite(raw.width, fallback?.width ?? 12),
    asFinite(raw.height, fallback?.height ?? 8),
  )
  const shape = raw.shape === 'circle' || fallback?.shape === 'circle' ? 'circle' as const : undefined
  const assignable =
    raw.assignable === false || fallback?.assignable === false ? false : undefined
  return {
    id: raw.id,
    name,
    room,
    ...geom,
    ...(shape ? { shape } : {}),
    ...(assignable === false ? { assignable: false } : {}),
  }
}

export function roomForTop(top: number, height: number): CleaningRoom {
  return top + height / 2 < RED_LINE_TOP ? 'A' : 'B'
}

export function loadCleaningConfig(): CleaningConfig {
  try {
    const raw =
      persist.getItem(STORAGE_KEY) ??
      persist.getItem('work-schedule:cleaning:v8') ??
      persist.getItem('work-schedule:cleaning:v7') ??
      persist.getItem('work-schedule:cleaning:v6')
    if (!raw) {
      return { zones: structuredClone(DEFAULT_ZONES), assignments: {} }
    }
    const parsed = JSON.parse(raw) as Partial<CleaningConfig>
    const defaultsById = new Map(DEFAULT_ZONES.map((z) => [z.id, z]))
    const savedList = Array.isArray(parsed.zones) ? parsed.zones : []
    const zones =
      savedList.length > 0
        ? savedList
            .map((z) =>
              normalizeCleaningZone(
                z as Partial<CleaningZone>,
                defaultsById.get((z as CleaningZone)?.id),
              ),
            )
            .filter((z): z is CleaningZone => Boolean(z))
        : structuredClone(DEFAULT_ZONES)

    const assignableIds = new Set(
      zones.filter((z) => z.assignable !== false).map((z) => z.id),
    )
    const assignments: Record<string, string> = {}
    if (parsed.assignments && typeof parsed.assignments === 'object') {
      for (const [zid, sid] of Object.entries(parsed.assignments)) {
        if (assignableIds.has(zid) && typeof sid === 'string' && sid) {
          assignments[zid] = sid
        }
      }
    }
    return { zones, assignments }
  } catch {
    return { zones: structuredClone(DEFAULT_ZONES), assignments: {} }
  }
}

export function saveCleaningConfig(config: CleaningConfig): void {
  persist.setItem(
    STORAGE_KEY,
    JSON.stringify({
      zones: config.zones.map((z) => ({
        id: z.id,
        name: z.name,
        room: z.room,
        left: z.left,
        top: z.top,
        width: z.width,
        height: z.height,
        ...(z.shape ? { shape: z.shape } : {}),
        ...(z.assignable === false ? { assignable: false } : {}),
      })),
      assignments: config.assignments,
    }),
  )
}

export function resetCleaningConfig(): CleaningConfig {
  const next = {
    zones: structuredClone(DEFAULT_ZONES),
    assignments: {},
  }
  saveCleaningConfig(next)
  return next
}

/** 新增可編輯區塊（位置可再拖動調整） */
export function createCleaningZone(partial?: Partial<CleaningZone>): CleaningZone {
  const width = asFinite(partial?.width, 14)
  const height = asFinite(partial?.height, 8)
  const left = asFinite(partial?.left, 38)
  const top = asFinite(partial?.top, 18)
  const geom = clampZoneGeom(left, top, width, height)
  const name =
    typeof partial?.name === 'string' && partial.name.trim()
      ? partial.name.trim()
      : '新區塊'
  const zone: CleaningZone = {
    id:
      typeof partial?.id === 'string' && partial.id
        ? partial.id
        : `zone-${crypto.randomUUID().slice(0, 8)}`,
    name,
    room: partial?.room === 'A' || partial?.room === 'B' ? partial.room : roomForTop(geom.top, geom.height),
    ...geom,
  }
  if (partial?.shape === 'circle') zone.shape = 'circle'
  if (partial?.assignable === false) zone.assignable = false
  return zone
}

export { clampZoneGeom, MIN_ZONE }

export const STAFF_PALETTE = [
  '#3fad8c',
  '#7ec8e3',
  '#ff8f6b',
  '#c4b5fd',
  '#e85d75',
  '#ffd56a',
  '#2a8f72',
  '#6b8cae',
  '#e6a0c4',
  '#8fbc8f',
]

export function staffColor(index: number): string {
  return STAFF_PALETTE[index % STAFF_PALETTE.length]
}
