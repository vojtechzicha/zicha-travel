'use client'

// "Kde to bude" — the candidate cottages as numbered pins on one small map,
// so voters see at a glance which place sits where (and how far apart they
// are). OpenStreetMap tiles with pins on top, no map library. It opens
// fitted to the pins; + / − (and pinch on phones, Ctrl/⌘ + wheel or a
// trackpad pinch on computers) zoom out to see where in Europe that is,
// dragging moves it, and "Zpět na chalupy" fits it again. A plain wheel or
// a vertical swipe still scrolls the page. A pin scrolls to its card; each
// card links out to Mapy.com for the real map. The trip destination, when
// the chata has one, is a separate dark pin.

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Crosshair, MapPin, Minus, Plus } from 'lucide-react'
import {
  MAX_USER_ZOOM,
  MIN_ZOOM,
  cameraOf,
  fitView,
  panCamera,
  pinPosition,
  tilesFor,
  viewOf,
  zoomCamera,
  type MapCamera,
  type MapPoint,
} from '@/lib/staticMap'

export interface PlanningMapPin extends MapPoint {
  id: number
  /** the number shown on the pin and on the card */
  number: number
  name: string
}

interface PlanningMapProps {
  pins: PlanningMapPin[]
  destination?: (MapPoint & { label: string | null }) | null
  onSelect: (id: number) => void
}

type Pointer = { x: number; y: number }

export function PlanningMap({ pins, destination, onSelect }: PlanningMapProps) {
  const t = useTranslations('planning.map')
  const boxRef = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)
  // null = fitted to the pins; set once somebody zooms or drags
  const [camera, setCamera] = useState<MapCamera | null>(null)

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    setWidth(el.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const height = width > 0 && width < 520 ? 260 : 320
  const points: MapPoint[] = [...pins, ...(destination ? [destination] : [])]
  const fitted = fitView(points, width, height, { padding: 40 })
  const view = fitted ? (camera ? viewOf(camera, width, height) : fitted) : null
  const current = view ? cameraOf(view) : null

  // The handlers below read the latest camera through a ref, so the
  // listeners don't have to be re-attached on every move
  const live = useRef({ current, width, height })
  live.current = { current, width, height }

  const zoomBy = (delta: number, anchorX?: number, anchorY?: number) => {
    const { current: cam, width: w, height: h } = live.current
    if (!cam) return
    setCamera(zoomCamera(cam, delta, w, h, anchorX, anchorY))
  }

  // Ctrl/⌘ + wheel (and a trackpad pinch, which browsers report as one)
  // zooms towards the cursor; a plain wheel is left to scroll the page.
  // Needs a non-passive listener to stop the browser's own page zoom.
  const wheelBuffer = useRef(0)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      wheelBuffer.current += e.deltaY
      if (Math.abs(wheelBuffer.current) < 60) return
      const rect = el.getBoundingClientRect()
      const step = wheelBuffer.current > 0 ? -1 : 1
      wheelBuffer.current = 0
      const { current: cam, width: w, height: h } = live.current
      if (!cam) return
      setCamera(zoomCamera(cam, step, w, h, e.clientX - rect.left, e.clientY - rect.top))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // Drag to move; two fingers pinch. `touch-action: pan-y` hands vertical
  // one-finger swipes to the page (they still scroll it) and gives us
  // everything else.
  const pointers = useRef(new Map<number, Pointer>())
  const pinch = useRef<{ distance: number } | null>(null)
  const distance = () => {
    const [a, b] = [...pointers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) pinch.current = { distance: distance() }
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const before = pointers.current.get(e.pointerId)
    if (!before) return
    const { current: cam, width: w, height: h } = live.current
    if (!cam) return
    const count = pointers.current.size
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    // with two fingers each one moves the map half as much: the middle
    // between them is what follows the hand
    let next = panCamera(cam, (e.clientX - before.x) / count, (e.clientY - before.y) / count)
    if (count === 2 && pinch.current) {
      const now = distance()
      const ratio = now / pinch.current.distance
      if (ratio > 1.6 || ratio < 0.6) {
        const rect = e.currentTarget.getBoundingClientRect()
        const [a, b] = [...pointers.current.values()]
        next = zoomCamera(
          next,
          ratio > 1 ? 1 : -1,
          w,
          h,
          (a.x + b.x) / 2 - rect.left,
          (a.y + b.y) / 2 - rect.top,
        )
        pinch.current = { distance: now }
      }
    }
    setCamera(next)
  }
  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
  }

  const controlClass =
    'w-9 h-9 flex items-center justify-center text-gray-700 hover:bg-gray-100 disabled:opacity-35 ' +
    'disabled:hover:bg-transparent dark:text-slate-200 dark:hover:bg-white/[0.08] transition-colors'

  return (
    <div
      ref={boxRef}
      className="relative w-full overflow-hidden rounded-2xl border border-gray-200 dark:border-white/[0.12] bg-[#e8e4d8] dark:bg-[#232a36] select-none cursor-grab active:cursor-grabbing"
      style={{ height, touchAction: 'pan-y' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {view && current && (
        <>
          <div aria-hidden="true" className="absolute inset-0 dark:opacity-80">
            {tilesFor(view).map((tile) => (
              <img
                key={tile.key}
                src={tile.url}
                alt=""
                width={256}
                height={256}
                loading="lazy"
                draggable={false}
                className="absolute max-w-none select-none pointer-events-none"
                style={{ left: tile.left, top: tile.top, width: 256, height: 256 }}
              />
            ))}
          </div>
          {destination && (
            <span
              className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center pointer-events-none"
              style={pinPosition(view, destination)}
            >
              <span className="flex items-center gap-1 rounded-full bg-gray-900 text-white text-[11px] font-bold px-2 py-1 shadow-lg whitespace-nowrap">
                <MapPin size={12} aria-hidden="true" />
                {destination.label ?? t('destination')}
              </span>
              <span className="w-0.5 h-2 bg-gray-900" />
            </span>
          )}
          {pins.map((pin) => (
            <button
              key={pin.id}
              type="button"
              onClick={() => onSelect(pin.id)}
              aria-label={t('pinLabel', { name: pin.name })}
              title={pin.name}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-primary text-white text-sm font-black
                         border-[2.5px] border-white shadow-lg shadow-black/30 hover:scale-110 transition-transform
                         focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/40"
              style={pinPosition(view, pin)}
            >
              {pin.number}
            </button>
          ))}

          <div className="absolute top-2.5 right-2.5 flex flex-col rounded-xl bg-white/95 dark:bg-[#1b212c]/95 shadow-md overflow-hidden divide-y divide-gray-200 dark:divide-white/[0.1]">
            <button
              type="button"
              onClick={() => zoomBy(1)}
              disabled={current.zoom >= MAX_USER_ZOOM}
              aria-label={t('zoomIn')}
              title={t('zoomIn')}
              className={controlClass}
            >
              <Plus size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => zoomBy(-1)}
              disabled={current.zoom <= MIN_ZOOM}
              aria-label={t('zoomOut')}
              title={t('zoomOut')}
              className={controlClass}
            >
              <Minus size={18} aria-hidden="true" />
            </button>
          </div>
          {camera && (
            <button
              type="button"
              onClick={() => setCamera(null)}
              className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/95 dark:bg-[#1b212c]/95 shadow-md
                         text-[12.5px] font-semibold text-gray-700 dark:text-slate-200 px-3 py-1.5 hover:bg-white dark:hover:bg-[#1b212c]"
            >
              <Crosshair size={14} aria-hidden="true" />
              {pins.length > 0 ? t('reset') : t('resetDestination')}
            </button>
          )}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="absolute bottom-0 right-0 bg-white/80 dark:bg-black/60 text-[10px] text-gray-600 dark:text-slate-300 px-1.5 py-0.5 rounded-tl-md"
          >
            © OpenStreetMap
          </a>
        </>
      )}
    </div>
  )
}
