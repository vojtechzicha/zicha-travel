import { describe, it, expect } from 'vitest'
import {
  apexOriginFromCookieDomain,
  buildManifest,
  isApexHost,
  OFFLINE_PATH,
  PWA_BRIDGE_PATH,
  manualInstallGuide,
} from '@/lib/pwa'
import { serviceWorkerSource } from '@/lib/serviceWorkerSource'

describe('apexOriginFromCookieDomain', () => {
  it('derives the apex origin from the cookie domain', () => {
    expect(apexOriginFromCookieDomain('.zicha.travel')).toBe('https://zicha.travel')
  })

  it('accepts a domain without the leading dot', () => {
    expect(apexOriginFromCookieDomain('zicha.travel')).toBe('https://zicha.travel')
  })

  it('normalizes case and whitespace', () => {
    expect(apexOriginFromCookieDomain(' .Zicha.Travel ')).toBe('https://zicha.travel')
  })

  it('yields nothing when unconfigured', () => {
    expect(apexOriginFromCookieDomain(undefined)).toBeNull()
    expect(apexOriginFromCookieDomain(null)).toBeNull()
    expect(apexOriginFromCookieDomain('')).toBeNull()
  })

  it('refuses bare labels — a host-only cookie has no apex to bridge to', () => {
    expect(apexOriginFromCookieDomain('localhost')).toBeNull()
    expect(apexOriginFromCookieDomain('.')).toBeNull()
  })
})

describe('isApexHost', () => {
  it('matches the apex and its www form', () => {
    expect(isApexHost('zicha.travel', '.zicha.travel')).toBe(true)
    expect(isApexHost('www.zicha.travel', '.zicha.travel')).toBe(true)
    expect(isApexHost('Zicha.Travel', '.zicha.travel')).toBe(true)
  })

  it('never matches a chata subdomain or a lookalike host', () => {
    expect(isApexHost('lipno.zicha.travel', '.zicha.travel')).toBe(false)
    expect(isApexHost('notzicha.travel', '.zicha.travel')).toBe(false)
    expect(isApexHost('zicha.travel.example.com', '.zicha.travel')).toBe(false)
    expect(isApexHost('zicha-travel.vercel.app', '.zicha.travel')).toBe(false)
    expect(isApexHost('', '.zicha.travel')).toBe(false)
  })

  it('matches nothing when no apex is configured', () => {
    expect(isApexHost('zicha.travel', undefined)).toBe(false)
    expect(isApexHost('zicha.travel', '')).toBe(false)
    expect(isApexHost('localhost', 'localhost')).toBe(false)
  })
})

describe('buildManifest', () => {
  it('starts at the homepage on the apex and multi-chata hosts', () => {
    const manifest = buildManifest({ bridged: false })
    expect(manifest.start_url).toBe('/')
    expect(manifest.scope).toBe('/')
    expect(manifest.id).toBe('/')
    expect(manifest.display).toBe('standalone')
  })

  it('starts at the bridge on single-chata subdomains', () => {
    expect(buildManifest({ bridged: true }).start_url).toBe(PWA_BRIDGE_PATH)
  })

  it('ships regular and maskable icons in both manifest sizes', () => {
    const icons = buildManifest({ bridged: false }).icons
    const bySize = (purpose?: string) =>
      icons.filter((icon) => icon.purpose === purpose).map((icon) => icon.sizes)
    expect(bySize(undefined).sort()).toEqual(['192x192', '512x512'])
    expect(bySize('maskable').sort()).toEqual(['192x192', '512x512'])
  })

  it('labels preview installs apart from the production app', () => {
    expect(buildManifest({ bridged: false, vercelEnv: 'preview' }).name).toBe(
      'zicha.travel (preview)',
    )
    expect(buildManifest({ bridged: false, vercelEnv: 'production' }).name).toBe('zicha.travel')
    expect(buildManifest({ bridged: false }).name).toBe('zicha.travel')
  })
})

describe('serviceWorkerSource', () => {
  const source = serviceWorkerSource('abc123def4567890')

  it('bakes the build id into the worker, so every deploy changes the bytes', () => {
    expect(source).toContain('"abc123def4567890"')
    expect(serviceWorkerSource('другой')).not.toBe(source)
  })

  it('precaches and falls back to the offline page', () => {
    expect(source).toContain(`'${OFFLINE_PATH}'`)
  })

  it('claims clients and skips waiting — a new worker takes over immediately', () => {
    expect(source).toContain('skipWaiting()')
    expect(source).toContain('clients.claim()')
  })

  it('purges the personalized caches on every auth transition', () => {
    // Pages and chata payloads are cached by URL but personalized per
    // viewer — each login landing and sign-out must drop them, or an
    // offline fetch could serve the previous account's data.
    for (const path of [
      '/api/auth/logout',
      '/api/auth/callback',
      '/api/auth/magic-link/verify',
      '/api/users/login',
      '/api/users/logout',
    ]) {
      expect(source).toContain(`'${path}'`)
    }
    expect(source).toContain('caches.delete(PAGE_CACHE)')
    expect(source).toContain('caches.delete(DATA_CACHE)')
  })

  it('keeps the offline precache out of the purged page cache', () => {
    expect(source).not.toContain('caches.open(PAGE_CACHE)\n          await pages.put(OFFLINE_URL')
    expect(source).toMatch(/caches\.open\(STATIC_CACHE\)\s*\n\s*await offlineStore\.put\(OFFLINE_URL/)
  })

  it('never touches the admin panel or analytics proxy', () => {
    expect(source).toContain("startsWith('/admin')")
    expect(source).toContain("startsWith('/ingest')")
  })

  it('is a self-contained classic script', () => {
    expect(source).not.toMatch(/\bimport\b/)
    expect(source).not.toMatch(/\bexport\b/)
  })
})

describe('manualInstallGuide', () => {
  const IPHONE_SAFARI =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
  const IPHONE_SAFARI_OLD =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1'
  const IPHONE_CHROME =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/129.0.0.0 Mobile/15E148 Safari/604.1'
  const IPHONE_CHROME_16_4 =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/112.0.5615.46 Mobile/15E148 Safari/604.1'
  const IPHONE_CHROME_16_3 =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/110.0.5481.83 Mobile/15E148 Safari/604.1'
  const IPHONE_FIREFOX_OLD =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/107.0 Mobile/15E148 Safari/605.1.15'
  const IPHONE_INSTAGRAM =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0'
  const IPAD_OLD =
    'Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1'
  const IPAD_DESKTOP_CHROME =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/129.0.0.0 Version/11.1.1 Safari/605.1.15'
  const MAC_SAFARI_17 =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15'
  const MAC_SAFARI_16 =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15'
  const MAC_CHROME =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36'
  const MAC_FIREFOX = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:130.0) Gecko/20100101 Firefox/130.0'
  const ANDROID_CHROME =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36'
  const WINDOWS_EDGE =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/129.0.0.0'

  const guide = (userAgent: string, maxTouchPoints = 0, standalone = false) =>
    manualInstallGuide({ userAgent, maxTouchPoints, standalone })

  it('walks Safari on iPhone through the share sheet on any iOS version', () => {
    expect(guide(IPHONE_SAFARI, 5)).toBe('ios')
    expect(guide(IPHONE_SAFARI_OLD, 5)).toBe('ios')
  })

  it('trusts third-party iOS browsers from 16.4, where the share sheet gained the action', () => {
    expect(guide(IPHONE_CHROME, 5)).toBe('ios')
    expect(guide(IPHONE_CHROME_16_4, 5)).toBe('ios')
  })

  it('sends older third-party iOS browsers to Safari first', () => {
    expect(guide(IPHONE_CHROME_16_3, 5)).toBe('ios-safari-needed')
    expect(guide(IPHONE_FIREFOX_OLD, 5)).toBe('ios-safari-needed')
  })

  it('sends in-app browsers to Safari — their share menus never offer it', () => {
    expect(guide(IPHONE_INSTAGRAM, 5)).toBe('ios-safari-needed')
  })

  it('treats a touch-capable "Macintosh" as an iPad — iPadOS Safari hides behind a Mac UA', () => {
    expect(guide(MAC_SAFARI_17, 5)).toBe('ios')
    expect(guide(IPAD_OLD, 5)).toBe('ios')
  })

  it('cannot read the iPadOS version behind a desktop-mode third-party browser, so plays safe', () => {
    expect(guide(IPAD_DESKTOP_CHROME, 5)).toBe('ios-safari-needed')
  })

  it('offers "Add to Dock" in Safari 17+ on a real Mac (the macOS version is not in the UA)', () => {
    expect(guide(MAC_SAFARI_17)).toBe('mac-safari')
    expect(guide(MAC_SAFARI_16)).toBeNull()
  })

  it('stays out of the way where the browser fires beforeinstallprompt itself', () => {
    expect(guide(MAC_CHROME)).toBeNull()
    expect(guide(ANDROID_CHROME, 5)).toBeNull()
    expect(guide(WINDOWS_EDGE)).toBeNull()
  })

  it('has nothing to offer where no install exists', () => {
    expect(guide(MAC_FIREFOX)).toBeNull()
  })

  it('never shows inside the installed app', () => {
    expect(guide(IPHONE_SAFARI, 5, true)).toBeNull()
    expect(guide(MAC_SAFARI_17, 0, true)).toBeNull()
  })
})
