import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAppStore } from '../store/useAppStore'
import { apiRequestPasswordReset } from '../lib/api'
import { supabaseEnabled } from '../lib/supabase'
import { MarqueeBand } from '../components/ui/MarqueeBand'
import { MagneticButton } from '../components/ui/MagneticButton'

export function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const login = useAppStore((s) => s.login)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // Honeypot. The name is deliberately plausible to a form-filling bot and the
  // field is hidden from people, so anything typed here came from something that
  // was not reading the page. See the guard in handleSubmit.
  const [company, setCompany] = useState('')
  const [error, setError] = useState('')
  // Seeded from navigation state: the forced-change screen sends a note when
  // changing a password ends the Supabase session, and this is the screen the
  // person has to be brought back to with it.
  const [notice, setNotice] = useState(
    () => ((location.state ?? {}) as { notice?: string }).notice ?? '',
  )
  const [busy, setBusy] = useState(false)
  const [requesting, setRequesting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    // A filled honeypot is not a validation mistake, so it must not get the
    // helpful "enter your password" reply. It stops here instead of spending a
    // request and an auth attempt on a bot.
    if (company) {
      setError('Could not sign you in. Please try again.')
      return
    }
    if (!email || !password) {
      setError('Enter email and password.')
      return
    }
    setError('')
    setNotice('')
    setBusy(true)
    const result = await login(email, password)
    setBusy(false)
    if (!result.ok) {
      setError(result.error ?? 'Something went wrong')
      return
    }
    navigate('/')
  }

  /**
   * Files a reset request rather than emailing a link: accounts authenticate
   * through Supabase, whose recovery emails depend on SMTP being configured.
   * An admin generates the replacement password from the Admin page.
   */
  async function handleForgotPassword() {
    if (!email) {
      setError('Enter your email above first, then request a new password.')
      return
    }
    setError('')
    setRequesting(true)
    try {
      await apiRequestPasswordReset(email, undefined, company)
      setNotice(
        'Request sent. An admin will issue you a new password — check with them, then sign in with it.',
      )
    } catch {
      setError('Could not send the request. Please try again.')
    } finally {
      setRequesting(false)
    }
  }

  return (
    <div className="grid min-h-screen grid-cols-1 bg-white md:grid-cols-2">
      <div className="flex flex-col justify-center bg-ink px-6 py-10 text-white sm:px-16 sm:py-12">
        <img
          src="/logo-wordmark.png"
          alt="Nexus"
          className="mb-10 h-8 w-auto self-start brightness-0 invert"
        />
        <h1 className="text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
          BUILD BETTER.
          <br />
          TOGETHER.
        </h1>
        <p className="mt-6 max-w-md text-base text-white/70">
          One intelligent workspace for planning, building, documenting and
          shipping software.
        </p>
        <MarqueeBand
          className="mt-12 border-y border-white/15 py-3 text-white/60"
          items={['PLAN', 'BUILD', 'SHIP', 'ITERATE']}
        />
      </div>
      <div className="flex flex-col justify-center px-6 py-10 sm:px-16 sm:py-12">
        <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-sm flex-col gap-4">
          <img src="/logo-mark.png" alt="Nexus" className="mb-2 h-12 w-auto self-start" />
          <h2 className="text-xl font-semibold tracking-tight">Sign in to Nexus</h2>
          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-mute">
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'login-error' : undefined}
              className="w-full rounded-md border border-line px-3 py-2 text-sm outline-none focus:border-ink"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-mute">
              Password
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'login-error' : undefined}
              className="w-full rounded-md border border-line px-3 py-2 text-sm outline-none focus:border-ink"
            />
          </div>
          {/* Hidden from people, reachable by a form-filling bot. */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="login-company">Company</label>
            <input
              id="login-company"
              name="company"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
          </div>
          {error && (
            <p id="login-error" role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="text-xs text-success">
              {notice}
            </p>
          )}
          <MagneticButton
            type="submit"
            disabled={busy}
            className="mt-2 rounded-md bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-black disabled:opacity-60"
          >
            {busy ? 'Please wait…' : 'Continue'}
          </MagneticButton>
          {supabaseEnabled && (
            <p className="text-center text-xs text-mute">
              Accounts are created by an admin. Need access? Ask them to invite you.
            </p>
          )}
          {!supabaseEnabled && (
            <p className="text-center text-xs text-mute">
              Dev seed logins: devendra@nexus.com · achal@nexus.com · vidhi@nexus.com ·
              palak@nexus.com — password <span className="font-mono">password123</span>
            </p>
          )}
          <div className="mt-4 border-t border-line bg-paper px-6 py-6">
            <h2 className="mb-3 text-sm font-medium uppercase tracking-widest text-mute">Contact</h2>
            <p className="text-sm text-mute">
              Need help? Contact the team at <a href="mailto:support@nexus.app" className="text-ink hover:text-black">support@nexus.app</a>.
            </p>
            <p className="mt-2 text-xs text-mute">
              For admin access, ask an existing admin to invite you, or raise a support ticket through the platform.
            </p>
          </div>
          <div className="mt-2 flex justify-end text-xs text-mute">
            <button
              type="button"
              onClick={handleForgotPassword}
              disabled={requesting}
              className="hover:text-ink disabled:opacity-60"
            >
              {requesting ? 'Sending request…' : 'Forgot password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
