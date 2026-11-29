import { describe, expect, it } from 'vitest'
import {
  canEditAccommodation,
  canProposeAccommodation,
  normalizeListingUrl,
  parseAccommodationProposal,
  safeListingHref,
  suggestNameFromListingUrl,
} from '@/lib/planning'

// "Navrhnout ubytování" (docs/PRD-planovani.md): the pure rules behind the
// propose/edit/delete endpoints on trip-accommodation-options.

describe('canProposeAccommodation', () => {
  it('lets participants of the chata and its admins suggest', () => {
    expect(canProposeAccommodation({ authenticated: true, canManage: false, linkedParticipantIds: [3] })).toBe(true)
    expect(canProposeAccommodation({ authenticated: true, canManage: true, linkedParticipantIds: [] })).toBe(true)
  })
  it('refuses anonymous visitors and accounts with nobody in the chata', () => {
    expect(canProposeAccommodation({ authenticated: false, canManage: false, linkedParticipantIds: [] })).toBe(false)
    expect(canProposeAccommodation({ authenticated: true, canManage: false, linkedParticipantIds: [] })).toBe(false)
  })
})

describe('canEditAccommodation', () => {
  it('admins edit anything, including admin-entered places', () => {
    expect(canEditAccommodation({ canManage: true, proposedByParticipantId: null, ownParticipantIds: [] })).toBe(true)
  })
  it('the proposer edits their own suggestion (ids as numbers or strings)', () => {
    expect(canEditAccommodation({ canManage: false, proposedByParticipantId: 7, ownParticipantIds: ['7'] })).toBe(true)
  })
  it('nobody else edits it, and nobody edits admin-entered places', () => {
    expect(canEditAccommodation({ canManage: false, proposedByParticipantId: 7, ownParticipantIds: [8] })).toBe(false)
    expect(canEditAccommodation({ canManage: false, proposedByParticipantId: null, ownParticipantIds: [8] })).toBe(false)
  })
})

describe('normalizeListingUrl / safeListingHref', () => {
  it('keeps http(s) links and adds https:// to a bare host', () => {
    expect(normalizeListingUrl('https://www.booking.com/hotel/pl/x.html')).toBe('https://www.booking.com/hotel/pl/x.html')
    expect(normalizeListingUrl('  booking.com/hotel/pl/x.html ')).toBe('https://booking.com/hotel/pl/x.html')
  })
  it('treats empty as no link', () => {
    expect(normalizeListingUrl('')).toBeNull()
    expect(normalizeListingUrl(null)).toBeNull()
  })
  it('refuses scripts, other schemes and junk', () => {
    expect(normalizeListingUrl('javascript:alert(1)')).toBe('invalid')
    expect(normalizeListingUrl('data:text/html,hi')).toBe('invalid')
    expect(normalizeListingUrl('mailto:a@b.cz')).toBe('invalid')
    expect(normalizeListingUrl('not a link')).toBe('invalid')
    expect(normalizeListingUrl(42)).toBe('invalid')
  })
  it('renders only http(s) as a link', () => {
    expect(safeListingHref('https://x.cz/a')).toBe('https://x.cz/a')
    expect(safeListingHref('javascript:alert(1)')).toBeNull()
    expect(safeListingHref(null)).toBeNull()
  })
})

describe('parseAccommodationProposal', () => {
  const dates = [1, 2, 3]
  it('trims, nulls empty optional fields and normalizes the link', () => {
    const parsed = parseAccommodationProposal(
      { name: '  Chata   pod lesem ', url: 'booking.com/x', locationNote: ' ', description: 'Sauna.', dateOptionIds: [1] },
      dates,
    )
    expect(parsed).toEqual({
      ok: true,
      value: { name: 'Chata pod lesem', url: 'https://booking.com/x', locationNote: null, description: 'Sauna.', dateOptionIds: [1] },
    })
  })
  it('stores "every window" as empty, so a window added later counts too', () => {
    const parsed = parseAccommodationProposal({ name: 'A', dateOptionIds: [3, 2, 1, 1] }, dates)
    expect(parsed.ok && parsed.value.dateOptionIds).toEqual([])
  })
  it('never takes fields it does not know (chata, image, proposedBy)', () => {
    const parsed = parseAccommodationProposal({ name: 'A', chata: 99, image: 5, proposedBy: 1 }, dates)
    expect(parsed.ok && Object.keys(parsed.value).sort()).toEqual(
      ['dateOptionIds', 'description', 'locationNote', 'name', 'url'],
    )
  })
  it('reports what is wrong', () => {
    expect(parseAccommodationProposal({ name: ' ' }, dates)).toEqual({ ok: false, error: 'name-required' })
    expect(parseAccommodationProposal({ name: 'x'.repeat(121) }, dates)).toEqual({ ok: false, error: 'too-long' })
    expect(parseAccommodationProposal({ name: 'A', description: 'x'.repeat(601) }, dates)).toEqual({ ok: false, error: 'too-long' })
    expect(parseAccommodationProposal({ name: 'A', url: 'javascript:alert(1)' }, dates)).toEqual({ ok: false, error: 'invalid-url' })
    expect(parseAccommodationProposal({ name: 'A', dateOptionIds: [9] }, dates)).toEqual({ ok: false, error: 'unknown-date' })
    expect(parseAccommodationProposal({ name: 'A', dateOptionIds: 'all' }, dates)).toEqual({ ok: false, error: 'unknown-date' })
  })
})

describe('suggestNameFromListingUrl', () => {
  it('reads a name out of Booking-style links', () => {
    expect(suggestNameFromListingUrl('https://www.booking.com/hotel/pl/willa-pod-lipami.cs.html?aid=1')).toBe('Willa pod lipami')
    expect(suggestNameFromListingUrl('https://www.booking.com/hotel/pl/westbeach-house.en-gb.html')).toBe('Westbeach house')
  })
  it('drops numeric ids around the name', () => {
    expect(suggestNameFromListingUrl('https://www.e-chalupy.cz/chalupa-pod-snezkou-1234')).toBe('Chalupa pod snezkou')
  })
  it('gives up when the link has no readable name', () => {
    expect(suggestNameFromListingUrl('https://www.airbnb.com/rooms/12345678')).toBeNull()
    expect(suggestNameFromListingUrl('https://example.com/?id=5')).toBeNull()
    expect(suggestNameFromListingUrl('not a link')).toBeNull()
  })
})
