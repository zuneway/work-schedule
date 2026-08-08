import { useEffect, useState } from 'react'
import { Download, Monitor, Smartphone, Tablet } from 'lucide-react'
import {
  DESKTOP_PORTABLE_URL,
  DESKTOP_RELEASES_URL,
  DESKTOP_SETUP_URL,
  WEB_APP_URL,
  isIosSafari,
  isStandaloneDisplay,
  platformHint,
  type BeforeInstallPromptEvent,
} from '../lib/install'

export function InstallPanel() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(() => isStandaloneDisplay())
  const hint = platformHint()

  useEffect(() => {
    function onBip(e: Event) {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
    }
    function onInstalled() {
      setInstalled(true)
      setDeferred(null)
    }
    window.addEventListener('beforeinstallprompt', onBip)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBip)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function installPwa() {
    if (!deferred) return
    await deferred.prompt()
    await deferred.userChoice
    setDeferred(null)
  }

  return (
    <div className="anim-pop space-y-5 max-w-3xl">
      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <h2 className="font-display text-2xl text-mint-deep mb-1">安裝到裝置</h2>
        <p className="text-sm text-ink/60 mb-5">
          網頁版可安裝到手機、平板與電腦；另提供 Windows 桌面程式下載到本機。
        </p>

        {installed ? (
          <div className="rounded-2xl bg-foam px-4 py-3 text-sm text-mint-deep mb-4">
            目前已以安裝版開啟（獨立視窗／主畫面）。
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3 mb-5">
          <div className="rounded-3xl border border-line bg-mist/80 px-4 py-4">
            <Smartphone className="text-mint-deep mb-2" size={22} />
            <p className="font-medium">手機</p>
            <p className="text-xs text-ink/55 mt-1">加入主畫面，離線也能開班表</p>
          </div>
          <div className="rounded-3xl border border-line bg-mist/80 px-4 py-4">
            <Tablet className="text-mint-deep mb-2" size={22} />
            <p className="font-medium">平板</p>
            <p className="text-xs text-ink/55 mt-1">全螢幕操作，適合排班編輯</p>
          </div>
          <div className="rounded-3xl border border-line bg-mist/80 px-4 py-4">
            <Monitor className="text-mint-deep mb-2" size={22} />
            <p className="font-medium">電腦</p>
            <p className="text-xs text-ink/55 mt-1">瀏覽器安裝，或下載桌面版</p>
          </div>
        </div>

        {!installed && deferred && (
          <button
            type="button"
            onClick={() => void installPwa()}
            className="w-full rounded-2xl bg-mint px-4 py-3 text-white font-medium hover:brightness-105 mb-3"
          >
            安裝網頁 App（手機／平板／電腦）
          </button>
        )}

        {!installed && !deferred && hint === 'ios' && isIosSafari() && (
          <div className="rounded-2xl border border-peach/30 bg-peach-soft/50 px-4 py-3 text-sm text-ink/80 mb-3">
            iPhone／iPad：點底部分享 →「加入主畫面」。
          </div>
        )}

        {!installed && !deferred && hint === 'android' && (
          <div className="rounded-2xl border border-line bg-mist px-4 py-3 text-sm text-ink/70 mb-3">
            Android：用 Chrome 開啟選單 →「安裝應用程式」或「加入主畫面」。
          </div>
        )}

        {!installed && !deferred && hint === 'desktop' && (
          <div className="rounded-2xl border border-line bg-mist px-4 py-3 text-sm text-ink/70 mb-3">
            電腦 Chrome／Edge：網址列右側「安裝」圖示，或選單 →「安裝班表小幫手」。
          </div>
        )}

        <a
          href={WEB_APP_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex text-sm text-mint-deep underline underline-offset-2"
        >
          開啟線上網頁版
        </a>
      </section>

      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <h2 className="font-display text-2xl text-mint-deep flex items-center gap-2 mb-1">
          <Download size={22} />
          Windows 桌面版
        </h2>
        <p className="text-sm text-ink/60 mb-4">下載安裝到本機主機，不需瀏覽器也能使用。</p>

        <div className="grid gap-3 sm:grid-cols-2">
          <a
            href={DESKTOP_SETUP_URL}
            className="rounded-3xl border border-line bg-mist px-4 py-5 hover:bg-foam transition"
          >
            <p className="font-medium">安裝版（Setup）</p>
            <p className="text-xs text-ink/50 mt-1">建議一般使用 · WorkSchedule-Setup.exe</p>
          </a>
          <a
            href={DESKTOP_PORTABLE_URL}
            className="rounded-3xl border border-line bg-mist px-4 py-5 hover:bg-foam transition"
          >
            <p className="font-medium">免安裝版（Portable）</p>
            <p className="text-xs text-ink/50 mt-1">解壓即用 · WorkSchedule-Portable.exe</p>
          </a>
        </div>

        <a
          href={DESKTOP_RELEASES_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex mt-4 text-sm text-mint-deep underline underline-offset-2"
        >
          查看所有發行版本
        </a>
      </section>
    </div>
  )
}
