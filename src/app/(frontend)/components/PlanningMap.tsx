'use client'

// "Kde to bude" — the candidate cottages as numbered pins on one small map,
// so voters see at a glance which place sits where (and how far apart they
// are). A static OpenStreetMap picture with pins on top, no map library:
// a pin scrolls to its card, and each card links out to Mapy.com for the
// real, zoomable map. The trip destination, when the chata has one, is a
// separate dark pin.

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { MapPin } from 'lucide-react'
import { fitView, pinPosition, tilesFor, type MapPoint } from '@/lib/staticMap'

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

export function PlanningMap({ pins, destination, onSelect }: PlanningMapProps) {
  const t = useTranslations('planning.map')
  const boxRef = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)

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
  const view = fitView(points, width, height, { padding: 40 })

  return (
    <div
      ref={boxRef}
      className="relative w-full overflow-hidden rounded-2xl border border-gray-200 dark:border-white/[0.12] bg-[#e8e4d8] dark:bg-[#232a36]"
      style={{ height }}
    >
      {view && (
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
                className="absolute max-w-none select-none"
                style={{ left: tile.left, top: tile.top, width: 256, height: 256 }}
              />
            ))}
          </div>
          {destination && (
            <span
              className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center pointer-events-none"
              style={pinPosition(view, destination)}
              title={destination.label ?? t('destination')}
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
