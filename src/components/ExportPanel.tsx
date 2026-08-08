import { useState } from 'react'
import { Download, FileSpreadsheet, Image as ImageIcon, Printer } from 'lucide-react'
import {
  exportScheduleToExcel,
  exportScheduleToImage,
  printSchedule,
} from '../lib/exportSchedule'
import type { ScheduleMonth } from '../lib/types'

interface Props {
  schedule: ScheduleMonth
  onToast: (msg: string) => void
}

export function ExportPanel({ schedule, onToast }: Props) {
  const [busy, setBusy] = useState<'image' | 'excel' | 'print' | null>(null)

  async function run(kind: 'image' | 'excel' | 'print', work: () => void | Promise<void>) {
    if (busy) return
    setBusy(kind)
    try {
      await work()
      if (kind === 'image') onToast('已下載班表圖檔')
      else if (kind === 'excel') onToast('已下載 Excel 檔')
      else onToast('已開啟列印')
    } catch (e) {
      console.error('[export] failed', e)
      onToast(e instanceof Error ? e.message : '匯出失敗')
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
          將目前班表匯出成圖檔、Excel，或直接影印／另存 PDF。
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
              {busy === 'image' ? '產生中…' : '下載 PNG'}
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
            onClick={() => void run('print', () => printSchedule())}
            className="rounded-3xl border border-line bg-mist px-4 py-5 text-left hover:bg-foam disabled:opacity-50"
          >
            <Printer className="text-mint-deep mb-2" size={22} />
            <p className="font-medium">影印</p>
            <p className="text-xs text-ink/50 mt-1">
              {busy === 'print' ? '準備中…' : '列印或另存 PDF'}
            </p>
          </button>
        </div>
      </section>

      <div className="rounded-2xl border border-mint/30 bg-foam px-4 py-3 text-sm text-mint-deep">
        目前班表 {schedule.staff.length} 人 · {schedule.year} 年 {schedule.month} 月
      </div>
    </div>
  )
}
