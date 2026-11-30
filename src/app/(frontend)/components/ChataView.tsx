'use client'

import { useEffect, useState, useTransition, useRef, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Header } from './Header'
import { FinanceView } from './FinanceView'
import { FinanceOverview } from './FinanceOverview'
import { InformationView } from './InformationView'
import { OrganizationView } from './OrganizationView'
import { ParticipantsView } from './ParticipantsView'
import { PlanningView } from './PlanningView'
import { CustomTabView } from './CustomTabView'
import { ShoppingView } from './ShoppingView'
import { BeerView } from './BeerView'
import { HeaderSkeleton, ContentSkeleton, ChataSelectorSkeleton } from './Skeleton'
import { ThemeProvider } from './ThemeProvider'
import { useAppTheme } from '../utils/useAppTheme'
import { getThemeColors } from '@/utils/themeColors'
import { setAnalyticsContext, track, trackPageview, type AnalyticsRole } from '@/lib/analytics'
import type { Chata, Participant, Expense, Prepayment, JointAccount } from '@/payload-types'
import type { ChataStats } from '@/utils/calculateStats'
import type { FinanceViewer, LockedParticipant } from '@/lib/financeAccess'
import type { ViewerClaim } from '@/lib/claimRequests'
import {
  CUSTOM_TAB_PARAM,
  CUSTOM_TAB_VIEW,
  resolveCustomTab,
  visibleCustomTabs,
} from '@/lib/customTabs'
import type { PlanningPayload } from '@/lib/planning'
import type { ShoppingPayload } from '@/lib/shopping'
import type { BeerPayload } from '@/lib/beer'

interface ChataData {
  chata: Chata
  participants: Participant[]
  expenses: Expense[]
  prepayments: Prepayment[]
  jointAccounts?: JointAccount[]
  stats: ChataStats
  viewer?: FinanceViewer
  locked?: LockedParticipant[]
  pendingClaims?: number[]
  viewerClaims?: ViewerClaim[]
  planning?: PlanningPayload | null
  /** "Nákup" tab; null while the list is off or the chata is in planning */
  shopping?: ShoppingPayload | null
  beer?: BeerPayload | null
}

interface ChataViewProps {
  slug: string
  allowSwitch: boolean
  initialThemeColor?: string | null
}

// Custom hook for delayed loading indicator
function useDelayedLoading(isLoading: boolean, delay = 200) {
  const [showLoading, setShowLoading] = useState(false)
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    if (isLoading) {
      timeoutRef.current = setTimeout(() => {
        setShowLoading(true)
      }, delay)
    } else {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
      setShowLoading(false)
    }

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
    }
  }, [isLoading, delay])

  return showLoading
}

export function ChataView({ slug, allowSwitch, initialThemeColor }: ChataViewProps) {
  const t = useTranslations('chata.chataView')
  const router = useRouter()
  const searchParams = useSearchParams()
  // Dark mode lives only on the chata detail screens — the attribute set
  // here is what the `dark` Tailwind variant (styles.css) matches against
  const { theme, toggleTheme } = useAppTheme()

  // If participant param is present but no view, default to finance
  type ViewName =
    | 'finance'
    | 'information'
    | 'organization'
    | 'participants'
    | 'finance-overview'
    | 'planning'
    | 'shopping'
    | 'beer'
    | typeof CUSTOM_TAB_VIEW
  const initialView = searchParams.get('view') as ViewName | null
  const [currentView, setCurrentView] = useState<ViewName | null>(
    initialView || (searchParams.get('participant') ? 'finance' : null)
  )
  // `?view=custom&tab=<row id>` — which "Vlastní záložka" is open
  const [customTabId, setCustomTabId] = useState<string | null>(
    initialView === CUSTOM_TAB_VIEW ? searchParams.get(CUSTOM_TAB_PARAM) : null
  )
  const [data, setData] = useState<ChataData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [isNavigating, setIsNavigating] = useState(false)

  // Parse participant ID from URL
  const urlParticipantParam = searchParams.get('participant')
  const urlParticipantId = urlParticipantParam ? parseInt(urlParticipantParam, 10) : null

  const handleParticipantChange = useCallback((participantId: number | null) => {
    const url = new URL(window.location.href)
    if (participantId != null) {
      url.searchParams.set('participant', String(participantId))
    } else {
      url.searchParams.delete('participant')
    }
    window.history.replaceState({}, '', url)
  }, [])

  // Only show loading indicator after 200ms delay to avoid flash
  const showLoadingIndicator = useDelayedLoading(loading, 200)

  // Ambient analytics context: chata slug + coarse role — no identifiers
  useEffect(() => {
    if (!data) return
    const viewerRole = data.viewer?.role
    const role: AnalyticsRole =
      viewerRole === 'superadmin' || viewerRole === 'admin'
        ? viewerRole
        : data.viewer?.authenticated
          ? 'user'
          : 'anonymous'
    setAnalyticsContext({ chata: data.chata.slug ?? slug, role })
  }, [data, slug])

  // Silent reload keeps the current UI (no skeleton) — used after a
  // participant authors/edits/deletes an expense from the frontend
  const loadData = useCallback(
    async (opts?: { silent?: boolean }): Promise<ChataData | null> => {
      try {
        if (!opts?.silent) {
          setLoading(true)
          setError(null)
        }
        const response = await fetch(`/api/chatas/slug/${slug}`)
        if (!response.ok) {
          throw new Error('Chata not found')
        }
        const result = (await response.json()) as ChataData
        setData(result)
        return result
      } catch (err) {
        if (!opts?.silent) {
          setError(err instanceof Error ? err.message : 'Failed to load chata')
        }
        return null
      } finally {
        if (!opts?.silent) {
          setLoading(false)
        }
      }
    },
    [slug]
  )

  useEffect(() => {
    async function fetchData() {
      const result = await loadData()
      if (result) {
        // Set default view based on what's enabled (priority: planning >
        // information > organization > finance) — a planning-phase chata
        // shows ONLY the planning view (docs/PRD-planovani.md)
        if (currentView === null) {
          const hasInfo = result.chata.informationEnabled === true
          const hasOrg =
            result.chata.bedroomOrganizationEnabled === true ||
            result.chata.sharedCarsEnabled === true
          if (result.chata.planningEnabled === true) {
            setCurrentView('planning')
          } else if (hasInfo) {
            setCurrentView('information')
          } else if (hasOrg) {
            setCurrentView('organization')
          } else {
            setCurrentView('finance')
          }
        }
      }
    }

    fetchData()
  }, [slug, currentView, loadData])

  const handleViewChange = (view: ViewName) => {
    startTransition(() => {
      setCurrentView(view)
      setCustomTabId(null)
    })
    // Update URL without reload
    const url = new URL(window.location.href)
    url.searchParams.set('view', view)
    url.searchParams.delete(CUSTOM_TAB_PARAM)
    // Remove participant param when leaving finance view
    if (view !== 'finance') {
      url.searchParams.delete('participant')
    }
    window.history.pushState({}, '', url)
    // pushState bypasses the Next router, so AnalyticsProvider's pathname
    // effect never sees this navigation — count it manually
    track('view_opened', { view })
    trackPageview()
  }

  const handleCustomTabChange = (id: string) => {
    startTransition(() => {
      setCurrentView(CUSTOM_TAB_VIEW)
      setCustomTabId(id)
    })
    const url = new URL(window.location.href)
    url.searchParams.set('view', CUSTOM_TAB_VIEW)
    url.searchParams.set(CUSTOM_TAB_PARAM, id)
    url.searchParams.delete('participant')
    window.history.pushState({}, '', url)
    track('view_opened', { view: CUSTOM_TAB_VIEW })
    trackPageview()
  }

  const handleSwitchChata = () => {
    setIsNavigating(true)
    router.push('/')
  }

  // Show skeleton immediately when navigating to chata selector (no delay - user expects feedback)
  if (isNavigating) {
    return <ChataSelectorSkeleton />
  }

  // Show skeleton during initial loading - keeps the layout stable
  if (loading && !data) {
    // Use current view for navigation, or fall back to URL param / default for initial load
    const rawSkeletonView = currentView || (searchParams.get('view') as ViewName) || 'information'
    // The planning sheet has no skeleton of its own — the information one
    // is the closest shape
    const skeletonView =
      rawSkeletonView === 'finance-overview'
        ? 'finance'
        : rawSkeletonView === 'planning' ||
            rawSkeletonView === CUSTOM_TAB_VIEW ||
            rawSkeletonView === 'shopping' ||
            rawSkeletonView === 'beer'
          ? 'information'
          : rawSkeletonView
    const skeletonColors = getThemeColors(initialThemeColor)

    return (
      <>
        <style
          dangerouslySetInnerHTML={{
            __html: `
              :root {
                --color-primary: ${skeletonColors.primary};
                --color-primary-dark: ${skeletonColors.primaryDark};
                --color-primary-light: ${skeletonColors.primaryLight};
              }
            `,
          }}
        />
        <div className="min-h-screen relative" data-app-theme={theme}>
          <div className="absolute inset-0 bg-gradient-to-b from-slate-900/50 to-slate-900/80 dark:from-[#080c14]/80 dark:to-[#080c14]/95 backdrop-blur-sm z-0 pointer-events-none" />
          <div className="relative z-10 max-w-app mx-auto px-5 py-10">
            {showLoadingIndicator ? (
              <>
                <HeaderSkeleton />
                <ContentSkeleton view={skeletonView} />
              </>
            ) : null}
          </div>
        </div>
      </>
    )
  }

  if (error || !data) {
    return (
      <div className="min-h-screen relative" data-app-theme={theme}>
        <div className="absolute inset-0 bg-gradient-to-b from-slate-900/50 to-slate-900/80 dark:from-[#080c14]/80 dark:to-[#080c14]/95 backdrop-blur-sm z-0 pointer-events-none" />
        <div className="relative z-10 max-w-app mx-auto px-5 py-10">
          <div className="text-center text-white py-20">
            <h1 className="text-4xl font-bold mb-4">{t('notFound')}</h1>
            <p className="text-lg mb-8">{error}</p>
            {allowSwitch && (
              <button
                onClick={handleSwitchChata}
                className="bg-primary hover:bg-primary-dark text-white font-semibold px-6 py-3 rounded-xl transition-colors"
              >
                {t('backToSelection')}
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  const { chata, participants, expenses, prepayments, stats } = data
  // Planning phase: the page is the poll (plus any custom tabs). The other
  // tabs, and with them the public participant/finance data, wait until the
  // trip is booked
  const isPlanning = chata.planningEnabled === true && data.planning != null
  const hasInformation = !isPlanning && chata.informationEnabled === true
  const hasOrganization =
    !isPlanning && (chata.bedroomOrganizationEnabled === true || chata.sharedCarsEnabled === true)
  const hasParticipants = !isPlanning && participants.length > 2
  const hasShopping = !isPlanning && data.shopping != null
  const hasBeer = !isPlanning && data.beer != null
  // Custom tabs stay during planning too: the admin's "Okolí" or "Jak se
  // tam dostat" helps people decide where to go
  const customTabs = visibleCustomTabs(chata.customTabs)
  // a stale `?tab=` (row deleted, emptied) falls back to the default view
  const activeCustomTab =
    currentView === CUSTOM_TAB_VIEW ? resolveCustomTab(customTabs, customTabId) : null
  const activeView = isPlanning
    ? activeCustomTab
      ? CUSTOM_TAB_VIEW
      : 'planning'
    : currentView &&
        currentView !== 'planning' &&
        (currentView !== CUSTOM_TAB_VIEW || activeCustomTab) &&
        (currentView !== 'shopping' || hasShopping) &&
        (currentView !== 'beer' || hasBeer)
      ? currentView
      : hasInformation
        ? 'information'
        : hasOrganization
          ? 'organization'
          : 'finance'
  // The overview is a sub-view of Finance — the Finance tab stays highlighted
  const headerView =
    activeView === 'finance-overview' ? 'finance' : activeView === CUSTOM_TAB_VIEW ? undefined : activeView

  return (
    <ThemeProvider chata={chata}>
      <div className="min-h-screen relative" data-app-theme={theme}>
        <div className="absolute inset-0 bg-gradient-to-b from-slate-900/50 to-slate-900/80 dark:from-[#080c14]/80 dark:to-[#080c14]/95 backdrop-blur-sm z-0 pointer-events-none" />

        <div className="relative z-10 max-w-app mx-auto px-5 py-10">
          <Header
            chataName={chata.name}
            location={chata.location}
            // The banker's name is a participant name too: the anonymous
            // Informace render is indexable and must be name-free (compliance
            // blocker 3), so anonymous viewers only see it on the noindexed
            // views. Signed-in viewers see it everywhere, as before.
            bankerName={
              (data.viewer?.authenticated || activeView !== 'information') &&
              typeof chata.banker === 'object' &&
              chata.banker
                ? chata.banker.name
                : undefined
            }
            currentView={headerView}
            onViewChange={handleViewChange}
            showPlanningTab={isPlanning}
            showFinanceTab={!isPlanning}
            showInformationTab={hasInformation}
            showOrganizationTab={hasOrganization}
            showParticipantsTab={hasParticipants}
            showShoppingTab={hasShopping}
            showBeerTab={hasBeer}
            customTabs={customTabs}
            currentCustomTabId={activeCustomTab?.id ?? null}
            onCustomTabChange={handleCustomTabChange}
            onSwitchChata={allowSwitch ? handleSwitchChata : undefined}
            theme={theme}
            onToggleTheme={toggleTheme}
          />

          {/* Content area with smooth transition */}
          <div
            className={`transition-opacity duration-150 ${isPending ? 'opacity-70' : 'opacity-100'}`}
          >
            {activeView === 'planning' && data.planning ? (
              <PlanningView
                chata={chata}
                participants={participants}
                planning={data.planning}
                viewer={data.viewer}
                onDataChanged={async () => {
                  await loadData({ silent: true })
                }}
              />
            ) : activeView === 'finance' ? (
              <FinanceView
                chata={chata}
                participants={participants}
                expenses={expenses}
                prepayments={prepayments}
                jointAccounts={data.jointAccounts}
                stats={stats}
                viewer={data.viewer}
                locked={data.locked}
                pendingClaims={data.pendingClaims}
                viewerClaims={data.viewerClaims}
                urlParticipantId={urlParticipantId}
                onParticipantChange={handleParticipantChange}
                onOpenOverview={() => handleViewChange('finance-overview')}
                onDataChanged={async () => {
                  await loadData({ silent: true })
                }}
              />
            ) : activeView === 'finance-overview' ? (
              <FinanceOverview
                chata={chata}
                participants={participants}
                expenses={expenses}
                stats={stats}
                signedIn={data.viewer?.authenticated ?? false}
                onBack={() => handleViewChange('finance')}
              />
            ) : activeView === CUSTOM_TAB_VIEW && activeCustomTab ? (
              <CustomTabView
                key={activeCustomTab.id}
                title={activeCustomTab.title}
                icon={activeCustomTab.icon}
                content={activeCustomTab.content}
              />
            ) : activeView === 'shopping' && data.shopping ? (
              <ShoppingView
                chata={chata}
                shopping={data.shopping}
                viewer={data.viewer}
                participants={participants.map((p) => ({ id: p.id, name: p.name }))}
                onDataChanged={async () => {
                  await loadData({ silent: true })
                }}
              />
            ) : activeView === 'beer' && data.beer ? (
              <BeerView
                chata={chata}
                beer={data.beer}
                participants={participants.map((p) => ({ id: p.id, name: p.name }))}
                viewer={data.viewer}
                onDataChanged={async () => {
                  await loadData({ silent: true })
                }}
              />
            ) : activeView === 'organization' ? (
              <OrganizationView
                chata={chata}
                participants={participants}
                viewer={data.viewer}
                onDataChanged={async () => {
                  await loadData({ silent: true })
                }}
              />
            ) : activeView === 'participants' ? (
              <ParticipantsView
                chata={chata}
                participants={participants}
                viewer={data.viewer}
                locked={data.locked}
                pendingClaims={data.pendingClaims}
                viewerClaims={data.viewerClaims}
                onDataChanged={async () => {
                  await loadData({ silent: true })
                }}
              />
            ) : (
              <InformationView
                chata={chata}
                participants={participants}
                stats={stats}
                viewer={data.viewer}
                onOpenFinance={() => handleViewChange('finance')}
              />
            )}
          </div>
        </div>
      </div>
    </ThemeProvider>
  )
}
