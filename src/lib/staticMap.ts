// A small map without a map library: OpenStreetMap tiles laid out as plain
// <img>s (CSP `img-src https:` already covers them) with pins positioned on
// top. Used by the planning view ("Kde to bude") to show the candidate
// cottages next to each other. Web Mercator maths only; unit-tested in
// tests/int/staticMap.int.spec.ts.

export const TILE_SIZE = 256
export const TILE_URL = 'https://tile.openstreetmap.org'
/** closest zoom the automatic fit picks (people can zoom further in) */
export const MAX_ZOOM = 16
/** closest zoom people can reach with the buttons/pinch */
export const MAX_USER_ZOOM = 18
/** furthest out: Central Europe on a phone-sized map */
export const MIN_ZOOM = 3

export interface MapPoint {
  lat: number
  lng: number
}

/** Valid coordinates, or null (an admin may fill one half only). */
export function mapPoint(lat: unknown, lng: unknown): MapPoint | null {
  const la = typeof lat === 'string' ? Number(lat) : lat
  const lo = typeof lng === 'string' ? Number(lng) : lng
  if (typeof la !== 'number' || typeof lo !== 'number') return null
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null
  if (Math.abs(la) > 85 || Math.abs(lo) > 180) return null
  return { lat: la, lng: lo }
}

/** World pixel coordinates at zoom 0..n (Web Mercator). */
export function project(point: MapPoint, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom
  const sin = Math.sin((point.lat * Math.PI) / 180)
  return {
    x: ((point.lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  }
}

export interface MapView {
  zoom: number
  /** world pixel of the viewport's top-left corner */
  originX: number
  originY: number
  width: number
  height: number
}

/**
 * The closest zoom that fits every point into a width × height viewport
 * with `padding` pixels to spare on each side, centred on their bounds.
 * One point gets a neighbourhood zoom (`singleZoom`).
 */
export function fitView(
  points: MapPoint[],
  width: number,
  height: number,
  { padding = 36, singleZoom = 13 }: { padding?: number; singleZoom?: number } = {},
): MapView | null {
  if (points.length === 0 || width <= 0 || height <= 0) return null
  let zoom = points.length === 1 ? singleZoom : MAX_ZOOM
  if (points.length > 1) {
    for (; zoom > MIN_ZOOM; zoom--) {
      const px = points.map((p) => project(p, zoom))
      const spanX = Math.max(...px.map((p) => p.x)) - Math.min(...px.map((p) => p.x))
      const spanY = Math.max(...px.map((p) => p.y)) - Math.min(...px.map((p) => p.y))
      if (spanX <= width - 2 * padding && spanY <= height - 2 * padding) break
    }
  }
  const px = points.map((p) => project(p, zoom))
  const centerX = (Math.max(...px.map((p) => p.x)) + Math.min(...px.map((p) => p.x))) / 2
  const centerY = (Math.max(...px.map((p) => p.y)) + Math.min(...px.map((p) => p.y))) / 2
  return {
    zoom,
    originX: Math.round(centerX - width / 2),
    originY: Math.round(centerY - height / 2),
    width,
    height,
  }
}

/** The tiles covering a view, each with its offset inside the viewport. */
export function tilesFor(view: MapView): Array<{ key: string; url: string; left: number; top: number }> {
  const count = 2 ** view.zoom
  const firstX = Math.floor(view.originX / TILE_SIZE)
  const firstY = Math.floor(view.originY / TILE_SIZE)
  const lastX = Math.floor((view.originX + view.width - 1) / TILE_SIZE)
  const lastY = Math.floor((view.originY + view.height - 1) / TILE_SIZE)
  const tiles = []
  for (let ty = firstY; ty <= lastY; ty++) {
    if (ty < 0 || ty >= count) continue
    for (let tx = firstX; tx <= lastX; tx++) {
      const wrapped = ((tx % count) + count) % count
      tiles.push({
        key: `${view.zoom}/${tx}/${ty}`,
        url: `${TILE_URL}/${view.zoom}/${wrapped}/${ty}.png`,
        left: tx * TILE_SIZE - view.originX,
        top: ty * TILE_SIZE - view.originY,
      })
    }
  }
  return tiles
}

/** Where a point sits inside the viewport, in pixels. */
export function pinPosition(view: MapView, point: MapPoint): { left: number; top: number } {
  const p = project(point, view.zoom)
  return { left: p.x - view.originX, top: p.y - view.originY }
}

/** A view as people move it: a zoom and the world pixel at the centre. */
export interface MapCamera {
  zoom: number
  centerX: number
  centerY: number
}

export function cameraOf(view: MapView): MapCamera {
  return {
    zoom: view.zoom,
    centerX: view.originX + view.width / 2,
    centerY: view.originY + view.height / 2,
  }
}

/** The viewport a camera shows in a width × height box. The world never
 *  slides fully out vertically (there is nothing above the Arctic). */
export function viewOf(camera: MapCamera, width: number, height: number): MapView {
  const world = TILE_SIZE * 2 ** camera.zoom
  const centerY = Math.min(Math.max(camera.centerY, height / 4), world - height / 4)
  return {
    zoom: camera.zoom,
    originX: Math.round(camera.centerX - width / 2),
    originY: Math.round(centerY - height / 2),
    width,
    height,
  }
}

/**
 * Zoom by `delta` whole levels keeping the spot under (anchorX, anchorY)
 * (viewport pixels; default the centre) where it is, the way maps zoom
 * towards the cursor or the pinch. Clamped to MIN_ZOOM..MAX_USER_ZOOM.
 */
export function zoomCamera(
  camera: MapCamera,
  delta: number,
  width: number,
  height: number,
  anchorX = width / 2,
  anchorY = height / 2,
): MapCamera {
  const zoom = Math.min(MAX_USER_ZOOM, Math.max(MIN_ZOOM, camera.zoom + delta))
  if (zoom === camera.zoom) return camera
  const factor = 2 ** (zoom - camera.zoom)
  const dx = anchorX - width / 2
  const dy = anchorY - height / 2
  return {
    zoom,
    centerX: (camera.centerX + dx) * factor - dx,
    centerY: (camera.centerY + dy) * factor - dy,
  }
}

/** Drag the map by (dx, dy) screen pixels. */
export function panCamera(camera: MapCamera, dx: number, dy: number): MapCamera {
  return { ...camera, centerX: camera.centerX - dx, centerY: camera.centerY - dy }
}

/** Opens the place on Mapy.com (works in the Mapy app too). */
export function mapyLink(point: MapPoint): string {
  const lat = point.lat.toFixed(6)
  const lng = point.lng.toFixed(6)
  return `https://mapy.com/fnc/v1/showmap?mapset=outdoor&center=${lng},${lat}&zoom=16&marker=true`
}
