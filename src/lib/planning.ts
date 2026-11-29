// Pure rules of the planning phase ("Plánujeme" — docs/PRD-planovani.md):
// which accommodation options a date selection admits, whether a vote
// submission is valid, who may see the results, and the tallies the
// results view renders. Shared by the trip-votes submit endpoint, the slug
// API and the frontend; unit-tested in tests/int/planning.int.spec.ts.

export interface PlanningDateOption {
  id: number
  label: string
  dateFrom: string
  dateTo: string
  note?: string | null
}

export interface PlanningAccommodationOption {
  id: number
  name: string
  locationNote?: string | null
  url?: string | null
  description?: string | null
  imageUrl?: string | null
  /** the gallery behind the card: the cover first, then the extra photos */
  photos?: Array<{ url: string; alt: string | null }>
  /** pin on the planning map (both or neither) */
  lat?: number | null
  lng?: number | null
  /** empty = available for every date option */
  dateOptionIds: number[]
  /** "Navrhnout ubytování": who suggested it from the page. The name ships
   *  only to viewers who may see the results (participant names stay off
   *  the anonymous render); null for admin-entered options */
  proposedBy?: { participantId: number; name: string | null } | null
  /** the viewer may edit/delete it from the page (its proposer, chata admins) */
  canEdit?: boolean
}

/** One participant's vote as the slug API ships it (ids only). */
export interface PlanningVote {
  participantId: number
  dateOptionIds: number[]
  accommodationOptionIds: number[]
}

export interface PlanningPayload {
  enabled: boolean
  intro: string | null
  dateOptions: PlanningDateOption[]
  accommodations: PlanningAccommodationOption[]
  /** anonymous-safe headcount — how many people voted */
  voteCount: number
  /** per-person votes; null for viewers who may not see results */
  votes: PlanningVote[] | null
  /** ids of date options the viewer's own participants voted (empty = no vote yet) */
  viewerVoted: boolean
  /** the signed-in viewer's vote that could not be confirmed at sign-in
   *  (docs/PRD-planovani.md, "Nepotvrzené hlasy"); null otherwise */
  pendingVote: PendingVoteIntent | null
  /** the chata's destination (Chata.destinationLat/Lng) for the map, if set */
  destination?: { lat: number; lng: number; label: string | null } | null
  /** the viewer may suggest a place of their own (a participant here, or a
   *  chata admin) — see canProposeAccommodation */
  canPropose?: boolean
}

/**
 * Whether an accommodation can be picked given the currently selected date
 * options. An accommodation with NO explicit dates is available for every
 * date; otherwise at least one selected date must be among its dates. With
 * no dates selected yet, everything shows as available (the date step
 * decides first).
 */
export function accommodationAvailableFor(
  accommodation: Pick<PlanningAccommodationOption, 'dateOptionIds'>,
  selectedDateIds: Array<number | string>,
): boolean {
  if (accommodation.dateOptionIds.length === 0) return true
  if (selectedDateIds.length === 0) return true
  const selected = new Set(selectedDateIds.map(String))
  return accommodation.dateOptionIds.some((id) => selected.has(String(id)))
}

export type VoteSelectionError =
  | 'no-dates'
  | 'unknown-date'
  | 'unknown-accommodation'
  | 'accommodation-unavailable'

/**
 * Validates the id selection of a vote against the chata's options. The
 * date selection must be non-empty (voting IS the "I'm coming" — someone
 * who can make no date simply doesn't vote); every id must belong to the
 * chata; every picked accommodation must be available on at least one
 * picked date. Accommodations may be empty (no preference).
 */
export function validateVoteSelection(args: {
  dateOptionIds: Array<number | string>
  accommodationOptionIds: Array<number | string>
  dateOptions: Array<Pick<PlanningDateOption, 'id'>>
  accommodations: Array<Pick<PlanningAccommodationOption, 'id' | 'dateOptionIds'>>
}): VoteSelectionError | null {
  if (args.dateOptionIds.length === 0) return 'no-dates'
  const knownDates = new Set(args.dateOptions.map((d) => String(d.id)))
  if (!args.dateOptionIds.every((id) => knownDates.has(String(id)))) return 'unknown-date'
  const byId = new Map(args.accommodations.map((a) => [String(a.id), a]))
  for (const id of args.accommodationOptionIds) {
    const accommodation = byId.get(String(id))
    if (!accommodation) return 'unknown-accommodation'
    if (!accommodationAvailableFor(accommodation, args.dateOptionIds)) {
      return 'accommodation-unavailable'
    }
  }
  return null
}

/**
 * Results gating (docs/PRD-planovani.md): chata admins and viewers with a
 * linked participant in this chata see who voted and how; everyone else
 * only the anonymous headcount.
 */
export function canSeePlanningResults(viewer: {
  canViewAll: boolean
  linkedParticipantIds: number[]
}): boolean {
  return viewer.canViewAll || viewer.linkedParticipantIds.length > 0
}

export interface PlanningTallyRow {
  id: number
  count: number
  /** share of voters, 0..1 (0 when nobody voted) */
  share: number
  leading: boolean
}

export interface PlanningTally {
  total: number
  dates: PlanningTallyRow[]
  accommodations: PlanningTallyRow[]
}

/**
 * Vote counts per option, in the option order given. `leading` marks every
 * option tied for the top NON-ZERO count, so the results view can badge
 * the current favourite(s).
 */
export function tallyVotes(
  votes: PlanningVote[],
  dateOptions: Array<Pick<PlanningDateOption, 'id'>>,
  accommodations: Array<Pick<PlanningAccommodationOption, 'id'>>,
): PlanningTally {
  const total = votes.length
  const rows = (
    optionIds: number[],
    picked: (vote: PlanningVote) => Array<number | string>,
  ): PlanningTallyRow[] => {
    const counts = new Map<string, number>(optionIds.map((id) => [String(id), 0]))
    for (const vote of votes) {
      for (const id of picked(vote)) {
        const key = String(id)
        if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    const top = Math.max(0, ...counts.values())
    return optionIds.map((id) => {
      const count = counts.get(String(id)) ?? 0
      return {
        id,
        count,
        share: total > 0 ? count / total : 0,
        leading: count > 0 && count === top,
      }
    })
  }
  return {
    total,
    dates: rows(
      dateOptions.map((d) => d.id),
      (vote) => vote.dateOptionIds,
    ),
    accommodations: rows(
      accommodations.map((a) => a.id),
      (vote) => vote.accommodationOptionIds,
    ),
  }
}

/**
 * The hero "Kdy" line from the candidate windows: "říjen 2026",
 * "říjen nebo listopad 2026" (two months), "říjen až prosinec 2026" (a
 * longer stretch). The year appears once when shared. Null with no options.
 */
export function planningMonthsLabel(
  options: Array<Pick<PlanningDateOption, 'dateFrom'>>,
  locale: 'cs' | 'en' = 'cs',
): string | null {
  if (options.length === 0) return null
  const tag = locale === 'cs' ? 'cs-CZ' : 'en-GB'
  const monthName = (d: Date) => new Intl.DateTimeFormat(tag, { month: 'long' }).format(d)
  const seen = new Map<string, { date: Date; year: number }>()
  for (const option of options) {
    const date = new Date(option.dateFrom)
    const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}`
    if (!seen.has(key)) seen.set(key, { date, year: date.getUTCFullYear() })
  }
  const months = [...seen.values()].sort((a, b) => a.date.getTime() - b.date.getTime())
  const sameYear = months.every((m) => m.year === months[0].year)
  const named = months.map((m) => (sameYear ? monthName(m.date) : `${monthName(m.date)} ${m.year}`))
  const joiner = locale === 'cs' ? ' nebo ' : ' or '
  const rangeJoiner = locale === 'cs' ? ' až ' : ' to '
  let joined: string
  if (named.length === 1) joined = named[0]
  else if (named.length === 2) joined = named.join(joiner)
  else joined = `${named[0]}${rangeJoiner}${named[named.length - 1]}`
  return sameYear ? `${joined} ${months[0].year}` : joined
}

/** Trimmed voter name, refused when empty or absurdly long. */
export function normalizeVoterName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().replace(/\s+/g, ' ')
  if (trimmed.length === 0 || trimmed.length > 100) return null
  return trimmed
}

// ---------------------------------------------------------------------------
// Who a vote belongs to. Shared by the submit endpoint (signed-in voters),
// the pending-vote confirmation that runs at sign-in, and the OAuth path's
// pre-check. Pure so the name rule is tested once.

export interface VoterCandidate {
  id: number
  name: string
  /** the account the participant is linked to, if any */
  accountId: number | string | null
}

export type VoterResolution =
  | { kind: 'linked'; participantId: number }
  | { kind: 'create'; name: string }
  | { kind: 'name-taken' }
  | { kind: 'name-required' }
  | { kind: 'forbidden' }

/**
 * Which participant a signed-in account votes as: the participant it
 * asked for (`participantId`, must be one of its own — an account may own
 * a parent and children in the same chata), else its first linked
 * participant here (the typed name is then irrelevant), otherwise a new
 * participant with the given name, unless that name is already somebody
 * else's. Never silently takes over an existing participant by name:
 * linking identities is the claim flow's job.
 */
export function resolveVoter(args: {
  participants: VoterCandidate[]
  userId: number | string
  name: string | null | undefined
  participantId?: number | null
}): VoterResolution {
  const user = String(args.userId)
  if (args.participantId != null) {
    const chosen = args.participants.find((p) => p.id === args.participantId)
    if (!chosen || chosen.accountId == null || String(chosen.accountId) !== user) {
      return { kind: 'forbidden' }
    }
    return { kind: 'linked', participantId: chosen.id }
  }
  const linked = args.participants.find(
    (p) => p.accountId != null && String(p.accountId) === user,
  )
  if (linked) return { kind: 'linked', participantId: linked.id }
  const name = normalizeVoterName(args.name)
  if (!name) return { kind: 'name-required' }
  const clash = args.participants.some((p) => p.name.trim().toLowerCase() === name.toLowerCase())
  if (clash) return { kind: 'name-taken' }
  return { kind: 'create', name }
}

/**
 * Human-readable summary of a selection (email, confirm page): option
 * labels in the order picked; ids the chata no longer has are dropped.
 */
export function describeVoteSelection(
  selection: { dateOptionIds: Array<number | string>; accommodationOptionIds: Array<number | string> },
  dateOptions: Array<Pick<PlanningDateOption, 'id' | 'label'>>,
  accommodations: Array<Pick<PlanningAccommodationOption, 'id' | 'name'>>,
): { dates: string[]; places: string[] } {
  const dateById = new Map(dateOptions.map((d) => [String(d.id), d.label]))
  const placeById = new Map(accommodations.map((a) => [String(a.id), a.name]))
  return {
    dates: selection.dateOptionIds
      .map((id) => dateById.get(String(id)))
      .filter((label): label is string => Boolean(label)),
    places: selection.accommodationOptionIds
      .map((id) => placeById.get(String(id)))
      .filter((name): name is string => Boolean(name)),
  }
}

/** The viewer's own unconfirmed vote here, as the slug API ships it. */
export interface PendingVoteIntent {
  id: number
  name: string
  dateOptionIds: number[]
  accommodationOptionIds: number[]
  /** a place suggested along with the vote, if any */
  proposal?: StoredProposal | null
  /** why confirmation at sign-in could not finish (null = not tried yet) */
  issue: PendingVoteIssue | null
  /** filed anonymously against an account that already existed: the
   *  person must look at it before it counts (docs/PRD-planovani.md) */
  needsApproval: boolean
}

export type PendingVoteIssue = 'name-taken' | 'planning-closed' | 'invalid-selection'

// ---------------------------------------------------------------------------
// "Navrhnout ubytování" — voters suggest a place of their own while the
// chata is in planning (docs/PRD-planovani.md). The propose/edit/delete
// endpoints on trip-accommodation-options run these; the page uses the same
// ones to decide what to offer.

/** Most places a chata's poll holds (the slug API and vote validation read
 *  the options with limit 100; this stays well under it). */
export const MAX_ACCOMMODATION_OPTIONS = 30

export const PROPOSAL_LIMITS = {
  name: 120,
  url: 1000,
  locationNote: 120,
  description: 600,
} as const

/** Who may suggest a place: a participant of the chata, or its admin. */
export function canProposeAccommodation(viewer: {
  authenticated: boolean
  canManage: boolean
  linkedParticipantIds: Array<number | string>
}): boolean {
  return viewer.authenticated && (viewer.canManage || viewer.linkedParticipantIds.length > 0)
}

/** Whether the viewer may edit/delete a place from the page: chata admins
 *  any, everybody else only one their own participant suggested. */
export function canEditAccommodation(args: {
  canManage: boolean
  proposedByParticipantId: number | string | null | undefined
  ownParticipantIds: Array<number | string>
}): boolean {
  if (args.canManage) return true
  if (args.proposedByParticipantId == null) return false
  const proposer = String(args.proposedByParticipantId)
  return args.ownParticipantIds.some((id) => String(id) === proposer)
}

export interface AccommodationProposalInput {
  name: string
  url: string | null
  locationNote: string | null
  description: string | null
  dateOptionIds: number[]
}

export type AccommodationProposalError =
  | 'name-required'
  | 'too-long'
  | 'invalid-url'
  | 'unknown-date'

/** A listing link people can open safely: http(s) only (it lands in an
 *  href on a public page), whitespace trimmed, a bare "booking.com/…"
 *  gets https:// in front. Null when empty; 'invalid' for anything else. */
export function normalizeListingUrl(value: unknown): string | null | 'invalid' {
  if (value == null) return null
  if (typeof value !== 'string') return 'invalid'
  const trimmed = value.trim()
  if (trimmed === '') return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`
  let parsed: URL
  try {
    parsed = new URL(withScheme)
  } catch {
    return 'invalid'
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return 'invalid'
  if (!parsed.hostname.includes('.') || /\s/.test(trimmed)) return 'invalid'
  return parsed.toString()
}

/** The link as it may be rendered: http(s) or nothing (admin-entered
 *  links predate the check above). */
export function safeListingHref(url: string | null | undefined): string | null {
  if (typeof url !== 'string') return null
  return /^https?:\/\/[^\s]+$/i.test(url.trim()) ? url.trim() : null
}

const cleanText = (value: unknown, max: number): string | null | 'too-long' => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed === '') return null
  return trimmed.length > max ? 'too-long' : trimmed
}

/**
 * Validates and normalizes what the propose/edit form sends. Only these
 * fields are ever taken from the page: the chata, the photo and who
 * suggested it are the server's business.
 */
export function parseAccommodationProposal(
  body: Record<string, unknown>,
  chataDateOptionIds: number[],
): { ok: true; value: AccommodationProposalInput } | { ok: false; error: AccommodationProposalError } {
  const name = cleanText(typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ') : null, PROPOSAL_LIMITS.name)
  if (name == null) return { ok: false, error: 'name-required' }
  const locationNote = cleanText(body.locationNote, PROPOSAL_LIMITS.locationNote)
  const description = cleanText(body.description, PROPOSAL_LIMITS.description)
  if (name === 'too-long' || locationNote === 'too-long' || description === 'too-long') {
    return { ok: false, error: 'too-long' }
  }
  if (typeof body.url === 'string' && body.url.trim().length > PROPOSAL_LIMITS.url) {
    return { ok: false, error: 'too-long' }
  }
  const url = normalizeListingUrl(body.url)
  if (url === 'invalid') return { ok: false, error: 'invalid-url' }
  let dateOptionIds: number[] = []
  if (body.dateOptionIds != null) {
    if (!Array.isArray(body.dateOptionIds)) return { ok: false, error: 'unknown-date' }
    const known = new Set(chataDateOptionIds)
    const ids = [...new Set(body.dateOptionIds.map(Number))]
    if (!ids.every((id) => known.has(id))) return { ok: false, error: 'unknown-date' }
    // every window ticked means "always free": store it as empty, so a
    // window added later counts too
    dateOptionIds = ids.length === known.size ? [] : ids
  }
  return { ok: true, value: { name, url, locationNote, description, dateOptionIds } }
}

/**
 * A name guess from a pasted listing link, so most people only paste and
 * send: "booking.com/hotel/pl/willa-pod-lipami.cs.html" → "Willa pod
 * lipami". Null when the link carries no readable name (Airbnb's
 * "/rooms/12345", query-only links).
 */
export function suggestNameFromListingUrl(url: string): string | null {
  const normalized = normalizeListingUrl(url)
  if (normalized == null || normalized === 'invalid') return null
  const segments = new URL(normalized).pathname.split('/').filter(Boolean)
  for (let i = segments.length - 1; i >= 0; i--) {
    let segment: string
    try {
      segment = decodeURIComponent(segments[i])
    } catch {
      continue
    }
    const words = segment
      .replace(/\.(html?|php|aspx?)$/i, '')
      .replace(/\.[a-z]{2}(-[a-z]{2})?$/i, '') // booking's ".cs" / ".en-gb"
      .split(/[-_+\s]+/)
      .filter((word) => word !== '' && !/^\d+$/.test(word) && !/^[a-z]?\d+[a-z]?$/i.test(word))
    const text = words.join(' ')
    if ((text.match(/\p{L}/gu) ?? []).length < 4) continue
    if (/^(hotel|rooms?|room|ubytovani|accommodation|chalupy?|chaty?|detail|en|cs|pl|de)$/i.test(text)) continue
    return text.charAt(0).toLocaleUpperCase('cs') + text.slice(1)
  }
  return null
}

/** A suggestion as it rides on a pending vote or the OAuth intent cookie. */
export interface StoredProposal {
  name: string | null
  url: string | null
  locationNote: string | null
  description: string | null
}

/**
 * The optional suggestion that comes with a vote ("Navrhnout jiné místo"
 * in the vote dialog): null when there is none (no field filled), the
 * normalized value otherwise. Available dates are always "all": the voter
 * says when they can come, not when somebody else's cottage is free.
 */
export function parseVoteProposal(
  value: unknown,
): { ok: true; value: AccommodationProposalInput | null } | { ok: false; error: AccommodationProposalError } {
  if (value == null || typeof value !== 'object') return { ok: true, value: null }
  const raw = value as Record<string, unknown>
  const filled = ['name', 'url', 'locationNote', 'description'].some(
    (key) => typeof raw[key] === 'string' && (raw[key] as string).trim() !== '',
  )
  if (!filled) return { ok: true, value: null }
  const parsed = parseAccommodationProposal(
    { name: raw.name, url: raw.url, locationNote: raw.locationNote, description: raw.description },
    [],
  )
  return parsed.ok ? { ok: true, value: parsed.value } : parsed
}

/** Back from storage, re-checked: what was stored may predate a rule. */
export function proposalFromStorage(stored: Partial<StoredProposal> | null | undefined): AccommodationProposalInput | null {
  if (!stored?.name) return null
  const parsed = parseVoteProposal(stored)
  return parsed.ok ? parsed.value : null
}

export function proposalForStorage(value: AccommodationProposalInput | null): StoredProposal {
  return {
    name: value?.name ?? null,
    url: value?.url ?? null,
    locationNote: value?.locationNote ?? null,
    description: value?.description ?? null,
  }
}

/**
 * The option a suggestion stands for when the chata already has it (same
 * link, or same name ignoring case): a double submit, or two people who
 * found the same listing. Null = it is new.
 */
export function existingProposalMatch<T extends { id: number; name: string; url?: string | null }>(
  options: T[],
  value: Pick<AccommodationProposalInput, 'name' | 'url'>,
  exceptId?: number,
): T | null {
  const name = value.name.trim().toLowerCase()
  return (
    options.find(
      (option) =>
        option.id !== exceptId &&
        ((value.url != null && option.url === value.url) || option.name.trim().toLowerCase() === name),
    ) ?? null
  )
}
