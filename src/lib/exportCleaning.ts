import { toPng } from 'html-to-image'
import { nextDownloadFilename } from './downloadName'
import { printImageDataUrl } from './printImage'

const ROOT_ID = 'cleaning-export-root'

function waitFrames(n = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left <= 0) resolve()
      else requestAnimationFrame(() => step(left - 1))
    }
    step(n)
  })
}

export function cleaningExportBaseName(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}-清潔區域圖`
}

export async function buildCleaningExportPng(root?: HTMLElement | null): Promise<string> {
  const el = root ?? document.getElementById(ROOT_ID)
  if (!el) throw new Error('找不到清潔區域圖')

  el.classList.add('is-cleaning-export')
  await waitFrames(3)
  try {
    return await toPng(el, {
      pixelRatio: 2,
      cacheBust: true,
      backgroundColor: '#faf8f4',
    })
  } finally {
    el.classList.remove('is-cleaning-export')
  }
}

export async function exportCleaningMapPng(root?: HTMLElement | null): Promise<void> {
  const dataUrl = await buildCleaningExportPng(root)
  const a = document.createElement('a')
  a.download = nextDownloadFilename(cleaningExportBaseName(), 'png')
  a.href = dataUrl
  a.click()
}

export async function printCleaningMap(dataUrl: string): Promise<void> {
  await printImageDataUrl(dataUrl, {
    title: '清潔區域圖列印',
    orientation: 'portrait',
  })
}
