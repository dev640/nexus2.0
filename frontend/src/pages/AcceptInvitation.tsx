import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, apiErrorMessage } from '../lib/api'

export default function AcceptInvitation() {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState('')

  async function accept(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      await api.post('/auth/invitations/accept', { code: code.trim(), name: name.trim(), password })
      setAccepted(true)
      setCode('')
      setPassword('')
    } catch (cause) {
      setError(apiErrorMessage(cause, 'Could not accept the invitation. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return <main className="platform-page grid min-h-screen place-items-center px-5 py-12 text-ink">
    <section className="panel w-full max-w-md space-y-5 p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">{accepted ? 'Your account is ready' : 'Accept your invitation'}</h1>
      {accepted ? <>
        <p>Sign in with the email address that received the invitation and the password you just set.</p>
        <Link className="inline-block underline" to="/login">Go to sign in</Link>
      </> : <form onSubmit={accept} className="grid gap-4">
        <label>Code from your invitation email
          <input className="field" value={code} onChange={e => setCode(e.target.value.trim())}
            required pattern="[A-Za-z0-9_\-]{43}" title="Paste the full code from your invitation email"
            autoCapitalize="none" autoComplete="one-time-code" spellCheck={false} />
        </label>
        <label>Your name
          <input className="field" value={name} onChange={e => setName(e.target.value)} autoComplete="name" minLength={2} maxLength={100} required />
        </label>
        <label>Choose a password
          <input className="field" type="password" value={password} onChange={e => setPassword(e.target.value)}
            required autoComplete="new-password" minLength={10} maxLength={72} aria-describedby="password-length" />
          <small id="password-length" className="text-mute">Use at least 10 characters.</small>
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button disabled={busy} className="rounded-md bg-ink px-4 py-2 text-white disabled:opacity-50">
          {busy ? 'Creating account…' : 'Accept and create account'}
        </button>
      </form>}
    </section>
  </main>
}
