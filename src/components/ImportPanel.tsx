import { useEffect, useRef, useState } from 'react'
import { importScheduleFromExcel } from '../lib/importExcel'
import { importScheduleFromImage } from '../lib/importImage'
import { importScheduleFromText } from '../lib/importText'
import type { ScheduleMonth } from '../lib/types'

interface Props {
  schedule: ScheduleMonth
  canUndo: boolean
  onUndoImport: () => void
  onImported: (imported: ScheduleMonth) => boolean
}

export function ImportPanel({ schedule, canUndo, onUndoImport, onImported }: Props) {
  const excelRef = useRef<HTMLInputElement>(null)
  const imageRef = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)
  const previewUrlRef = useRef<string | null>(null)

  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(
    '最快：Excel 選取姓名與班別 → Ctrl+C → 貼下方 → 按「立刻套用」。',
  )
  const [pasteText, setPasteText] = useState('')
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [pendingImage, setPendingImage] = useState<File | null>(null)

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    }
  }, [])

  function revokePreview() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    setImagePreview(null)
    setPendingImage(null)
  }

  async function runImport(label: string, work: () => Promise<ScheduleMonth> | ScheduleMonth) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setMsg(`${label}…`)
    try {
      const imported = await work()
      console.info('[import] parsed staff', imported.staff.length, imported.staff.map((s) => s.name))
      const ok = onImported(imported)
      if (ok) {
        setPasteText('')
        revokePreview()
        if (excelRef.current) excelRef.current.value = ''
        if (imageRef.current) imageRef.current.value = ''
        setMsg(`已套用到班表。可繼續留在此頁，或到「班表」查看。`)
      } else {
        setMsg('套用失敗：沒有人員資料。')
      }
    } catch (e) {
      console.error('[import] failed', e)
      setMsg(e instanceof Error ? e.message : '匯入失敗')
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  function applyPaste() {
    const text = pasteText.trim()
    if (!text) {
      setMsg('請先貼上從 Excel 複製的內容。')
      return
    }
    void runImport('解析貼上內容', () => importScheduleFromText(text))
  }

  function onExcelPicked(file: File) {
    void runImport(`讀取 Excel（${file.name}）`, () => importScheduleFromExcel(file))
  }

  function onImagePicked(file: File) {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    const url = URL.createObjectURL(file)
    previewUrlRef.current = url
    setImagePreview(url)
    setPendingImage(file)
    setMsg(`已選圖檔：${file.name}。確認預覽後按「開始辨識並套用」。`)
  }

  function applyImage() {
    if (!pendingImage) {
      setMsg('請先選擇圖檔。')
      return
    }
    const file = pendingImage
    void runImport('圖檔辨識中（可能需一分鐘）', () => importScheduleFromImage(file, setMsg))
  }

  return (
    <div className="anim-pop space-y-5">
      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <h2 className="font-display text-2xl text-mint-deep">貼上 Excel（推薦・一鍵套用）</h2>
        <p className="text-sm text-ink/60 mt-1 mb-3">
          Excel 選取範圍（含姓名欄）→ Ctrl+C → 貼到下方 → 立刻套用
        </p>
        <textarea
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text')
            if (!pasted.trim() || busyRef.current) return
            e.preventDefault()
            setPasteText(pasted)
            void runImport('解析貼上內容', () => importScheduleFromText(pasted))
          }}
          placeholder={'姓名\t1\t2\t3\t...\n王小明\t休\tA\tP\t...\n（貼上後會自動套用）'}
          className="w-full min-h-36 rounded-2xl border border-line bg-mist px-3 py-2 text-sm font-mono"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || !pasteText.trim()}
            onClick={applyPaste}
            className="rounded-2xl bg-peach px-4 py-2.5 text-white text-sm font-medium disabled:opacity-50"
          >
            立刻套用
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setPasteText('')
              setMsg('已清除貼上內容。')
            }}
            className="rounded-2xl border border-line bg-cloud px-4 py-2.5 text-sm disabled:opacity-50"
          >
            清除
          </button>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-line bg-cloud/85 p-5">
          <h2 className="font-display text-2xl text-mint-deep">匯入 Excel 檔</h2>
          <p className="text-sm text-ink/60 mt-1 mb-4">選檔後會立刻套用到班表。</p>
          <input
            ref={excelRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) onExcelPicked(f)
            }}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => excelRef.current?.click()}
              className="rounded-2xl bg-mint px-4 py-3 text-white font-medium disabled:opacity-50"
            >
              選擇並套用 Excel
            </button>
          </div>
        </section>

        <section className="rounded-3xl border border-line bg-cloud/85 p-5">
          <h2 className="font-display text-2xl text-mint-deep">圖檔偵測</h2>
          <p className="text-sm text-ink/60 mt-1 mb-4">
            支援截圖／照片辨識（內建中文引擎）。越清楚越好；辨識後請到班表核對。
          </p>
          <input
            ref={imageRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) onImagePicked(f)
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => imageRef.current?.click()}
            className="rounded-2xl bg-peach px-4 py-3 text-white font-medium disabled:opacity-50"
          >
            選擇圖檔
          </button>
          {pendingImage && imagePreview && (
            <div className="mt-4 rounded-2xl bg-mist p-4">
              <p className="text-sm break-all mb-2">{pendingImage.name}</p>
              <img
                src={imagePreview}
                alt="預覽"
                className="mb-3 max-h-40 w-full rounded-2xl object-contain bg-cloud border border-line"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={applyImage}
                  className="rounded-2xl bg-mint px-4 py-2.5 text-white text-sm font-medium disabled:opacity-50"
                >
                  開始辨識並套用
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    revokePreview()
                    if (imageRef.current) imageRef.current.value = ''
                    setMsg('已取消圖檔。')
                  }}
                  className="rounded-2xl border border-line bg-cloud px-4 py-2.5 text-sm disabled:opacity-50"
                >
                  取消
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="rounded-2xl border border-mint/30 bg-foam px-4 py-3 text-sm text-mint-deep flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-0">
          {busy && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-mint animate-pulse" />}
          {msg}
        </div>
        <span className="text-xs text-ink/50">目前班表 {schedule.staff.length} 人</span>
        {canUndo && !busy && (
          <button
            type="button"
            onClick={onUndoImport}
            className="rounded-full bg-peach-soft text-berry px-3 py-1.5 text-xs font-medium"
          >
            撤回匯入
          </button>
        )}
      </div>
    </div>
  )
}
