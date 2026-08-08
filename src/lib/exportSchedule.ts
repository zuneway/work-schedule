import { toPng } from 'html-to-image'
import { exportScheduleToExcel } from './importExcel'
import type { ScheduleMonth } from './types'

export { exportScheduleToExcel }

const EXPORT_ROOT_ID = 'schedule-export-root'
const BOARD_PANEL_ID = 'board-panel'

function waitFrames(n = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left <= 0) resolve()
      else requestAnimationFrame(() => step(left - 1))
    }
    step(n)
  })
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
    position: panel.style.position,
    left: panel.style.left,
    top: panel.style.top,
    width: panel.style.width,
    zIndex: panel.style.zIndex,
    pointerEvents: panel.style.pointerEvents,
  }

  const wasHidden = panel.classList.contains('hidden')
  if (wasHidden) {
    panel.classList.remove('hidden')
    panel.style.position = 'fixed'
    panel.style.left = '-12000px'
    panel.style.top = '0'
    panel.style.width = 'max-content'
    panel.style.zIndex = '-1'
    panel.style.pointerEvents = 'none'
  }

  await waitFrames(2)
  try {
    return await fn(root)
  } finally {
    panel.className = prev.className
    panel.style.position = prev.position
    panel.style.left = prev.left
    panel.style.top = prev.top
    panel.style.width = prev.width
    panel.style.zIndex = prev.zIndex
    panel.style.pointerEvents = prev.pointerEvents
  }
}

export async function exportScheduleToImage(schedule: ScheduleMonth): Promise<void> {
  await withBoardReady(async (root) => {
    root.classList.add('is-exporting')
    await waitFrames(2)
    try {
      // 展開完整表格寬度，避免只截到可視區
      const dataUrl = await toPng(root, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        filter: (node) => {
          if (!(node instanceof HTMLElement)) return true
          return !node.classList.contains('no-export')
        },
      })

      const a = document.createElement('a')
      const stamp = `${schedule.year}-${String(schedule.month).padStart(2, '0')}`
      a.download = `${stamp}-班表.png`
      a.href = dataUrl
      a.click()
    } finally {
      root.classList.remove('is-exporting')
    }
  })
}

export async function printSchedule(): Promise<void> {
  const panel = document.getElementById(BOARD_PANEL_ID)
  if (!panel || !document.getElementById(EXPORT_ROOT_ID)) {
    throw new Error('找不到班表畫面，請先到「班表」確認有內容。')
  }

  document.body.classList.add('printing-schedule')
  const wasHidden = panel.classList.contains('hidden')
  if (wasHidden) panel.classList.remove('hidden')

  await waitFrames(2)

  const cleanup = () => {
    document.body.classList.remove('printing-schedule')
    if (wasHidden) panel.classList.add('hidden')
    window.removeEventListener('afterprint', cleanup)
  }
  window.addEventListener('afterprint', cleanup)

  window.print()
  // 部分瀏覽器不一定觸發 afterprint
  window.setTimeout(cleanup, 1000)
}
