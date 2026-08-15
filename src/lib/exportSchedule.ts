import { toCanvas } from 'html-to-image'
import { nextDownloadFilename, scheduleExportBaseName } from './downloadName'
import { exportScheduleToExcel } from './importExcel'
import { printImageDataUrl } from './printImage'
import type { ScheduleMonth } from './types'

export { exportScheduleToExcel }

const EXPORT_ROOT_ID = 'schedule-export-root'
const BOARD_PANEL_ID = 'board-panel'

/** A4 橫向 @ 300dpi（清楚可印） */
const A4_LANDSCAPE = {
  w: Math.round((297 / 25.4) * 300),
  h: Math.round((210 / 25.4) * 300),
} as const

/** 匯出四周白邊 1cm @ 300dpi */
const EXPORT_MARGIN_PX = Math.round((1 / 25.4) * 300)

function waitFrames(n = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left <= 0) resolve()
      else requestAnimationFrame(() => step(left - 1))
    }
    step(n)
  })
}

type StyleSnapshot = {
  el: HTMLElement
  cssText: string
  scrollLeft: number
  scrollTop: number
}

/** 依目前表格尺寸展開捲動區 */
function syncCaptureScrollSize(root: HTMLElement) {
  const scrollers = root.querySelectorAll<HTMLElement>('.schedule-scroll')
  const table = root.querySelector('table')
  const w = Math.ceil(Math.max(table?.scrollWidth ?? 0, root.scrollWidth, root.offsetWidth))
  const h = Math.ceil(Math.max(table?.scrollHeight ?? 0, root.scrollHeight, root.offsetHeight))
  for (const el of scrollers) {
    el.style.width = `${w}px`
    el.style.height = `${h}px`
  }
}

/** 展開捲動區，避免匯出只截到可視範圍或帶出拖動條 */
function expandForCapture(root: HTMLElement): () => void {
  const snaps: StyleSnapshot[] = []
  const scrollers = root.querySelectorAll<HTMLElement>('.schedule-scroll')

  for (const el of scrollers) {
    snaps.push({
      el,
      cssText: el.style.cssText,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    })
    el.scrollLeft = 0
    el.scrollTop = 0
    el.style.overflow = 'visible'
    el.style.maxWidth = 'none'
    el.style.maxHeight = 'none'
    el.style.width = 'max-content'
    el.style.height = 'auto'
  }

  syncCaptureScrollSize(root)

  return () => {
    for (const s of snaps) {
      s.el.style.cssText = s.cssText
      s.el.scrollLeft = s.scrollLeft
      s.el.scrollTop = s.scrollTop
    }
  }
}

const EXPORT_ROW_MIN = 16
const EXPORT_ROW_MAX = 56

/** 套用匯出列高／字級／徽章尺寸（CSS 變數） */
function applyExportRowMetrics(root: HTMLElement, rowH: number) {
  const h = Math.max(EXPORT_ROW_MIN, Math.min(EXPORT_ROW_MAX, Math.round(rowH)))
  const eventH = Math.max(16, Math.round(h * 0.95))
  const badge = Math.max(12, Math.min(32, h - 8))
  const eventFont = Math.max(9, Math.min(14, Math.round(eventH * 0.42)))
  const nameFont = Math.max(10, Math.min(15, Math.round(h * 0.46)))
  const groupFont = Math.max(9, Math.min(13, Math.round(h * 0.38)))
  root.style.setProperty('--export-row-h', `${h}px`)
  root.style.setProperty('--export-event-h', `${eventH}px`)
  root.style.setProperty('--export-badge', `${badge}px`)
  root.style.setProperty('--export-event-font', `${eventFont}px`)
  root.style.setProperty('--export-name-font', `${nameFont}px`)
  root.style.setProperty('--export-group-font', `${groupFont}px`)
}

function measureExportSize(root: HTMLElement) {
  const table = root.querySelector('table')
  const w = Math.max(1, root.scrollWidth, root.offsetWidth, table?.scrollWidth ?? 0)
  const h = Math.max(1, root.scrollHeight, root.offsetHeight, table?.scrollHeight ?? 0)
  return { w, h }
}

/**
 * 自動增減列高，讓班表長寬比接近 A4 橫向（人少拉高、人多壓矮）。
 */
async function fitExportRowHeightToA4(root: HTMLElement): Promise<() => void> {
  const keys = [
    '--export-row-h',
    '--export-event-h',
    '--export-badge',
    '--export-event-font',
    '--export-name-font',
    '--export-group-font',
  ] as const
  const prev = Object.fromEntries(keys.map((k) => [k, root.style.getPropertyValue(k)]))

  const a4Aspect = A4_LANDSCAPE.w / A4_LANDSCAPE.h
  let lo = EXPORT_ROW_MIN
  let hi = EXPORT_ROW_MAX
  let best = 28
  let bestScore = Number.POSITIVE_INFINITY

  for (let i = 0; i < 10; i++) {
    const mid = Math.round((lo + hi) / 2)
    applyExportRowMetrics(root, mid)
    syncCaptureScrollSize(root)
    await waitFrames(2)

    const { w, h } = measureExportSize(root)
    const aspect = w / h
    const score = Math.abs(aspect - a4Aspect)
    if (score < bestScore) {
      bestScore = score
      best = mid
    }

    // 太高（偏直）→ 減列高；太扁（偏橫）→ 增列高
    if (aspect < a4Aspect) hi = mid - 1
    else lo = mid + 1
    if (lo > hi) break
  }

  applyExportRowMetrics(root, best)
  syncCaptureScrollSize(root)
  await waitFrames(2)

  return () => {
    for (const k of keys) {
      const v = prev[k]
      if (v) root.style.setProperty(k, v)
      else root.style.removeProperty(k)
    }
  }
}

/** 暫時讓班表面板可量測（即使目前在其他分頁） */
async function withBoardReady<T>(fn: (root: HTMLElement) => Promise<T>): Promise<T> {
  const panel = document.getElementById(BOARD_PANEL_ID)
  const root = document.getElementById(EXPORT_ROOT_ID)
  if (!panel || !root) {
    throw new Error('找不到班表畫面，請先到「班表」確認有內容。')
  }

  const prev = {
    className: panel.className,
    cssText: panel.style.cssText,
  }

  panel.classList.remove('hidden')
  panel.style.position = 'fixed'
  panel.style.left = '-12000px'
  panel.style.top = '0'
  panel.style.width = 'max-content'
  panel.style.height = 'auto'
  panel.style.maxWidth = 'none'
  panel.style.maxHeight = 'none'
  panel.style.zIndex = '-1'
  panel.style.pointerEvents = 'none'
  panel.style.overflow = 'visible'

  await waitFrames(2)
  try {
    return await fn(root)
  } finally {
    panel.className = prev.className
    panel.style.cssText = prev.cssText
  }
}

/** 裁掉四周近白像素，去掉匯出白邊 */
function trimWhiteEdges(source: HTMLCanvasElement, threshold = 250): HTMLCanvasElement {
  const ctx = source.getContext('2d', { willReadFrequently: true })
  if (!ctx) return source
  const { width: w, height: h } = source
  if (w < 2 || h < 2) return source

  const { data } = ctx.getImageData(0, 0, w, h)
  const isInk = (i: number) => {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const a = data[i + 3]
    return a > 8 && (r < threshold || g < threshold || b < threshold)
  }

  let top = 0
  let bottom = h - 1
  let left = 0
  let right = w - 1

  outerTop: for (; top < h; top++) {
    for (let x = 0; x < w; x++) if (isInk((top * w + x) * 4)) break outerTop
  }
  outerBottom: for (; bottom >= top; bottom--) {
    for (let x = 0; x < w; x++) if (isInk((bottom * w + x) * 4)) break outerBottom
  }
  outerLeft: for (; left < w; left++) {
    for (let y = top; y <= bottom; y++) if (isInk((y * w + left) * 4)) break outerLeft
  }
  outerRight: for (; right >= left; right--) {
    for (let y = top; y <= bottom; y++) if (isInk((y * w + right) * 4)) break outerRight
  }

  const tw = right - left + 1
  const th = bottom - top + 1
  if (tw <= 0 || th <= 0 || (tw === w && th === h && left === 0 && top === 0)) {
    return source
  }

  const out = document.createElement('canvas')
  out.width = tw
  out.height = th
  const octx = out.getContext('2d')
  if (!octx) return source
  octx.fillStyle = '#ffffff'
  octx.fillRect(0, 0, tw, th)
  octx.drawImage(source, left, top, tw, th, 0, 0, tw, th)
  return out
}

/**
 * 裁齊內容後等比縮放到 A4 內緣（預留四周 1cm），再輸出含 1cm 白邊的圖。
 */
function toA4LandscapePng(source: HTMLCanvasElement): string {
  const trimmed = trimWhiteEdges(source)
  const margin = EXPORT_MARGIN_PX
  const { w: pageW, h: pageH } = A4_LANDSCAPE
  const innerW = Math.max(1, pageW - margin * 2)
  const innerH = Math.max(1, pageH - margin * 2)
  const scale = Math.min(innerW / trimmed.width, innerH / trimmed.height)
  const dw = Math.max(1, Math.round(trimmed.width * scale))
  const dh = Math.max(1, Math.round(trimmed.height * scale))

  const out = document.createElement('canvas')
  out.width = dw + margin * 2
  out.height = dh + margin * 2
  const ctx = out.getContext('2d')
  if (!ctx) throw new Error('無法建立匯出畫布')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(trimmed, margin, margin, dw, dh)
  return out.toDataURL('image/png')
}

/**
 * 產生與「匯出圖檔」相同的 PNG（A4 比例、自動列高、四周 1cm 白邊）。
 */
export async function buildScheduleExportPng(_schedule: ScheduleMonth): Promise<string> {
  return withBoardReady(async (root) => {
    root.classList.add('is-exporting', 'is-a4-export')
    const restoreScroll = expandForCapture(root)
    const restoreRows = await fitExportRowHeightToA4(root)
    await waitFrames(2)
    try {
      const { w: naturalW, h: naturalH } = measureExportSize(root)

      const source = await toCanvas(root, {
        cacheBust: true,
        pixelRatio: 3,
        backgroundColor: '#ffffff',
        width: naturalW,
        height: naturalH,
        style: {
          transform: 'none',
          width: `${naturalW}px`,
          height: `${naturalH}px`,
        },
        filter: (node) => {
          if (!(node instanceof HTMLElement)) return true
          return !node.classList.contains('no-export')
        },
      })

      return toA4LandscapePng(source)
    } finally {
      restoreRows()
      restoreScroll()
      root.classList.remove('is-exporting', 'is-a4-export')
    }
  })
}

/** 下載班表圖檔（與預覽／列印同一套畫面） */
export async function exportScheduleToImage(schedule: ScheduleMonth): Promise<void> {
  const dataUrl = await buildScheduleExportPng(schedule)
  const a = document.createElement('a')
  a.download = nextDownloadFilename(scheduleExportBaseName(schedule.year, schedule.month), 'png')
  a.href = dataUrl
  a.click()
}

/**
 * 以圖檔方式列印（A4 橫向）。
 * 會開可見列印視窗，避免 Win11 隱藏 iframe 沒預覽。
 */
export async function printScheduleImage(dataUrl: string): Promise<void> {
  await printImageDataUrl(dataUrl, {
    title: '班表列印',
    orientation: 'landscape',
  })
}

/** A4 橫向列印：先壓扁版面，再依實際尺寸縮放到一頁 */
const A4_PRINT_CSS = `
@page {
  size: A4 landscape;
  margin: 6mm;
}
html, body {
  margin: 0;
  padding: 0;
  background: #fff !important;
  color: #1f2a2e;
  font-family: "Noto Sans TC", "Microsoft JhengHei", sans-serif;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
  overflow: hidden;
}
* { box-sizing: border-box; }
#print-viewport {
  width: 285mm; /* 297 - 12 */
  height: 198mm; /* 210 - 12 */
  overflow: hidden;
  position: relative;
}
#print-sheet {
  width: max-content;
  max-width: none;
  transform-origin: top left;
  padding: 0 !important;
  background: #fff !important;
  border-radius: 0 !important;
}
#print-sheet .schedule-scroll {
  overflow: visible !important;
  width: max-content !important;
  max-width: none !important;
  height: auto !important;
  border: 0.4pt solid #b7cfc4 !important;
  border-radius: 2px !important;
  box-shadow: none !important;
  background: #fff !important;
}
#print-sheet table {
  width: auto !important;
  min-width: 0 !important;
  border-collapse: collapse !important;
  font-size: 5.5pt !important;
  line-height: 1.15 !important;
}
#print-sheet th,
#print-sheet td {
  min-width: 4.2mm !important;
  width: 4.2mm !important;
  max-width: 4.2mm !important;
  padding: 0.2mm !important;
  vertical-align: middle;
  overflow: hidden;
}
#print-sheet th:first-child,
#print-sheet td:first-child {
  width: 14mm !important;
  min-width: 14mm !important;
  max-width: 14mm !important;
  text-align: left !important;
  font-size: 5.5pt !important;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding-left: 0.6mm !important;
  padding-right: 0.4mm !important;
}
#print-sheet .sticky {
  position: static !important;
  left: auto !important;
  top: auto !important;
  z-index: auto !important;
}
#print-sheet .ym-plain,
#print-sheet .no-export,
#print-sheet .no-print {
  display: none !important;
}
#print-sheet .view-export-only {
  display: flex !important;
  align-items: center;
  gap: 1px;
  max-width: 14mm;
  overflow: hidden;
}
#print-sheet .view-export-only.view-export-block {
  display: block !important;
  text-align: left;
  max-width: none;
}
#print-sheet .export-title {
  display: block !important;
  font-size: 9pt !important;
  line-height: 1.2 !important;
  white-space: nowrap !important;
  max-width: none !important;
}
#print-sheet h2 {
  font-size: 9pt !important;
  margin: 0 0 0.8mm !important;
  line-height: 1.1 !important;
  color: #2a8f72 !important;
}
#print-sheet .text-2xl,
#print-sheet .md\\:text-3xl {
  font-size: 9pt !important;
}
#print-sheet p {
  font-size: 5.5pt !important;
  margin: 0 0 0.8mm !important;
  line-height: 1.15 !important;
}
#print-sheet .min-h-11 {
  min-height: 3.6mm !important;
  height: 3.6mm !important;
}
#print-sheet .min-h-9 {
  min-height: 3mm !important;
  height: 3mm !important;
}
#print-sheet .h-7,
#print-sheet .w-7,
#print-sheet .h-8,
#print-sheet .min-w-8 {
  height: 3.2mm !important;
  width: 3.2mm !important;
  min-width: 3.2mm !important;
  min-height: 3.2mm !important;
  font-size: 5pt !important;
  padding: 0 !important;
}
#print-sheet .text-\\[8px\\],
#print-sheet .text-\\[10px\\],
#print-sheet .text-\\[11px\\],
#print-sheet .text-xs,
#print-sheet .text-sm {
  font-size: 4.5pt !important;
}
#print-sheet .font-display.text-base {
  font-size: 5.5pt !important;
}
#print-sheet .rounded-3xl,
#print-sheet .rounded-xl,
#print-sheet .rounded-lg,
#print-sheet .rounded-full {
  border-radius: 1px !important;
}
#print-sheet .space-y-4 > :not([hidden]) ~ :not([hidden]) {
  margin-top: 0.8mm !important;
}
#print-sheet .whitespace-pre-line {
  font-size: 3.8pt !important;
  line-height: 1.05 !important;
  padding: 0 !important;
}
`

function collectStylesheets(): string {
  const parts: string[] = []
  for (const node of Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))) {
    parts.push(node.outerHTML)
  }
  return parts.join('\n')
}

function prepareCloneForPrint(root: HTMLElement): HTMLElement {
  const clone = root.cloneNode(true) as HTMLElement
  clone.id = 'print-sheet'
  clone.querySelectorAll('.no-export, .no-print').forEach((el) => el.remove())
  clone.querySelectorAll('.ym-plain').forEach((el) => el.remove())
  clone.querySelectorAll('.view-export-only').forEach((el) => {
    const htmlEl = el as HTMLElement
    htmlEl.style.display = htmlEl.classList.contains('view-export-block') ? 'block' : 'flex'
  })
  clone.querySelectorAll('.schedule-scroll').forEach((el) => {
    const htmlEl = el as HTMLElement
    htmlEl.style.overflow = 'visible'
    htmlEl.style.width = 'max-content'
    htmlEl.style.maxWidth = 'none'
    htmlEl.style.height = 'auto'
  })
  const table = clone.querySelector('table')
  if (table) {
    ;(table as HTMLElement).style.width = 'auto'
    ;(table as HTMLElement).style.minWidth = '0'
  }
  return clone
}

/** 將內容等比縮小，確保整張班表落在 A4 橫向可印範圍內 */
function fitSheetToA4(doc: Document) {
  const sheet = doc.getElementById('print-sheet')
  const viewport = doc.getElementById('print-viewport')
  if (!sheet || !viewport) return

  sheet.style.removeProperty('transform')
  sheet.style.removeProperty('zoom')

  const naturalW = Math.max(sheet.scrollWidth, sheet.offsetWidth, 1)
  const naturalH = Math.max(sheet.scrollHeight, sheet.offsetHeight, 1)

  const mm = 96 / 25.4
  const pageW = 285 * mm
  const pageH = 198 * mm
  // 預留安全邊，避免印表機吃邊
  const scale = Math.min((pageW * 0.96) / naturalW, (pageH * 0.96) / naturalH, 1)

  const supportsZoom = typeof CSS !== 'undefined' && CSS.supports?.('zoom', '0.5')
  if (supportsZoom) {
    ;(sheet.style as CSSStyleDeclaration & { zoom?: string }).zoom = String(scale)
  } else {
    sheet.style.transformOrigin = 'top left'
    sheet.style.transform = `scale(${scale})`
    sheet.style.width = `${naturalW}px`
  }

  viewport.style.width = `${pageW}px`
  viewport.style.height = `${pageH}px`
}

/**
 * 用隱藏 iframe 列印 A4 橫向，避免 Win11／Edge 在對話框開啟後畫面被還原成空白。
 */
export async function printSchedule(): Promise<void> {
  const panel = document.getElementById(BOARD_PANEL_ID)
  const root = document.getElementById(EXPORT_ROOT_ID)
  if (!panel || !root) {
    throw new Error('找不到班表畫面，請先到「班表」確認有內容。')
  }

  const wasHidden = panel.classList.contains('hidden')
  const prevCss = panel.style.cssText
  const prevClass = panel.className

  panel.classList.remove('hidden')
  panel.style.position = 'fixed'
  panel.style.left = '-12000px'
  panel.style.top = '0'
  panel.style.width = 'max-content'
  panel.style.zIndex = '-1'
  panel.style.pointerEvents = 'none'

  document.body.classList.add('printing-schedule', 'is-exporting')
  const restoreScroll = expandForCapture(root)
  await waitFrames(3)

  const clone = prepareCloneForPrint(root)
  const iframe = document.createElement('iframe')
  iframe.setAttribute('title', 'print-schedule')
  // 需有實際寬高才能正確量測後縮放；放畫面外避免閃爍
  iframe.style.cssText =
    'position:fixed;left:-10000px;top:0;width:1200px;height:900px;border:0;opacity:0;pointer-events:none;'
  document.body.appendChild(iframe)

  const doc = iframe.contentDocument
  const win = iframe.contentWindow
  if (!doc || !win) {
    iframe.remove()
    restoreScroll()
    document.body.classList.remove('printing-schedule', 'is-exporting')
    panel.className = prevClass
    panel.style.cssText = prevCss
    if (wasHidden) panel.classList.add('hidden')
    throw new Error('無法建立列印預覽')
  }

  doc.open()
  doc.write(`<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<base href="${document.baseURI}" />
<title>班表列印</title>
${collectStylesheets()}
<style>${A4_PRINT_CSS}</style>
</head>
<body><div id="print-viewport">${clone.outerHTML}</div></body>
</html>`)
  doc.close()

  await new Promise<void>((resolve) => {
    const done = () => resolve()
    if (doc.readyState === 'complete') {
      requestAnimationFrame(() => requestAnimationFrame(done))
    } else {
      iframe.addEventListener('load', () => requestAnimationFrame(() => requestAnimationFrame(done)), {
        once: true,
      })
      window.setTimeout(done, 800)
    }
  })

  // 等字型／樣式套用後再量測縮放
  await waitFrames(3)
  fitSheetToA4(doc)
  await waitFrames(2)

  const cleanup = () => {
    restoreScroll()
    document.body.classList.remove('printing-schedule', 'is-exporting')
    panel.className = prevClass
    panel.style.cssText = prevCss
    if (wasHidden) panel.classList.add('hidden')
    iframe.remove()
    win.removeEventListener('afterprint', cleanup)
  }

  win.addEventListener('afterprint', cleanup)
  try {
    win.focus()
    win.print()
  } catch (e) {
    cleanup()
    throw e
  }
  // 若瀏覽器不觸發 afterprint，較長後備清理（勿在對話框開啟後立刻還原）
  window.setTimeout(cleanup, 60_000)
}
