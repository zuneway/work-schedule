# 班表小幫手

方便排班的網頁系統：休假先排 → 自動補 A/P、支援 Excel／圖檔匯入、特殊時段與兩段班、上班時數偵測。

## 取得方式

| 平台 | 方式 |
|------|------|
| **網頁／PWA** | https://zuneway.github.io/work-schedule/ （手機、平板、電腦可「安裝」到主畫面） |
| **Windows 桌面** | [Releases](https://github.com/zuneway/work-schedule/releases/latest) 下載 `WorkSchedule-Setup.exe` 或免安裝 `WorkSchedule-Portable.exe` |

App 內「設定 → 安裝到裝置」也有下載連結與安裝說明。

推送到 `main` 會自動部署：網頁到 GitHub Pages，Windows 桌面版到 Releases。

## 本機開發

```bash
npm install
npm run dev
```

桌面程式開發：

```bash
npm run dev:desktop
```

## 建置

```bash
# 網頁（含 PWA）
npm run build

# Windows 桌面安裝檔 → release/
npm run build:desktop
```

## 功能

- **班表**：月曆式總覽，點格子編輯
- **排班**：休假排完後一鍵自動排 A／P，可自訂規則
- **匯入**：Excel 匯入、班表圖檔 OCR
- **匯出**：圖檔、Excel、列印／PDF（含 App 內預覽）
- **時數**：上班時數加總
- **獎金**：占比與評分分配
- **清潔**：A／B 間區域分配與匯出／列印
- **設定**：快捷鍵、PWA／Windows 桌面安裝

資料存在瀏覽器或桌面版的 `localStorage`，重新整理不會消失。
