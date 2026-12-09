import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { Login } from './pages/Login'
import { Landing } from './pages/Landing'
import { ChangePassword } from './pages/ChangePassword'
import { useAppStore } from './store/useAppStore'
import { IntroLoader } from './components/ui/IntroLoader'

// The marketing site is the entry point for every visitor, so Landing and Login
// stay in the initial bundle and paint immediately. The workspace is only ever
// reached after a session is resolved, and it is eighteen pages deep -- pulling
// them all into one entry chunk shipped ~676 kB to people who only wanted the
// landing page, and tripped Vite's chunk-size warning on every deploy. Each is
// now fetched the first time its route is visited.
const AppShell = lazy(() =>
  import('./components/layout/AppShell').then((m) => ({ default: m.AppShell })),
)
const Home = lazy(() => import('./pages/Home').then((m) => ({ default: m.Home })))
const MyWork = lazy(() => import('./pages/MyWork').then((m) => ({ default: m.MyWork })))
const Inbox = lazy(() => import('./pages/Inbox').then((m) => ({ default: m.Inbox })))
const Projects = lazy(() => import('./pages/Projects').then((m) => ({ default: m.Projects })))
const Sprints = lazy(() => import('./pages/Sprints').then((m) => ({ default: m.Sprints })))
const Board = lazy(() => import('./pages/Board').then((m) => ({ default: m.Board })))
const Backlog = lazy(() => import('./pages/Backlog').then((m) => ({ default: m.Backlog })))
const Calendar = lazy(() => import('./pages/Calendar').then((m) => ({ default: m.Calendar })))
const Wiki = lazy(() => import('./pages/Wiki').then((m) => ({ default: m.Wiki })))
const Whiteboard = lazy(() =>
  import('./pages/Whiteboard').then((m) => ({ default: m.Whiteboard })),
)
const ChatPage = lazy(() => import('./pages/Chat').then((m) => ({ default: m.ChatPage })))
const Analytics = lazy(() => import('./pages/Analytics').then((m) => ({ default: m.Analytics })))
const NexusAI = lazy(() => import('./pages/NexusAI').then((m) => ({ default: m.NexusAI })))
const Team = lazy(() => import('./pages/Team').then((m) => ({ default: m.Team })))
const Settings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })))
const Help = lazy(() => import('./pages/Help').then((m) => ({ default: m.Help })))
const Admin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.Admin })))
const SuperAdmin = lazy(() => import('./pages/SuperAdmin').then((m) => ({ default: m.SuperAdmin })))
const AcceptInvitation = lazy(() => import('./pages/AcceptInvitation'))
const invitationRoute = <Route path="/invitation" element={<AcceptInvitation />} />
// Public, so they are reachable signed out as well as signed in — a policy
// behind a login is not much of a policy. NotFound replaces a catch-all
// redirect that silently sent mistyped links to the marketing page.
const Privacy = lazy(() => import('./pages/Privacy').then((m) => ({ default: m.Privacy })))
const Terms = lazy(() => import('./pages/Terms').then((m) => ({ default: m.Terms })))
const NotFound = lazy(() => import('./pages/NotFound').then((m) => ({ default: m.NotFound })))

/**
 * Stands in while a route's chunk is in flight. Matches the shell's own
 * background and full-height layout so the wait reads as the page settling
 * rather than the app flashing white.
 */
function RouteFallback() {
  return <IntroLoader autoExit message="Loading the next view." />
}

function AppRoutes({
  isAuthenticated,
  mustChangePassword,
  userRole,
}: {
  isAuthenticated: boolean
  mustChangePassword: boolean
  userRole: string | null
}) {
  // Before every route rather than as one of them: this account cannot reach a
  // single workspace endpoint (the server refuses them), so the shell, the pages
  // and the chat socket would each render as a failure. It takes over the whole
  // screen until the password changes — the flag on the profile is the condition,
  // so it holds for a reload and for a deep link too, wherever the URL points.
  if (isAuthenticated && mustChangePassword) {
    return <ChangePassword />
  }

  if (!isAuthenticated) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          {invitationRoute}
          <Route path="/login" element={<Login />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    )
  }

  // A SUPER_ADMIN has no tenant, so do not mount the workspace shell or its
  // tenant-scoped pages. The operator has a separate cross-company surface.
  if (userRole === 'SUPER_ADMIN') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/platform-admin/:section?" element={<SuperAdmin />} />
          {invitationRoute}
          <Route path="*" element={<Navigate to="/platform-admin" replace />} />
        </Routes>
      </Suspense>
    )
  }

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/login" element={<Navigate to="/" replace />} />
        {invitationRoute}
        {/* Standalone rather than inside the workspace shell: the same page a
            signed-out visitor reads, which is the point of publishing it. */}
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route
          path="/*"
          element={
            <AppShell>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/my-work" element={<MyWork />} />
                <Route path="/inbox" element={<Inbox />} />
                <Route path="/projects" element={<Projects />} />
                <Route path="/sprints" element={<Sprints />} />
                <Route path="/board" element={<Board />} />
                <Route path="/backlog" element={<Backlog />} />
                <Route path="/calendar" element={<Calendar />} />
                <Route path="/wiki" element={<Wiki />} />
                <Route path="/whiteboard" element={<Whiteboard />} />
                <Route path="/slack" element={<ChatPage />} />
                <Route path="/analytics" element={<Analytics />} />
                <Route path="/ai" element={<NexusAI />} />
                <Route path="/team" element={<Team />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/help" element={<Help />} />
                <Route
                  path="/admin"
                  element={
                    userRole === 'ADMIN' ? (
                      <Admin />
                    ) : (
                      <Navigate to="/settings" replace />
                    )
                  }
                />
                <Route path="*" element={<NotFound secondaryTo="/help" secondaryLabel="Get help" />} />
              </Routes>
            </AppShell>
          }
        />
      </Routes>
    </Suspense>
  )
}

function App() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated)
  const isBootstrapped = useAppStore((s) => s.isBootstrapped)
  const profileBootstrapError = useAppStore((s) => s.profileBootstrapError)
  const userRole = useAppStore((s) => s.userRole)
  // Read as `=== true` rather than truthy: the flag is absent from a profile
  // served by an older server, and "unknown" must not mean "gated".
  const mustChangePassword = useAppStore((s) => s.currentUser?.mustChangePassword === true)
  const bootstrapFromStoredToken = useAppStore((s) => s.bootstrapFromStoredToken)

  useEffect(() => {
    void bootstrapFromStoredToken()
  }, [bootstrapFromStoredToken])

  return (
    <>
      <IntroLoader visible={!isBootstrapped} />
      {isBootstrapped && profileBootstrapError ? (
        <main className="flex min-h-screen items-center justify-center bg-paper p-6 text-ink">
          <section className="panel w-full max-w-lg p-8 sm:p-10" role="alert">
            <p className="eyebrow">Access check delayed</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight">Your session is still active.</h1>
            <p className="mt-3 text-mute">
              {profileBootstrapError === 'rate-limited'
                ? 'We couldn’t verify your workspace role because the server is handling too many requests. Your access hasn’t changed. Wait a moment, then try again.'
                : 'We couldn’t reach the server to verify your workspace role. Your session is still active. Check the connection, then retry.'}
            </p>
            <button
              type="button"
              onClick={() => void bootstrapFromStoredToken()}
              className="btn-ink mt-6"
            >
              Retry access check
            </button>
          </section>
        </main>
      ) : null}
      {isBootstrapped && !profileBootstrapError ? (
        <AppRoutes
          isAuthenticated={isAuthenticated}
          mustChangePassword={mustChangePassword}
          userRole={userRole}
        />
      ) : null}
    </>
  )
}

export default App
