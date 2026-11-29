import { describe, expect, it } from 'vitest'
import {
  MAX_USER_ZOOM,
  MIN_ZOOM,
  cameraOf,
  panCamera,
  viewOf,
  zoomCamera,
  MAX_ZOOM,
  TILE_SIZE,
  fitView,
  mapPoint,
  mapyLink,
  pinPosition,
  project,
  tilesFor,
} from '@/lib/staticMap'

// The planning map ("Kde to bude", src/lib/staticMap.ts): Web Mercator
// maths for a static OpenStreetMap picture with pins on top.

const grzybowo = { lat: 54.1567, lng: 15.4983 }
const kolobrzeg = { lat: 54.1757, lng: 15.5834 }
const praha = { lat: 50.0755, lng: 14.4378 }

describe('mapPoint', () => {
  it('accepts numbers and numeric strings (Postgres numeric comes back as text)', () => {
    expect(mapPoint(54.1, 15.2)).toEqual({ lat: 54.1, lng: 15.2 })
    expect(mapPoint('54.1', '15.2')).toEqual({ lat: 54.1, lng: 15.2 })
  })
  it('refuses half-filled or out-of-range coordinates', () => {
    expect(mapPoint(54.1, null)).toBeNull()
    expect(mapPoint(undefined, 15)).toBeNull()
    expect(mapPoint(91, 15)).toBeNull()
    expect(mapPoint(54, 181)).toBeNull()
    expect(mapPoint('abc', 15)).toBeNull()
  })
})

describe('project', () => {
  it('puts lat 0 / lng 0 in the middle of the world tile', () => {
    expect(project({ lat: 0, lng: 0 }, 0)).toEqual({ x: TILE_SIZE / 2, y: TILE_SIZE / 2 })
  })
  it('doubles with every zoom level', () => {
    const z5 = project(praha, 5)
    const z6 = project(praha, 6)
    expect(z6.x).toBeCloseTo(z5.x * 2)
    expect(z6.y).toBeCloseTo(z5.y * 2)
  })
})

describe('fitView', () => {
  it('returns null without points or before the box has a size', () => {
    expect(fitView([], 600, 300)).toBeNull()
    expect(fitView([praha], 0, 300)).toBeNull()
  })

  it('gives a single point the neighbourhood zoom, centred', () => {
    const view = fitView([praha], 600, 300)!
    expect(view.zoom).toBe(13)
    const pin = pinPosition(view, praha)
    expect(pin.left).toBeCloseTo(300, 0)
    expect(pin.top).toBeCloseTo(150, 0)
  })

  it('fits every pin inside the padding, at the closest zoom that does', () => {
    const points = [grzybowo, kolobrzeg]
    const view = fitView(points, 600, 300, { padding: 40 })!
    for (const point of points) {
      const pin = pinPosition(view, point)
      expect(pin.left).toBeGreaterThanOrEqual(40 - 1)
      expect(pin.left).toBeLessThanOrEqual(600 - 40 + 1)
      expect(pin.top).toBeGreaterThanOrEqual(40 - 1)
      expect(pin.top).toBeLessThanOrEqual(300 - 40 + 1)
    }
    // one zoom closer no longer fits
    const closer = points.map((p) => project(p, view.zoom + 1))
    const spanX = Math.abs(closer[0].x - closer[1].x)
    expect(view.zoom === MAX_ZOOM || spanX > 600 - 80).toBe(true)
  })

  it('zooms far out for places far apart', () => {
    const near = fitView([grzybowo, kolobrzeg], 600, 300)!
    const far = fitView([grzybowo, praha], 600, 300)!
    expect(far.zoom).toBeLessThan(near.zoom)
  })

  it('stops at the closest zoom for points on the same spot', () => {
    expect(fitView([praha, praha], 600, 300)!.zoom).toBe(MAX_ZOOM)
  })
})

describe('tilesFor', () => {
  it('covers the whole viewport with OSM tile urls', () => {
    const view = fitView([grzybowo, kolobrzeg], 600, 300)!
    const tiles = tilesFor(view)
    expect(tiles.length).toBeGreaterThanOrEqual(6)
    expect(tiles.every((t) => t.url.startsWith('https://tile.openstreetmap.org/'))).toBe(true)
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0)
    expect(Math.min(...tiles.map((t) => t.top))).toBeLessThanOrEqual(0)
    expect(Math.max(...tiles.map((t) => t.left + TILE_SIZE))).toBeGreaterThanOrEqual(600)
    expect(Math.max(...tiles.map((t) => t.top + TILE_SIZE))).toBeGreaterThanOrEqual(300)
  })

  it('wraps x around the antimeridian and skips rows off the world', () => {
    const tiles = tilesFor({ zoom: 1, originX: -100, originY: -100, width: 200, height: 200 })
    expect(tiles.some((t) => t.url.endsWith('/1/1/0.png'))).toBe(true)
    expect(tiles.every((t) => !t.url.includes('/-1'))).toBe(true)
  })
})

describe('mapyLink', () => {
  it('opens Mapy.com with lng,lat order and a marker', () => {
    expect(mapyLink(praha)).toBe(
      'https://mapy.com/fnc/v1/showmap?mapset=outdoor&center=14.437800,50.075500&zoom=16&marker=true',
    )
  })
})

describe('camera (zoom and drag)', () => {
  const fitted = fitView([grzybowo, kolobrzeg], 600, 300)!

  it('round-trips a view through its camera', () => {
    expect(viewOf(cameraOf(fitted), 600, 300)).toEqual(fitted)
  })

  it('zooms out around the centre, keeping the centre point put', () => {
    const cam = cameraOf(fitted)
    const out = zoomCamera(cam, -1, 600, 300)
    expect(out.zoom).toBe(cam.zoom - 1)
    expect(out.centerX).toBeCloseTo(cam.centerX / 2)
    expect(out.centerY).toBeCloseTo(cam.centerY / 2)
  })

  it('keeps the spot under the cursor where it is', () => {
    const cam = cameraOf(fitted)
    const before = pinPosition(fitted, kolobrzeg)
    const zoomed = viewOf(zoomCamera(cam, 1, 600, 300, before.left, before.top), 600, 300)
    const after = pinPosition(zoomed, kolobrzeg)
    expect(after.left).toBeCloseTo(before.left, 0)
    expect(after.top).toBeCloseTo(before.top, 0)
  })

  it('stops at Central Europe on the way out and at street level on the way in', () => {
    const cam = cameraOf(fitted)
    expect(zoomCamera({ ...cam, zoom: MIN_ZOOM }, -1, 600, 300).zoom).toBe(MIN_ZOOM)
    expect(zoomCamera({ ...cam, zoom: MAX_USER_ZOOM }, 1, 600, 300).zoom).toBe(MAX_USER_ZOOM)
  })

  it('at the furthest zoom Prague and the Baltic coast both fit on the map', () => {
    let cam = cameraOf(fitted)
    for (let i = 0; i < 20; i++) cam = zoomCamera(cam, -1, 600, 300)
    const view = viewOf(cam, 600, 300)
    for (const point of [praha, grzybowo]) {
      const pin = pinPosition(view, point)
      expect(pin.left).toBeGreaterThan(0)
      expect(pin.left).toBeLessThan(600)
      expect(pin.top).toBeGreaterThan(0)
      expect(pin.top).toBeLessThan(300)
    }
  })

  it('drags the map with the hand', () => {
    const cam = cameraOf(fitted)
    const moved = viewOf(panCamera(cam, 100, -50), 600, 300)
    const before = pinPosition(fitted, grzybowo)
    const after = pinPosition(moved, grzybowo)
    expect(after.left - before.left).toBeCloseTo(100, 0)
    expect(after.top - before.top).toBeCloseTo(-50, 0)
  })
})
