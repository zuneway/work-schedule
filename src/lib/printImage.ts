export type PrintPageOrientation = 'landscape' | 'portrait'

function waitFrames(n = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left <= 0) resolve()
      else requestAnimationFrame(() => step(left - 1))
    }
    step(n)
  })
}

/**
 * 以「可見」列印視窗送出圖檔列印。
 * Win11／Edge 對隱藏 iframe 常不顯示系統預覽；開真實視窗可改善。
 * 建議仍先在 App 內顯示預覽圖，再呼叫此函式。
 */
export async function printImageDataUrl(
  dataUrl: string,
  options?: {
    title?: string
    orientation?: PrintPageOrientation
  },
): Promise<void> {
  const title = options?.title ?? '列印'
  const orientation = options?.orientation ?? 'landscape'
  const pageSize = orientation === 'portrait' ? 'A4 portrait' : 'A4 landscape'

  const win = window.open('', '_blank', 'noopener,noreferrer,width=1100,height=900')
  if (!win) {
    throw new Error('無法開啟列印視窗，請允許此網站的彈出視窗後再試')
  }

  win.document.open()
  win.document.write(`<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
@page { size: ${pageSize}; margin: 0; }
html, body {
  margin: 0;
  padding: 0;
  background: #fff;
  width: 100%;
  height: 100%;
}
.toolbar {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: #f3faf7;
  border-bottom: 1px solid #d5ebe3;
  font-family: "Noto Sans TC", "Microsoft JhengHei", sans-serif;
  font-size: 14px;
  color: #1f2a2e;
}
.toolbar button {
  border: 0;
  border-radius: 999px;
  padding: 8px 14px;
  background: #2a8f72;
  color: #fff;
  font-weight: 600;
  cursor: pointer;
}
.hint { color: #5a6b70; font-size: 12px; }
.sheet {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: calc(100vh - 56px);
  padding: 16px;
  box-sizing: border-box;
  background: #e8eee9;
}
img {
  display: block;
  max-width: 100%;
  max-height: calc(100vh - 96px);
  width: auto;
  height: auto;
  background: #fff;
  box-shadow: 0 8px 24px rgba(0,0,0,.12);
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
@media print {
  .toolbar { display: none !important; }
  .sheet {
    min-height: 100vh;
    padding: 0;
    background: #fff;
  }
  img {
    width: 100%;
    height: 100vh;
    max-height: none;
    object-fit: contain;
    box-shadow: none;
  }
}
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <div><strong>${escapeHtml(title)}</strong></div>
      <div class="hint">請確認畫面內容後按「列印」；Win11 可在系統列印對話框另存 PDF。</div>
    </div>
    <button type="button" id="do-print">列印</button>
  </div>
  <div class="sheet">
    <img id="print-img" src="${dataUrl}" alt="${escapeHtml(title)}" />
  </div>
  <script>
    const img = document.getElementById('print-img');
    const btn = document.getElementById('do-print');
    function goPrint() {
      window.focus();
      window.print();
    }
    btn.addEventListener('click', goPrint);
    function ready() {
      // 讓畫面先畫出來，再自動叫出列印（系統才看得到預覽內容）
      setTimeout(goPrint, 200);
    }
    if (img.complete) ready();
    else {
      img.onload = ready;
      img.onerror = ready;
    }
  </script>
</body>
</html>`)
  win.document.close()

  // 等新視窗完成載入一幀
  await waitFrames(2)
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
