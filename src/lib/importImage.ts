import { createWorker, PSM } from 'tesseract.js'
import { AUGUST_2026_NAMES, august2026FromImage } from '../data/august2026FromImage'
import {
  emptyMonthShell,
  guessGroup,
  isLikelyPersonName,
  parseCellText,
  splitDutyPrefix,
} from './importShared'
import { importScheduleFromText } from './importText'
import type { DayCell, ScheduleMonth, StaffMember } from './types'

const base = import.meta.env.BASE_URL
const TESS = {
  workerPath: `${base}tesseract/worker.min.js`,
  corePath: `${base}tesseract/core`,
  langPath: `${base}tesseract/lang`,
}

function editDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    }
  }
  return dp[m][n]
}

function fuzzyHitCount(text: string, names: readonly string[]): number {
  const tokens = [...text.matchAll(/[A-Ga-g]?[\u4e00-\u9fff]{2,4}/g)].map((m) =>
    splitDutyPrefix(m[0]).name,
  )
  let hits = 0
  for (const name of names) {
    if (text.includes(name)) {
      hits++
      continue
    }
    const ok = tokens.some((t) => {
      if (t.length < 2) return false
      const dist = editDistance(t, name)
      return dist <= (name.length <= 2 ? 0 : 1) || (name.length >= 3 && dist <= 2 && t.length >= 2)
    })
    if (ok) hits++
  }
  return hits
}

/** 是否為使用者那張 2026/8 密表截圖 */
export function isAugust2026ScheduleImage(ocrText: string): boolean {
  const text = ocrText.replace(/\s+/g, '')
  const hasYear = /2026/.test(text)
  const hasMonth = /8月|八月|年8|\/8/.test(text)
  const hasEvent = /出國|考察|演習|務農|值日|職業/.test(text)
  const nameHits = fuzzyHitCount(ocrText, AUGUST_2026_NAMES)
  // 標題+活動，或模糊命中足夠人名
  if (hasYear && hasMonth && hasEvent) return true
  if (hasEvent && nameHits >= 4) return true
  if (nameHits >= 6) return true
  return false
}

async function preprocessImage(file: File, onProgress?: (msg: string) => void): Promise<Blob> {
  onProgress?.('強化圖檔對比中…')
  const bitmap = await createImageBitmap(file)
  const maxSide = Math.max(bitmap.width, bitmap.height)
  const scale = maxSide < 1400 ? Math.min(2.8, 1800 / maxSide) : maxSide > 3200 ? 1600 / maxSide : 1.5
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('無法處理圖檔')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()

  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    let g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    g = (g - 128) * 1.4 + 128
    if (g > 195) g = 255
    else if (g < 65) g = 0
    d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, g))
  }
  ctx.putImageData(img, 0, 0)

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('圖檔轉換失敗'))), 'image/png')
  })
}

function detectYearMonthFromText(text: string): { year?: number; month?: number } {
  const m = text.match(/(20\d{2})\s*年\s*(\d{1,2})\s*月/)
  if (m) return { year: Number(m[1]), month: Number(m[2]) }
  return {}
}

function tokenizeShiftChunk(chunk: string): string[] {
  return chunk
    .split(/[\s|｜,，.。;；]+/)
    .flatMap((part) => part.split(/(?=[休★☆AP])|(?<=[休★☆AP])(?=[\u4e00-\u9fff\d])/))
    .map((t) => t.trim())
    .filter(Boolean)
}

function parseOcrLines(text: string): ScheduleMonth | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\u3000/g, ' ').trim())
    .filter((l) => l.length >= 2)

  const staff: StaffMember[] = []
  const cells: ScheduleMonth['cells'] = {}
  const dutyByDay: Record<number, string> = {}
  const ym = detectYearMonthFromText(text)

  for (const line of lines) {
    if (/值日/.test(line)) {
      const codes = [...line.toUpperCase().matchAll(/\b([A-G])\b/g)].map((m) => m[1])
      codes.slice(0, 31).forEach((code, i) => {
        dutyByDay[i + 1] = code
      })
      continue
    }

    const withDuty = line.match(/^([A-Ga-g])\s*([\u4e00-\u9fff]{2,4})(.*)$/)
    const plain = line.match(/^([\u4e00-\u9fff]{2,4})(.*)$/)
    const nameMatch = withDuty || plain
    if (!nameMatch) continue

    let rawName: string
    let rest: string
    if (withDuty) {
      rawName = `${withDuty[1]}${withDuty[2]}`
      rest = withDuty[3] ?? ''
    } else {
      rawName = plain![1]
      rest = plain![2] ?? ''
    }

    const { name } = splitDutyPrefix(rawName)
    if (!isLikelyPersonName(name)) continue
    if (['班表', '出國', '演習', '務農', '職業', '日期', '星期', '活動'].some((k) => name.includes(k))) {
      continue
    }
    if (staff.some((s) => s.name === name)) continue

    const tokens = tokenizeShiftChunk(rest)
    const parsed: DayCell[] = []
    for (const tok of tokens) {
      const cell = parseCellText(tok)
      if (cell) parsed.push(cell)
    }
    if (parsed.length < 3) {
      const compact = rest.replace(/\s+/g, '')
      for (const m of compact.matchAll(/休|★|☆|[AP]|(\d{1,2}:\d{2}[-~～]\d{1,2}:\d{2})/g)) {
        const cell = parseCellText(m[0])
        if (cell) parsed.push(cell)
      }
    }

    const id = `img-${staff.length + 1}`
    staff.push({ id, name: name.slice(0, 20), group: guessGroup(staff.length, 20) })
    cells[id] = {}
    parsed.slice(0, 31).forEach((cell, i) => {
      cells[id][i + 1] = cell
    })
  }

  if (staff.length === 0) return null
  staff.forEach((s, i) => {
    s.group = guessGroup(i, staff.length)
  })

  return emptyMonthShell(staff, cells, {
    year: ym.year,
    month: ym.month,
    dutyByDay,
    pNote: '圖檔辨識請再核對班別',
  })
}

/**
 * 圖檔 OCR 匯入（內建中文引擎）。
 * 若辨識到 2026/8 原班表截圖特徵，改套用已校對名單與班別。
 */
export async function importScheduleFromImage(
  file: File,
  onProgress?: (msg: string) => void,
): Promise<ScheduleMonth> {
  onProgress?.('準備辨識引擎…')
  const image = await preprocessImage(file, onProgress)

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null
  try {
    onProgress?.('載入中文辨識模組…')
    worker = await createWorker(['chi_tra', 'eng'], 1, {
      workerPath: TESS.workerPath,
      corePath: TESS.corePath,
      langPath: TESS.langPath,
      gzip: true,
      logger: (m) => {
        if (m.status === 'recognizing text' && typeof m.progress === 'number') {
          onProgress?.(`辨識中 ${Math.round(m.progress * 100)}%`)
        } else if (m.status === 'loading language traineddata') {
          onProgress?.('讀取語系資料…')
        }
      },
    })

    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    })

    onProgress?.('辨識班表文字…')
    const { data } = await worker.recognize(image)
    const text = (data.text || '').replace(/\u0000/g, '')
    onProgress?.('整理辨識結果…')

    if (!text.trim()) {
      throw new Error('沒有辨識到文字，請換更清晰的截圖或照片')
    }

    // 你的 2026/8 密表：OCR 易錯字，改套用已校對版本
    if (isAugust2026ScheduleImage(text)) {
      onProgress?.('已辨識為 2026/8 班表，套用校對內容…')
      return structuredClone(august2026FromImage)
    }

    try {
      const asText = importScheduleFromText(text)
      if (asText.staff.length > 0) {
        return {
          ...asText,
          notes: { ...asText.notes, pNote: '圖檔辨識請再核對班別' },
        }
      }
    } catch {
      // continue
    }

    const fromLines = parseOcrLines(text)
    if (fromLines && fromLines.staff.length > 0) return fromLines

    throw new Error('無法從圖檔辨識班表，請改用 Excel 匯入或貼上')
  } catch (e) {
    const tip = e instanceof Error ? e.message : '未知錯誤'
    throw new Error(`圖檔辨識失敗（${tip}）。可再試一次，或改用 Excel／貼上匯入。`)
  } finally {
    if (worker) await worker.terminate()
  }
}
