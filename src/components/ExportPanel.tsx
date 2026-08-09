import { useState } from 'react'
import { Download, FileSpreadsheet, Image as ImageIcon, Printer } from 'lucide-react'
import {
  buildScheduleExportPng,
  exportScheduleToExcel,
  exportScheduleToImage,
  printScheduleImage,
} from '../lib/exportSchedule'
import type { ScheduleMonth } from '../lib/types'
import { PrintPreviewModal } from './PrintPreviewModal'

interface Props {
  schedule: ScheduleMonth
  onToast: (msg: string) => void
}

export function ExportPanel({ schedule, onToast }: Props) {
  const [busy, setBusy] = useState<'image' | 'excel' | 'print' | null>(null)
  const [printPreviewUrl, setPrintPreviewUrl] = useState<string | null>(null)

  async function run(kind: 'image' | 'excel', work: () => void | Promise<void>) {
    if (busy) return
    setBusy(kind)
    try {
      await work()
      if (kind === 'image') onToast('已下載班表圖檔')
      else onToast('已下載 Excel 檔')
    } catch (e) {
      console.error('[export] failed', e)
      onToast(e instanceof Error ? e.message : '匯出失敗')
    } finally {
      setBusy(null)
    }
  }

  async function openPrintPreview() {
    if (busy) return
    setBusy('print')
    try {
      const url = await buildScheduleExportPng(schedule)
      setPrintPreviewUrl(url)
      onToast('已產生列印預覽')
    } catch (e) {
      console.error('[print preview] failed', e)
      onToast(e instanceof Error ? e.message : '預覽失敗')
    } finally {
      setBusy(null)
    }
  }

  async function confirmPrint() {
    if (!printPreviewUrl || busy) return
    setBusy('print')
    try {
      await printScheduleImage(printPreviewUrl)
      onToast('已開啟列印視窗')
    } catch (e) {
      console.error('[print] failed', e)
      onToast(e instanceof Error ? e.message : '列印失敗')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="anim-pop space-y-5">
      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <h2 className="font-display text-2xl text-mint-deep flex items-center gap-2">
          <Download size={22} />
          匯出班表
        </h2>
        <p className="text-sm text-ink/60 mt-1 mb-5">
          匯出圖檔／Excel，或先在 App 內預覽再列印（適用 Win11 系統預覽常失效）。
        </p>

        <div className="grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => void run('image', () => exportScheduleToImage(schedule))}
            className="rounded-3xl border border-line bg-mist px-4 py-5 text-left hover:bg-foam disabled:opacity-50"
          >
            <ImageIcon className="text-mint-deep mb-2" size={22} />
            <p className="font-medium">匯出圖檔</p>
            <p className="text-xs text-ink/50 mt-1">
              {busy === 'image' ? '產生中…' : '下載 .png'}
            </p>
          </button>

          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => void run('excel', () => exportScheduleToExcel(schedule))}
            className="rounded-3xl border border-line bg-mist px-4 py-5 text-left hover:bg-foam disabled:opacity-50"
          >
            <FileSpreadsheet className="text-mint-deep mb-2" size={22} />
            <p className="font-medium">匯出 Excel</p>
            <p className="text-xs text-ink/50 mt-1">
              {busy === 'excel' ? '產生中…' : '下載 .xlsx'}
            </p>
          </button>

          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => void openPrintPreview()}
            className="rounded-3xl border border-line bg-mist px-4 py-5 text-left hover:bg-foam disabled:opacity-50"
          >
            <Printer className="text-mint-deep mb-2" size={22} />
            <p className="font-medium">影印</p>
            <p className="text-xs text-ink/50 mt-1">
              {busy === 'print' ? '產生預覽…' : '先預覽再列印'}
            </p>
          </button>
        </div>
      </section>

      <div className="rounded-2xl border border-mint/30 bg-foam px-4 py-3 text-sm text-mint-deep">
        目前班表 {schedule.staff.length} 人 · {schedule.year} 年 {schedule.month} 月
      </div>

      <PrintPreviewModal
        open={Boolean(printPreviewUrl)}
        imageUrl={printPreviewUrl}
        imageAlt={`${schedule.year}年${schedule.month}月班表預覽`}
        title="班表列印預覽"
        hint="與匯出圖檔相同（A4 橫向）。確認後會開列印視窗，Win11 可在此先看內容。"
        busy={busy === 'print'}
        onClose={() => setPrintPreviewUrl(null)}
        onConfirm={() => void confirmPrint()}
      />
    </div>
  )
}
