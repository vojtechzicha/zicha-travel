'use client'

// "Plánování" — the pre-chata phase view (docs/PRD-planovani.md, design
// canvas "Plánování chaty"). One white sheet: hero with the candidate
// months and the admin's intro, the date windows, the accommodation cards
// with per-date availability, and the vote. Anonymous visitors get the
// "Chci jet" call to action plus a hint that results come after voting;
// chata admins and viewers with a linked participant here see who joined
// and the tallies instead.

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  BarChart3,
  CalendarRange,
  Camera,
  CircleCheckBig,
  ExternalLink,
  Home,
  Map as MapIcon,
  MapPinned,
  Plus,
  Users,
} from 'lucide-react'
import { useTranslations, useLocale } from 'next-intl'
import type { AppLocale } from '@/i18n/config'
import type { Chata, Participant } from '@/payload-types'
import { anonymousViewer, type FinanceViewer } from '@/lib/financeAccess'
import { nightsLabel } from '@/lib/chataSelection'
import {
  accommodationAvailableFor,
  canSeePlanningResults,
  planningMonthsLabel,
  tallyVotes,
  type PlanningAccommodationOption,
  type PlanningPayload,
  type PlanningTallyRow,
  type PendingVoteIntent,
} from '@/lib/planning'
import { track } from '@/lib/analytics'
import {
  AccentCard,
  HintCard,
  PersonChip,
  Sheet,
  SheetHeading,
  StatStrip,
  StatusBadge,
} from './SheetUi'
import { PlanningVoteFlow } from './PlanningVoteFlow'
import { PlanningMap, type PlanningMapPin } from './PlanningMap'
import { PhotoLightbox, type LightboxPhoto } from './PhotoLightbox'
import { ProposeAccommodationSheet } from './ProposeAccommodationSheet'
import { mapyLink } from '@/lib/staticMap'

interface PlanningViewProps {
  chata: Chata
  participants: Participant[]
  planning: PlanningPayload
  viewer?: FinanceViewer
  onDataChanged: () => Promise<void> | void
}

// The card image placeholders cycle through muted tones so cards without a
// photo still read apart from each other (design canvas)
const PLACEHOLDER_TONES = [
  'linear-gradient(135deg, #d6c7b2, #a89579)',
  'linear-gradient(135deg, #a9c0b4, #718c7d)',
  'linear-gradient(135deg, #c2b8d6, #8a7fa8)',
  'linear-gradient(135deg, #b8cdd6, #7c99a8)',
]

// Listing links are admin-entered: render only http(s) ones as links
const listingHref = (url: string | null | undefined): string | null =>
  typeof url === 'string' && /^https?:\/\/\S+$/i.test(url.trim()) ? url.trim() : null

function optionNights(option: { dateFrom: string; dateTo: string }): number {
  return Math.round(
    (new Date(option.dateTo).getTime() - new Date(option.dateFrom).getTime()) / 86_400_000,
  )
}

export function PlanningView({
  chata,
  participants,
  planning,
  viewer = anonymousViewer,
  onDataChanged,
}: PlanningViewProps) {
  const t = useTranslations('planning')
  const locale = useLocale() as AppLocale
  const [dialogOpen, setDialogOpen] = useState(false)
  // "Navrhnout ubytování": the form (new or editing one), a place to tick in
  // the vote dialog right after suggesting it, and the inline delete question
  const [proposing, setProposing] = useState<{ editing: PlanningAccommodationOption | null } | null>(
    null,
  )
  const [extraPlaceId, setExtraPlaceId] = useState<number | null>(null)
  // the vote dialog opened from "Víš o jiném místě?" by somebody who
  // isn't in the trip yet: the suggestion fields start open
  const [voteWithProposal, setVoteWithProposal] = useState(false)
  const [deleting, setDeleting] = useState<{ id: number; busy: boolean; failed: boolean } | null>(
    null,
  )
  // A pending vote that could not be confirmed at sign-in prefills the dialog
  const [fallbackIntent, setFallbackIntent] = useState<PendingVoteIntent | null>(null)
  const pendingHandled = useRef<number | null>(null)
  // The vote must stay one tap away at every scroll position: while the
  // inline CTA card is out of the viewport, a floating "Chci jet" button
  // takes over (same FAB pattern as Finance's "Přidat výdaj")
  const ctaRef = useRef<HTMLDivElement | null>(null)
  const [ctaInView, setCtaInView] = useState(true)
  // the cottage gallery open in the lightbox, and the card a map pin pointed at
  const [gallery, setGallery] = useState<{ photos: LightboxPhoto[]; index: number } | null>(null)
  const [highlightId, setHighlightId] = useState<number | null>(null)
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (highlightTimer.current) clearTimeout(highlightTimer.current)
  }, [])
  const showPlace = (id: number) => {
    document
      .getElementById(`place-${id}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightId(id)
    if (highlightTimer.current) clearTimeout(highlightTimer.current)
    highlightTimer.current = setTimeout(() => setHighlightId(null), 1800)
  }

  // "Nepotvrzené hlasy" (docs/PRD-planovani.md): the slug API already tried
  // to record the signed-in viewer's pending vote; what it ships here is
  // the one it could NOT record (name taken meanwhile, options changed) —
  // open the dialog prefilled so the voter can finish by hand
  useEffect(() => {
    if (!viewer.authenticated || !planning.pendingVote) return
    if (pendingHandled.current === planning.pendingVote.id) return
    pendingHandled.current = planning.pendingVote.id
    setFallbackIntent(planning.pendingVote)
    setDialogOpen(true)
  }, [viewer.authenticated, planning.pendingVote])

  const [withdrawing, setWithdrawing] = useState<'ask' | 'busy' | null>(null)
  const [withdrawError, setWithdrawError] = useState<string | null>(null)
  const withdraw = async () => {
    setWithdrawing('busy')
    setWithdrawError(null)
    try {
      const res = await fetch('/api/trip-votes/withdraw', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId: viewerVote?.participantId }),
      })
      if (!res.ok) {
        track('save_failed', { operation: 'planning_vote_withdraw', status: res.status })
        setWithdrawError(t('results.withdrawFailed'))
        setWithdrawing('ask')
        return
      }
      track('planning_vote_withdrawn', {})
      await onDataChanged()
      setWithdrawing(null)
    } catch {
      setWithdrawError(t('results.withdrawFailed'))
      setWithdrawing('ask')
    }
  }

  const deletePlace = async (id: number) => {
    setDeleting({ id, busy: true, failed: false })
    try {
      const res = await fetch(`/api/trip-accommodation-options/${id}/proposal`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      if (!res.ok) {
        track('save_failed', { operation: 'planning_place_delete', status: res.status })
        setDeleting({ id, busy: false, failed: true })
        return
      }
      track('planning_place_deleted', {})
      await onDataChanged()
      setDeleting(null)
    } catch {
      setDeleting({ id, busy: false, failed: true })
    }
  }

  const canSeeResults = canSeePlanningResults(viewer)
  const votes = useMemo(() => planning.votes ?? [], [planning.votes])
  const tally = useMemo(
    () => tallyVotes(votes, planning.dateOptions, planning.accommodations),
    [votes, planning.dateOptions, planning.accommodations],
  )

  const participantById = useMemo(
    () => new Map(participants.map((p) => [p.id, p])),
    [participants],
  )
  const ownIds = new Set(viewer.linkedParticipantIds)
  const viewerVote = votes.find((vote) => ownIds.has(vote.participantId)) ?? null
  const myParticipant =
    participants.find((p) => viewer.linkedParticipantIds.includes(p.id)) ?? null

  const monthsLabel = planningMonthsLabel(planning.dateOptions, locale)
  const nightsPerOption = planning.dateOptions.map(optionNights)
  const uniformNights =
    nightsPerOption.length > 0 && nightsPerOption.every((n) => n === nightsPerOption[0] && n > 0)
      ? nightsPerOption[0]
      : null

  const dateById = useMemo(
    () => new Map(planning.dateOptions.map((option) => [option.id, option])),
    [planning.dateOptions],
  )
  const availableCountFor = (dateId: number) =>
    planning.accommodations.filter((place) => accommodationAvailableFor(place, [dateId])).length

  // Cards and map pins share one number, so "the 3" means the same place in both
  const mapPins: PlanningMapPin[] = planning.accommodations.flatMap((place, idx) =>
    place.lat != null && place.lng != null
      ? [{ id: place.id, number: idx + 1, name: place.name, lat: place.lat, lng: place.lng }]
      : [],
  )
  const showMap = mapPins.length > 0 || planning.destination != null

  const voterNames = votes
    .map((vote) => participantById.get(vote.participantId))
    .filter((p): p is Participant => p != null)

  const loginHref =
    typeof window !== 'undefined'
      ? `/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`
      : '/login'

  const tallyRows = (
    rows: PlanningTallyRow[],
    labelOf: (id: number) => string,
  ): React.ReactNode => (
    <div className="flex flex-col gap-2">
      {rows.map((row) => (
        <div key={row.id} className="flex items-center gap-3.5">
          <span className="w-[130px] sm:w-[160px] shrink-0 text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
            {labelOf(row.id)}
          </span>
          <div className="flex-1 h-2.5 rounded-full bg-gray-100 dark:bg-white/[0.08] overflow-hidden">
            <div
              className={`h-full rounded-full ${row.leading ? 'bg-primary' : 'bg-gray-200 dark:bg-white/[0.18]'}`}
              style={{ width: `${Math.round(row.share * 100)}%` }}
            />
          </div>
          <span className="w-[84px] shrink-0 text-[13px] text-gray-500 dark:text-slate-400 text-right whitespace-nowrap">
            {t('results.fraction', { count: row.count, total: tally.total })}{' '}
            {row.leading && <StatusBadge tone="green">{t('results.leading')}</StatusBadge>}
          </span>
        </div>
      ))}
    </div>
  )

  const showCta = !viewerVote

  useEffect(() => {
    if (!showCta) return
    const el = ctaRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setCtaInView(entry.isIntersecting))
    observer.observe(el)
    return () => observer.disconnect()
  }, [showCta])

  const ctaCard = (
    <div
      ref={ctaRef}
      className="rounded-2xl border border-primary/30 bg-primary/[0.06] dark:border-primary/40 dark:bg-primary/10 px-5 py-5 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 mt-7"
    >
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-primary-dark dark:text-primary-light">
          {t('cta.label')}
        </div>
        <div className="font-serif text-xl font-black text-gray-900 dark:text-gray-100">
          {t('cta.title')}
        </div>
        <div className="text-[13.5px] leading-relaxed text-gray-700 dark:text-slate-300">
          {t('cta.body')}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setDialogOpen(true)}
        className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-primary hover:bg-primary-dark
                   text-white text-sm font-bold px-6 py-3.5 shadow-lg shadow-primary/35 transition-colors
                   whitespace-nowrap self-stretch sm:self-center"
      >
        <CircleCheckBig size={16} aria-hidden="true" />
        {t('cta.button')}
      </button>
    </div>
  )

  return (
    <>
      <Sheet>
        {/* ── hero ── */}
        <div className="flex flex-col items-center gap-3.5 text-center pt-2 pb-6">
          <div
            className="inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-[11px] sm:text-xs
                       font-bold uppercase tracking-[0.06em] border-primary/25 bg-primary/10
                       text-primary-dark dark:border-primary/40 dark:bg-primary/15 dark:text-primary-light"
          >
            {t('hero.badge')}
          </div>
          {monthsLabel && (
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-gray-400 dark:text-slate-500">
                {t('hero.whenTitle')}
              </div>
              <div className="font-serif text-xl sm:text-[26px] font-black text-gray-900 dark:text-gray-100">
                {monthsLabel}
              </div>
              <div className="text-[13px] text-gray-500 dark:text-slate-400">
                {uniformNights
                  ? t('hero.nightsNote', { nights: nightsLabel(uniformNights, locale) })
                  : t('hero.note')}
              </div>
            </div>
          )}
          {planning.intro && (
            <p className="max-w-[620px] m-0 text-[14.5px] leading-relaxed text-gray-700 dark:text-slate-300">
              {planning.intro}
            </p>
          )}
        </div>

        <StatStrip
          items={[
            {
              value: planning.dateOptions.length,
              label: t('stats.dates', { count: planning.dateOptions.length }),
            },
            {
              value: planning.accommodations.length,
              label: t('stats.places', { count: planning.accommodations.length }),
            },
            ...(planning.voteCount > 0
              ? [
                  {
                    value: planning.voteCount,
                    label: t('stats.votes', { count: planning.voteCount }),
                  },
                ]
              : []),
          ]}
        />

        {/* ── viewer's own vote ── */}
        {canSeeResults && viewerVote && (
          <AccentCard
            label={t('results.yourVote')}
            className="mt-6"
            action={
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDialogOpen(true)}
                  className="text-[13px] font-semibold text-primary-dark dark:text-primary-light hover:underline underline-offset-2"
                >
                  {t('results.edit')}
                </button>
                {withdrawing == null && (
                  <button
                    type="button"
                    onClick={() => setWithdrawing('ask')}
                    className="text-[13px] font-semibold text-gray-500 dark:text-slate-400 hover:underline underline-offset-2"
                  >
                    {t('results.withdraw')}
                  </button>
                )}
              </div>
            }
          >
            <div className="flex flex-col gap-1.5 text-sm text-gray-700 dark:text-slate-200">
              <div className="flex gap-3">
                <span className="w-24 shrink-0 text-gray-400 dark:text-slate-500">
                  {t('results.datesLabel')}
                </span>
                <span>
                  {viewerVote.dateOptionIds
                    .map((id) => dateById.get(id)?.label)
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
              <div className="flex gap-3">
                <span className="w-24 shrink-0 text-gray-400 dark:text-slate-500">
                  {t('results.placesLabel')}
                </span>
                <span>
                  {viewerVote.accommodationOptionIds.length > 0
                    ? viewerVote.accommodationOptionIds
                        .map(
                          (id) =>
                            planning.accommodations.find((place) => place.id === id)?.name,
                        )
                        .filter(Boolean)
                        .join(', ')
                    : t('results.noPlaces')}
                </span>
              </div>
              {withdrawing != null && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                  <span className="text-gray-700 dark:text-slate-200">{t('results.withdrawAsk')}</span>
                  <button
                    type="button"
                    onClick={withdraw}
                    disabled={withdrawing === 'busy'}
                    className="rounded-full bg-red-600 hover:bg-red-700 text-white font-semibold px-3 py-1 transition-colors disabled:opacity-60"
                  >
                    {t('results.withdrawYes')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawing(null)
                      setWithdrawError(null)
                    }}
                    disabled={withdrawing === 'busy'}
                    className="rounded-full border border-gray-300 dark:border-white/[0.2] font-semibold px-3 py-1 transition-colors disabled:opacity-60"
                  >
                    {t('results.withdrawNo')}
                  </button>
                  {withdrawError && (
                    <span className="text-red-600 dark:text-red-400">{withdrawError}</span>
                  )}
                </div>
              )}
            </div>
          </AccentCard>
        )}

        {/* ── date options ── */}
        {planning.dateOptions.length > 0 && (
          <>
            <SheetHeading icon={CalendarRange} title={t('dates.title')} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {planning.dateOptions.map((option) => {
                const available = availableCountFor(option.id)
                const allAvailable = available === planning.accommodations.length
                return (
                  <div
                    key={option.id}
                    className="rounded-2xl border border-gray-200 dark:border-white/[0.12] px-5 py-4 flex flex-col gap-1.5"
                  >
                    <div className="font-serif text-lg sm:text-xl font-black text-gray-900 dark:text-gray-100">
                      {option.label}
                    </div>
                    {option.note && (
                      <div className="text-[13px] text-gray-500 dark:text-slate-400">
                        {option.note}
                      </div>
                    )}
                    {planning.accommodations.length > 0 && (
                      <div className="mt-1">
                        <StatusBadge tone={allAvailable ? 'green' : 'gray'}>
                          {t('dates.availablePlaces', { count: available })}
                        </StatusBadge>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </>
        )}

        {/* ── map ── */}
        {showMap && (
          <>
            <SheetHeading
              icon={MapIcon}
              title={t('map.title')}
              aside={mapPins.length > 0 ? t('map.hint') : undefined}
            />
            <PlanningMap
              pins={mapPins}
              destination={planning.destination}
              onSelect={showPlace}
            />
          </>
        )}

        {/* ── accommodation options ── */}
        {(planning.accommodations.length > 0 || planning.canPropose) && (
          <>
            <SheetHeading
              icon={Home}
              title={t('places.title')}
              aside={
                planning.accommodations.length > 0
                  ? t('places.count', { count: planning.accommodations.length })
                  : undefined
              }
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {planning.accommodations.map((place: PlanningAccommodationOption, idx) => {
                const windowIds =
                  place.dateOptionIds.length > 0
                    ? place.dateOptionIds
                    : planning.dateOptions.map((option) => option.id)
                const limited =
                  place.dateOptionIds.length > 0 &&
                  place.dateOptionIds.length < planning.dateOptions.length
                const photos = place.photos ?? (place.imageUrl ? [{ url: place.imageUrl, alt: null }] : [])
                const cover = photos[0]?.url ?? null
                const onMap = place.lat != null && place.lng != null
                const href = listingHref(place.url)
                return (
                  <div
                    key={place.id}
                    id={`place-${place.id}`}
                    className={`rounded-2xl border overflow-hidden flex flex-col scroll-mt-24 transition-shadow duration-300 ${
                      highlightId === place.id
                        ? 'border-primary ring-4 ring-primary/30'
                        : 'border-gray-200 dark:border-white/[0.12]'
                    }`}
                  >
                    <div className="relative">
                      {cover ? (
                        <button
                          type="button"
                          onClick={() =>
                            setGallery({
                              photos: photos.map((photo) => ({
                                url: photo.url,
                                alt: photo.alt || place.name,
                              })),
                              index: 0,
                            })
                          }
                          aria-label={t('places.openPhotos', { name: place.name })}
                          className="block w-full"
                        >
                          <img
                            src={cover}
                            alt={place.name}
                            loading="lazy"
                            className="h-[150px] sm:h-[170px] w-full object-cover"
                          />
                          {photos.length > 1 && (
                            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/60 text-white text-xs font-semibold px-2.5 py-1">
                              <Camera size={13} aria-hidden="true" />
                              {t('places.photoCount', { count: photos.length })}
                            </span>
                          )}
                        </button>
                      ) : (
                        <div
                          className="h-[150px] sm:h-[170px] flex items-center justify-center text-white/80"
                          style={{ background: PLACEHOLDER_TONES[idx % PLACEHOLDER_TONES.length] }}
                        >
                          <Home size={28} aria-hidden="true" />
                        </div>
                      )}
                      {onMap && mapPins.length > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2.5 left-2.5 w-7 h-7 rounded-full bg-primary text-white text-[13px] font-black flex items-center justify-center border-2 border-white shadow-md pointer-events-none"
                        >
                          {idx + 1}
                        </span>
                      )}
                    </div>
                    <div className="p-4 sm:px-5 flex flex-col gap-2 flex-1">
                      <div>
                        <div className="font-serif text-[17px] font-bold text-gray-900 dark:text-gray-100">
                          {place.name}
                        </div>
                        {place.locationNote && (
                          <div className="text-[13px] text-gray-500 dark:text-slate-400">
                            {place.locationNote}
                          </div>
                        )}
                      </div>
                      {/* Admin-entered texts are Czech in both UI locales; lang="cs"
                          keeps the hyphenation Czech, which justify depends on */}
                      {place.description && (
                        <p
                          lang="cs"
                          className="m-0 text-[13.5px] leading-relaxed text-gray-700 dark:text-slate-300 sm:text-justify hyphens-auto"
                        >
                          {place.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 mt-auto">
                        {windowIds.map((id) => {
                          const option = dateById.get(id)
                          if (!option) return null
                          return (
                            <span
                              key={id}
                              className="rounded-full bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300 text-xs font-semibold px-2.5 py-1"
                            >
                              {option.label}
                            </span>
                          )
                        })}
                        {limited && (
                          <span className="text-xs text-gray-400 dark:text-slate-500">
                            {t('places.limitedNote')}
                          </span>
                        )}
                      </div>
                      {(href || onMap) && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          {href && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary-dark dark:text-primary-light hover:underline underline-offset-2"
                            >
                              {t('places.viewListing')}
                              <ExternalLink size={13} aria-hidden="true" />
                            </a>
                          )}
                          {onMap && (
                            <a
                              href={mapyLink({ lat: place.lat as number, lng: place.lng as number })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-gray-500 dark:text-slate-400 hover:underline underline-offset-2"
                            >
                              <MapPinned size={13} aria-hidden="true" />
                              {t('places.onMap')}
                            </a>
                          )}
                        </div>
                      )}
                      {(place.proposedBy?.name || place.canEdit) && (
                        <div className="mt-1 pt-2.5 border-t border-gray-100 dark:border-white/[0.08] flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px]">
                          {place.proposedBy?.name && (
                            <span className="text-gray-500 dark:text-slate-400 mr-auto">
                              {place.proposedBy && ownIds.has(place.proposedBy.participantId)
                                ? t('places.proposedByYou')
                                : t('places.proposedBy', { name: place.proposedBy.name })}
                            </span>
                          )}
                          {place.canEdit && deleting?.id !== place.id && (
                            <span className="flex items-center gap-3 ml-auto">
                              <button
                                type="button"
                                onClick={() => setProposing({ editing: place })}
                                className="font-semibold text-primary-dark dark:text-primary-light hover:underline underline-offset-2"
                              >
                                {t('places.edit')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleting({ id: place.id, busy: false, failed: false })}
                                className="font-semibold text-gray-500 dark:text-slate-400 hover:underline underline-offset-2"
                              >
                                {t('places.delete')}
                              </button>
                            </span>
                          )}
                          {deleting?.id === place.id && (
                            <span className="w-full flex flex-wrap items-center gap-2">
                              <span className="text-gray-700 dark:text-slate-200">
                                {t('places.deleteAsk', { name: place.name })}
                                {(() => {
                                  const count =
                                    tally.accommodations.find((row) => row.id === place.id)?.count ?? 0
                                  return count > 0 ? ` ${t('places.deleteVotes', { count })}` : ''
                                })()}
                              </span>
                              <button
                                type="button"
                                disabled={deleting.busy}
                                onClick={() => deletePlace(place.id)}
                                className="rounded-full bg-red-600 hover:bg-red-700 text-white font-semibold px-3 py-1 transition-colors disabled:opacity-60"
                              >
                                {t('places.deleteYes')}
                              </button>
                              <button
                                type="button"
                                disabled={deleting.busy}
                                onClick={() => setDeleting(null)}
                                className="rounded-full border border-gray-300 dark:border-white/[0.2] font-semibold px-3 py-1 transition-colors disabled:opacity-60"
                              >
                                {t('places.deleteNo')}
                              </button>
                              {deleting.failed && (
                                <span className="text-red-600 dark:text-red-400">
                                  {t('places.deleteFailed')}
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}

              {/* "Víš o jiném místě?" — the way in for suggestions. Those who
                  can't suggest yet (not in the trip) are pointed at the vote */}
              <div className="rounded-2xl border-2 border-dashed border-gray-200 dark:border-white/[0.14] flex flex-col items-center justify-center text-center gap-2 px-5 py-7 min-h-[180px]">
                <div className="w-11 h-11 rounded-full bg-primary/10 text-primary-dark dark:bg-primary/15 dark:text-primary-light flex items-center justify-center">
                  <Plus size={22} aria-hidden="true" />
                </div>
                <div className="font-serif text-[17px] font-bold text-gray-900 dark:text-gray-100">
                  {t('places.addTitle')}
                </div>
                <p className="m-0 text-[13.5px] leading-relaxed text-gray-600 dark:text-slate-300 max-w-[260px]">
                  {planning.canPropose ? t('places.addBody') : t('places.addVoteFirst')}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (planning.canPropose) {
                      setProposing({ editing: null })
                    } else {
                      setVoteWithProposal(true)
                      setDialogOpen(true)
                    }
                  }}
                  className="mt-1 rounded-xl border-2 border-primary text-primary-dark dark:text-primary-light hover:bg-primary/[0.06] text-sm font-bold px-5 py-2.5 transition-colors"
                >
                  {planning.canPropose ? t('places.addButton') : t('places.addVoteButton')}
                </button>
                {!viewer.authenticated && (
                  <div className="text-xs text-gray-500 dark:text-slate-400">
                    {t('places.signInHint')}{' '}
                    <a href={loginHref} className="font-semibold text-gray-700 dark:text-slate-200 underline underline-offset-2">
                      {t('places.signIn')}
                    </a>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* ── vote / results ── */}
        {canSeeResults ? (
          <>
            {!viewerVote && ctaCard}
            <SheetHeading
              icon={Users}
              title={t('results.votersTitle')}
              aside={
                voterNames.length > 0
                  ? t('results.votersCount', { count: voterNames.length })
                  : undefined
              }
            />
            {voterNames.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {voterNames.map((p) => (
                  <PersonChip key={p.id} highlight={ownIds.has(p.id)}>
                    {p.name}
                  </PersonChip>
                ))}
              </div>
            ) : (
              <p className="m-0 text-sm text-gray-500 dark:text-slate-400">
                {t('results.noVotes')}
              </p>
            )}

            {tally.total > 0 && (
              <>
                <SheetHeading icon={BarChart3} title={t('results.title')} />
                <div className="flex flex-col gap-5">
                  <div className="flex flex-col gap-2.5">
                    <div className="text-xs font-bold uppercase tracking-[0.06em] text-gray-400 dark:text-slate-500">
                      {t('results.datesSection')}
                    </div>
                    {tallyRows(tally.dates, (id) => dateById.get(id)?.label ?? '')}
                  </div>
                  {planning.accommodations.length > 0 && (
                    <div className="flex flex-col gap-2.5">
                      <div className="text-xs font-bold uppercase tracking-[0.06em] text-gray-400 dark:text-slate-500">
                        {t('results.placesSection')}
                      </div>
                      {tallyRows(
                        tally.accommodations,
                        (id) =>
                          planning.accommodations.find((place) => place.id === id)?.name ?? '',
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="mt-7">
              <HintCard>{t('results.note')}</HintCard>
            </div>
          </>
        ) : (
          <>
            {ctaCard}
            <div className="mt-3">
              <HintCard>
                <span>{t('cta.anonHint')}</span>
                <a
                  href={loginHref}
                  className="font-semibold text-gray-600 dark:text-slate-300 whitespace-nowrap"
                >
                  {t('cta.signIn')}
                </a>
              </HintCard>
            </div>
          </>
        )}
      </Sheet>

      {/* Floating vote button while the inline CTA is scrolled away.
          Portaled to <body>: the view lives in a `relative z-10` container
          and the site footer would otherwise paint over the fixed button. */}
      {showCta &&
        !ctaInView &&
        !dialogOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            aria-label={t('cta.button')}
            className="fixed z-40 bottom-6 right-5 lg:bottom-8 lg:right-8 flex items-center
                       justify-center gap-2.5 rounded-full bg-primary hover:bg-primary-dark
                       text-white font-bold text-[15px] px-6 py-3.5 shadow-xl shadow-primary/50
                       transition-colors motion-safe:animate-slideUp"
          >
            <CircleCheckBig size={18} strokeWidth={2.5} aria-hidden="true" />
            {t('cta.button')}
          </button>,
          document.body,
        )}

      {gallery && (
        <PhotoLightbox
          photos={gallery.photos}
          index={gallery.index}
          onClose={() => setGallery(null)}
          onNavigate={(index) => setGallery((g) => (g ? { ...g, index } : g))}
        />
      )}

      {proposing && (
        <ProposeAccommodationSheet
          chataId={chata.id}
          planning={planning}
          editing={proposing.editing}
          hasVote={viewerVote != null}
          onClose={() => setProposing(null)}
          onSaved={onDataChanged}
          onVoteFor={(id) => {
            setProposing(null)
            setExtraPlaceId(id)
            setDialogOpen(true)
          }}
        />
      )}

      {dialogOpen && (
        <PlanningVoteFlow
          chata={chata}
          planning={planning}
          viewerName={myParticipant?.name ?? null}
          participantId={viewerVote?.participantId ?? null}
          authenticated={viewer.authenticated}
          pendingApproval={
            fallbackIntent?.needsApproval && !fallbackIntent.issue ? { id: fallbackIntent.id } : null
          }
          onDiscarded={async () => {
            setFallbackIntent(null)
            await onDataChanged()
          }}
          initialName={fallbackIntent?.name ?? null}
          initialIssue={fallbackIntent?.issue ?? null}
          initialDateIds={viewerVote?.dateOptionIds ?? fallbackIntent?.dateOptionIds ?? []}
          initialAccommodationIds={[
            ...new Set([
              ...(viewerVote?.accommodationOptionIds ?? fallbackIntent?.accommodationOptionIds ?? []),
              ...(extraPlaceId != null ? [extraPlaceId] : []),
            ]),
          ]}
          initialProposal={fallbackIntent?.proposal ?? null}
          startWithProposal={voteWithProposal}
          onClose={() => {
            setDialogOpen(false)
            setExtraPlaceId(null)
            setVoteWithProposal(false)
          }}
          onVoted={onDataChanged}
        />
      )}
    </>
  )
}
