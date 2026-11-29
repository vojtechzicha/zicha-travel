'use client'

// "Navrhnout ubytování" (docs/PRD-planovani.md): a short form for
// suggesting a place of your own while the trip is being planned. Built
// for people who found something on Booking and just want it in the poll:
// paste the link, the name fills itself in when the link carries one, and
// everything else is optional. The available dates only show up when the
// poll has more than one window. Also edits an existing suggestion.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { Check, CircleCheckBig, X } from 'lucide-react'
import {
  suggestNameFromListingUrl,
  PROPOSAL_LIMITS,
  type PlanningAccommodationOption,
  type PlanningPayload,
} from '@/lib/planning'
import { track } from '@/lib/analytics'
import { useAppTheme } from '../utils/useAppTheme'

interface ProposeAccommodationSheetProps {
  chataId: number
  planning: PlanningPayload
  /** the suggestion being edited; null = a new one */
  editing: PlanningAccommodationOption | null
  /** the viewer already voted: the follow-up offers adding it to the vote */
  hasVote: boolean
  onClose: () => void
  /** reload the chata payload after a save */
  onSaved: () => Promise<void> | void
  /** "Přidat do hlasu": open the vote dialog with the new place ticked */
  onVoteFor: (accommodationId: number) => void
}

const ERROR_KEYS = new Set([
  'name-required',
  'invalid-url',
  'too-long',
  'duplicate',
  'too-many',
  'planning-closed',
  'not-participant',
])

export function ProposeAccommodationSheet({
  chataId,
  planning,
  editing,
  hasVote,
  onClose,
  onSaved,
  onVoteFor,
}: ProposeAccommodationSheetProps) {
  const t = useTranslations('planning.propose')
  const { theme } = useAppTheme()
  const allDateIds = planning.dateOptions.map((option) => option.id)

  const [url, setUrl] = useState(editing?.url ?? '')
  const [name, setName] = useState(editing?.name ?? '')
  const [locationNote, setLocationNote] = useState(editing?.locationNote ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [dateIds, setDateIds] = useState<number[]>(
    editing && editing.dateOptionIds.length > 0 ? editing.dateOptionIds : allDateIds,
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<{ id: number; name: string } | null>(null)
  // the name the link suggested: replaced while the person hasn't typed
  // their own, never overwritten once they have
  const suggestedName = useRef<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const onUrlChange = (value: string) => {
    setUrl(value)
    const guess = suggestNameFromListingUrl(value)
    if (guess && (name.trim() === '' || name === suggestedName.current)) {
      setName(guess)
      suggestedName.current = guess
    }
  }

  const toggleDate = (id: number) =>
    setDateIds((current) =>
      current.includes(id) ? current.filter((d) => d !== id) : [...current, id],
    )

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim() === '') {
      setError(t('errors.name-required'))
      return
    }
    // with no windows yet there is nothing to pick: empty = free in all of them
    if (allDateIds.length > 0 && dateIds.length === 0) {
      setError(t('errors.no-dates'))
      return
    }
    setBusy(true)
    setError(null)
    const body = { chataId, url, name, locationNote, description, dateOptionIds: dateIds }
    try {
      const res = await fetch(
        editing
          ? `/api/trip-accommodation-options/${editing.id}/proposal`
          : '/api/trip-accommodation-options/propose',
        {
          method: editing ? 'PATCH' : 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      )
      const data = (await res.json().catch(() => ({}))) as { id?: number; error?: string }
      if (!res.ok) {
        track('save_failed', {
          operation: editing ? 'planning_place_update' : 'planning_place_propose',
          status: res.status,
          code: data.error,
        })
        setError(
          data.error && ERROR_KEYS.has(data.error)
            ? t(`errors.${data.error}`)
            : t('errors.generic'),
        )
        setBusy(false)
        return
      }
      track('planning_place_proposed', { edited: editing != null })
      await onSaved()
      if (editing) {
        onClose()
        return
      }
      setSaved({ id: Number(data.id), name: name.trim() })
      setBusy(false)
    } catch {
      setError(t('errors.generic'))
      setBusy(false)
    }
  }

  const inputClass =
    'w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm text-gray-900 placeholder-gray-400 ' +
    'dark:bg-white/[0.06] dark:border-white/[0.15] dark:text-gray-100 dark:placeholder-slate-500 ' +
    'focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary'
  const labelClass = 'text-xs font-semibold text-gray-600 dark:text-slate-400'
  const optional = (
    <span className="font-normal text-gray-400 dark:text-slate-500"> · {t('optional')}</span>
  )

  const content = saved ? (
    <div className="px-6 sm:px-8 py-8 flex flex-col items-center text-center gap-3">
      <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center">
        <CircleCheckBig size={28} aria-hidden="true" />
      </div>
      <div className="font-serif text-2xl font-black text-gray-900 dark:text-gray-100">
        {t('savedTitle')}
      </div>
      <p className="m-0 text-sm text-gray-600 dark:text-slate-300 max-w-sm">
        {t('savedBody', { name: saved.name })}
      </p>
      <div className="flex flex-col sm:flex-row gap-2.5 mt-3 w-full sm:w-auto">
        <button
          type="button"
          onClick={() => onVoteFor(saved.id)}
          className="rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold px-5 py-3 transition-colors"
        >
          {hasVote ? t('addToVote') : t('goVote')}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-gray-300 dark:border-white/[0.2] text-sm font-semibold px-5 py-3 text-gray-700 dark:text-slate-200"
        >
          {t('done')}
        </button>
      </div>
    </div>
  ) : (
    <form onSubmit={submit} className="px-6 sm:px-8 py-7 flex flex-col gap-5">
      <div className="pr-10">
        <div className="font-serif text-2xl font-black text-gray-900 dark:text-gray-100">
          {editing ? t('editTitle') : t('title')}
        </div>
        {!editing && (
          <p className="m-0 mt-1 text-sm text-gray-600 dark:text-slate-300">{t('lead')}</p>
        )}
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-400 text-sm">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor="propose-url" className={labelClass}>
          {t('urlLabel')}
        </label>
        <input
          id="propose-url"
          // text, not "url": the browser would refuse a bare
          // "booking.com/…", which the server completes with https://
          type="text"
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          value={url}
          maxLength={PROPOSAL_LIMITS.url}
          onChange={(e) => onUrlChange(e.target.value)}
          placeholder={t('urlPlaceholder')}
          className={inputClass}
        />
        <div className="text-xs text-gray-400 dark:text-slate-500">{t('urlHint')}</div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="propose-name" className={labelClass}>
          {t('nameLabel')}
        </label>
        <input
          id="propose-name"
          type="text"
          value={name}
          maxLength={PROPOSAL_LIMITS.name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('namePlaceholder')}
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="propose-where" className={labelClass}>
          {t('whereLabel')}
          {optional}
        </label>
        <input
          id="propose-where"
          type="text"
          value={locationNote}
          maxLength={PROPOSAL_LIMITS.locationNote}
          onChange={(e) => setLocationNote(e.target.value)}
          placeholder={t('wherePlaceholder')}
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="propose-why" className={labelClass}>
          {t('whyLabel')}
          {optional}
        </label>
        <textarea
          id="propose-why"
          rows={3}
          value={description}
          maxLength={PROPOSAL_LIMITS.description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('whyPlaceholder')}
          className={`${inputClass} resize-y`}
        />
      </div>

      {planning.dateOptions.length > 1 && (
        <div className="flex flex-col gap-2">
          <div className={labelClass}>
            {t('datesLabel')}
            <span className="font-normal text-gray-400 dark:text-slate-500">
              {' '}
              · {t('datesHint')}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {planning.dateOptions.map((option) => {
              const selected = dateIds.includes(option.id)
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleDate(option.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                    selected
                      ? 'border-primary bg-primary/[0.08] text-primary-dark dark:text-primary-light'
                      : 'border-gray-200 text-gray-500 dark:border-white/[0.12] dark:text-slate-400'
                  }`}
                >
                  {selected && <Check size={13} strokeWidth={3} aria-hidden="true" />}
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        className="rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold px-6 py-3.5 shadow-lg shadow-primary/30 transition-colors disabled:opacity-60"
      >
        {busy ? t('saving') : editing ? t('saveEdit') : t('submit')}
      </button>
    </form>
  )

  if (typeof document === 'undefined') return null
  // Portaled outside the ChataView wrapper that carries data-app-theme
  return createPortal(
    <div
      data-app-theme={theme}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? t('editTitle') : t('title')}
    >
      <div className="absolute inset-0 bg-slate-900/60" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#1b212c] dark:border dark:border-white/[0.06] rounded-t-3xl sm:rounded-3xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          aria-label={t('close')}
          onClick={onClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200
                     dark:bg-white/[0.07] dark:hover:bg-white/[0.12]
                     flex items-center justify-center text-gray-500 dark:text-slate-400 transition-colors"
        >
          <X size={18} />
        </button>
        {content}
      </div>
    </div>,
    document.body,
  )
}
