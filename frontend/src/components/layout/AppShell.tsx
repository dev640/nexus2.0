import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Menu, TriangleAlert } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { AlertToasts } from './AlertToasts'
import { useDeviceAlerts } from '../../hooks/useDeviceAlerts'
import { setAlertNavigator } from '../../lib/deviceAlerts'
import { useAppStore } from '../../store/useAppStore'
import { adminNavItem } from './navIcons'
import { primaryNav, secondaryNav } from '../../lib/nav'

/** The label of the page currently on screen, for the workspace top bar. */
function pageLabel(pathname: string): string {
  if (pathname === '/') return 'Home'
  const all = [...primaryNav, ...secondaryNav, adminNavItem]
  const match = all.find((item) => item.path !== '/' && pathname.startsWith(item.path))
  return match?.label ?? 'Home'
}

export function AppShell({ children }: { children: ReactNode }) {
  // Mounted here rather than on a page: an alert about a task, a wiki page or a
  // chat message has to reach the user wherever they happen to be.
  useDeviceAlerts()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const navigate = useNavigate()

  // A system popup is clicked outside the React tree, so the alert layer needs a
  // way back in: it gets the router's navigate, and clicking a popup then moves
  // the app to the page it points at instead of reloading it.
  useEffect(() => {
    setAlertNavigator((path) => navigate(path))
    return () => setAlertNavigator(null)
  }, [navigate])
  const location = useLocation()
  const syncError = useAppStore((s) => s.syncError)
  const isLoading = useAppStore((s) => s.isLoading)

  useEffect(() => {
    document.body.style.overflow = mobileNavOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [mobileNavOpen])

  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

  return (
    <div className="workspace-shell flex h-screen w-full flex-col bg-paper lg:flex-row">
      <header className="workspace-mobile-bar flex shrink-0 items-center justify-between border-b border-line bg-white/85 px-4 py-3 backdrop-blur-md lg:hidden">
        <img src="/logo-wordmark.png" alt="Nexus" className="h-7 w-auto" />
        <button
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open menu"
          className="rounded-lg border border-line p-2 text-ink transition-colors hover:bg-paper"
        >
          <Menu size={18} strokeWidth={1.5} />
        </button>
      </header>

      <Sidebar mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />

      <main
        key={location.pathname}
        className={`workspace-main ${location.pathname === '/' ? 'workspace-main--home' : ''} animate-page-in flex-1 overflow-y-auto`}
      >
        <div className="workspace-topbar sticky top-0 z-30 hidden items-center justify-between gap-4 border-b border-line/70 bg-paper/85 px-8 py-3 backdrop-blur-md lg:flex">
          <div className="flex items-center gap-2 text-sm">
            <span className="workspace-topbar__brand font-display text-[15px] tracking-tight text-mute">Nexus</span>
            <span className="text-line-strong">/</span>
            <span className="font-medium text-ink">{pageLabel(location.pathname)}</span>
          </div>
          <div className="workspace-topbar__meta flex items-center gap-3">
            <span className="workspace-topbar__status hidden items-center gap-1.5 text-[11px] font-medium text-mute xl:inline-flex">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success shadow-[0_0_0_3px_rgb(21_128_61/12%)]" />
              Workspace live
            </span>
            <span className="workspace-topbar__date text-[11px] font-medium uppercase tracking-[0.14em] text-mute">
              {today}
            </span>
          </div>
        </div>

        {syncError && (
          <div className="workspace-sync flex items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
            <TriangleAlert size={14} strokeWidth={1.5} />
            <span>{syncError}</span>
            <button
              onClick={() => useAppStore.setState({ syncError: null })}
              className="ml-auto font-medium hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}
        {isLoading && (
          <div className="workspace-loading h-0.5 w-full overflow-hidden bg-paper">
            <div className="h-full w-1/3 animate-pulse bg-ink/40" />
          </div>
        )}
        {children}
      </main>

      <AlertToasts />
    </div>
  )
}
