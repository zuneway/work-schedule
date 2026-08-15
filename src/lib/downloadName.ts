import { persist } from './persist'

const STORAGE_KEY = 'work-schedule:download-names:v1'

type NameMap = Record<string, number>

function loadMap(): NameMap {
  try {
    const raw = persist.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as NameMap
  } catch {
    return {}
  }
}

function saveMap(map: NameMap): void {
  try {
    persist.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    /* ignore quota */
  }
}

/**
 * 同名檔自動加 -01、-02…
 * 第一次：`2026-08-班表.png`
 * 之後：`2026-08-班表-01.png`、`2026-08-班表-02.png`…
 *（瀏覽器無法讀本機檔案，以 App 內匯出紀錄判斷）
 */
export function nextDownloadFilename(baseName: string, ext: string): string {
  const cleanExt = ext.replace(/^\./, '')
  const key = `${baseName}.${cleanExt}`
  const map = loadMap()
  const used = map[key] ?? 0
  map[key] = used + 1
  saveMap(map)

  if (used === 0) return `${baseName}.${cleanExt}`
  return `${baseName}-${String(used).padStart(2, '0')}.${cleanExt}`
}

export function scheduleExportBaseName(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}-班表`
}
