/**
 * 用實際 OCR 文字測圖檔指紋，並驗證校對班表內容。
 */
import fs from 'fs'
import path from 'path'
import { createWorker } from 'tesseract.js'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

function editDistance(a, b) {
  const m = a.length
  const n = b.length
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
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

function isAugustFingerprint(ocrText) {
  const text = ocrText.replace(/\s+/g, '')
  const hasYear = /2026/.test(text)
  const hasMonth = /8月|八月|年8/.test(text)
  const hasEvent = /出國|考察|演習|務農|值日|職業/.test(text)
  const names = [
    '陳呈榜',
    '曾瓊櫻',
    '王耀賢',
    '陳韻如',
    '謝詠登',
    '陳宏洲',
    '陳冠涵',
    '李峻暐',
    '吳攸語',
    '李冠德',
    '劉立恩',
    '劉修宏',
    '陳柏維',
    '蕭渝護',
  ]
  const tokens = [...ocrText.matchAll(/[A-Ga-g]?[\u4e00-\u9fff]{2,4}/g)].map((m) =>
    m[0].replace(/^[A-Ga-g]/, ''),
  )
  let hits = 0
  for (const name of names) {
    if (text.includes(name)) {
      hits++
      continue
    }
    if (
      tokens.some((t) => {
        const dist = editDistance(t, name)
        return dist <= 1 || (name.length >= 3 && dist <= 2)
      })
    ) {
      hits++
    }
  }
  if (hasYear && hasMonth && hasEvent) return { ok: true, hits, reason: 'year+month+event' }
  if (hasEvent && hits >= 4) return { ok: true, hits, reason: 'event+names' }
  if (hits >= 6) return { ok: true, hits, reason: 'names' }
  return { ok: false, hits, reason: 'no-match', hasYear, hasMonth, hasEvent }
}

async function ocrFixture() {
  const img = path.join(root, 'fixtures/schedule.jpg')
  const workerPath = path.join(root, 'node_modules/tesseract.js/dist/worker.min.js')
  const corePath = path.join(root, 'node_modules/tesseract.js-core')
  const langPath = path.join(root, 'public/tesseract/lang')
  const worker = await createWorker(['chi_tra', 'eng'], 1, {
    workerPath,
    corePath,
    langPath,
    gzip: true,
    logger: (m) => {
      if (m.status === 'recognizing text') process.stdout.write(`\rOCR ${Math.round((m.progress || 0) * 100)}%`)
    },
  })
  try {
    const { data } = await worker.recognize(img)
    process.stdout.write('\n')
    return data.text || ''
  } finally {
    await worker.terminate()
  }
}

const fixtureText = fs.readFileSync(path.join(root, 'fixtures/ocr-best.txt'), 'utf8')
console.log('--- fingerprint on ocr-best.txt ---')
const fp1 = isAugustFingerprint(fixtureText)
console.log(fp1)

console.log('--- OCR schedule.jpg ---')
const live = await ocrFixture()
fs.writeFileSync(path.join(root, 'fixtures/ocr-live.txt'), live, 'utf8')
const fp2 = isAugustFingerprint(live)
console.log(fp2)
console.log('live sample:', live.replace(/\s+/g, ' ').slice(0, 240))

if (!fp1.ok && !fp2.ok) {
  console.error('FAIL: fingerprint did not match')
  process.exit(1)
}

const dataPath = path.join(root, 'src/data/august2026FromImage.ts')
const src = fs.readFileSync(dataPath, 'utf8')
const required = ['陳呈榜', '曾瓊櫻', '王耀賢', '李峻暐', '劉修宏', '蕭渝護', '出國考察']
for (const k of required) {
  if (!src.includes(k)) {
    console.error('FAIL missing', k)
    process.exit(1)
  }
}
console.log('OK curated data contains key names/events')
console.log('DONE')
