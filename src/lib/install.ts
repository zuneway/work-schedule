/** GitHub Releases：Windows 桌面版下載 */
export const DESKTOP_RELEASES_URL =
  'https://github.com/zuneway/work-schedule/releases/latest'

export const DESKTOP_SETUP_URL =
  'https://github.com/zuneway/work-schedule/releases/latest/download/WorkSchedule-Setup.exe'

export const DESKTOP_PORTABLE_URL =
  'https://github.com/zuneway/work-schedule/releases/latest/download/WorkSchedule-Portable.exe'

export const WEB_APP_URL = 'https://zuneway.github.io/work-schedule/'

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false
  const mq = window.matchMedia?.('(display-mode: standalone)')?.matches
  const ios = 'standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  return Boolean(mq || ios)
}

export function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const webkit = /WebKit/.test(ua)
  const criOS = /CriOS/.test(ua)
  const fxIOS = /FxiOS/.test(ua)
  return iOS && webkit && !criOS && !fxIOS
}

export function platformHint(): 'ios' | 'android' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop'
  const ua = navigator.userAgent
  if (/Android/i.test(ua)) return 'android'
  if (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ) {
    return 'ios'
  }
  return 'desktop'
}
