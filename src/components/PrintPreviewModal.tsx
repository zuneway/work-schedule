import { Printer, X } from 'lucide-react'

interface Props {
  open: boolean
  title?: string
  hint?: string
  imageUrl: string | null
  imageAlt?: string
  busy?: boolean
  confirmLabel?: string
  onClose: () => void
  onConfirm: () => void
}

/** App 內列印預覽（解決 Win11 系統對話框常不顯示預覽） */
export function PrintPreviewModal({
  open,
  title = '列印預覽',
  hint = '請先確認畫面，再按確認列印。Win11 也可在列印對話框另存 PDF。',
  imageUrl,
  imageAlt = '列印預覽',
  busy = false,
  confirmLabel = '確認列印',
  onClose,
  onConfirm,
}: Props) {
  if (!open || !imageUrl) return null

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose()
      }}
    >
      <div className="anim-pop flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-line bg-cloud shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <p className="font-display text-lg text-mint-deep">{title}</p>
            <p className="text-xs text-ink/50">{hint}</p>
          </div>
          <button
            type="button"
            title="關閉"
            disabled={busy}
            onClick={onClose}
            className="rounded-full p-2 text-ink/60 hover:bg-mist disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-mist/60 p-4">
          <div className="mx-auto max-w-full rounded-lg bg-white shadow-sm ring-1 ring-line/60">
            <img
              src={imageUrl}
              alt={imageAlt}
              className="mx-auto block h-auto max-h-[62vh] w-auto max-w-full"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-2xl border border-line bg-mist px-4 py-2 text-sm hover:bg-foam disabled:opacity-50"
          >
            關閉
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-mint-deep px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            <Printer size={16} />
            {busy ? '準備列印…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
