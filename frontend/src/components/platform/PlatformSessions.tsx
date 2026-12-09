import { useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api'
import SupportWorkspace from './SupportWorkspace'

type Row = { id: string; name: string; source: string; createdAt: string }
type Preview = { id: string; expiresAt: string }

export default function PlatformSessions({ companyId }: { companyId: number }) {
  return <CompanySessions key={companyId} companyId={companyId} />
}

function CompanySessions({ companyId }: { companyId: number }) {
  const base = '/admin/companies/' + companyId
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [action, setAction] = useState<Row | 'all' | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const abort = new AbortController()
    setRows(null)
    setError('')
    api.get<Row[]>(base + '/sessions', { signal: abort.signal })
      .then(({ data }) => { if (!abort.signal.aborted) setRows(data) })
      .catch(() => { if (!abort.signal.aborted) setError('Could not load sessions.') })
    return () => abort.abort()
  }, [base, revision])

  async function revoke() {
    if (!action || busy) return
    setBusy(true)
    setError('')
    try {
      if (action === 'all') await api.post(base + '/force-logout')
      else await api.delete(base + '/sessions/' + action.id)
      setAction(null)
      setRevision(n => n + 1)
    } catch { setError('Could not confirm logout. Refresh the list to check session status.') }
    finally { setBusy(false) }
  }

  return <section className="space-y-3 py-3" aria-label="Company sessions">
    {error && <p role="alert">{error}</p>}
    {rows === null && !error && <p role="status">Loading sessions…</p>}
    {rows?.length === 0 && <p>No active sessions recorded.</p>}
    <ul className="divide-y divide-line">{rows?.map(row => <li key={row.id} className="flex items-center justify-between gap-2 py-2">
      <div><strong>{row.name}</strong><p className="text-sm text-mute">
        {row.source === 'LEGACY' ? 'Legacy sessions (grouped)' : row.source} · Started {new Date(row.createdAt).toLocaleString()}
      </p></div>
      <button className="btn-quiet" disabled={busy} onClick={() => setAction(row)}>Revoke</button>
    </li>)}</ul>
    {action ? <div>
      <p>{action === 'all' ? 'Sign everyone in this company out?' : 'End the selected session for ' + action.name + '?'}</p>
      <button className="btn-ink" disabled={busy} onClick={() => void revoke()}>Confirm</button>
      <button className="btn-quiet" disabled={busy} onClick={() => setAction(null)}>Cancel</button>
    </div> : <div className="flex gap-2">
      <button className="btn-quiet" onClick={() => setRevision(n => n + 1)}>Refresh sessions</button>
      <button className="btn-quiet" onClick={() => setAction('all')}>Sign out company</button>
    </div>}
  </section>
}

export function SupportPreview({ userId }: { userId: number }) {
  return <AccountPreview key={userId} userId={userId} />
}

function AccountPreview({ userId }: { userId: number }) {
  const active = useRef<string | null>(null)
  const mounted = useRef(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (active.current) void api.delete('/admin/support-previews/' + active.current).catch(() => {})
    }
  }, [])
  useEffect(() => {
    if (!preview) return
    const timer = window.setTimeout(() => {
      active.current = null
      setPreview(null)
      setError('The support preview expired.')
    }, Math.max(0, Date.parse(preview.expiresAt) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [preview])

  async function start() {
    setError('')
    setBusy(true)
    try {
      const { data } = await api.post<Preview>('/admin/accounts/' + userId + '/support-preview')
      if (!mounted.current) {
        await api.delete('/admin/support-previews/' + data.id)
        return
      }
      active.current = data.id
      setPreview(data)
    } catch { if (mounted.current) setError('The support preview is unavailable.') }
    finally { if (mounted.current) setBusy(false) }
  }

  async function end() {
    if (!preview) return
    setBusy(true)
    setError('')
    try {
      await api.delete('/admin/support-previews/' + preview.id)
      active.current = null
      setPreview(null)
    } catch { setError('Could not confirm termination. Try ending the preview again.') }
    finally { setBusy(false) }
  }

  return <section aria-label="Support preview" className="space-y-2 border-t border-line py-3">
    {preview ? <>
      <p>Read-only preview · Expires at {new Date(preview.expiresAt).toLocaleTimeString()}</p>
      <SupportWorkspace preview={preview} ending={busy} onExit={() => void end()} />
      <button className="btn-quiet" disabled={busy} onClick={() => void end()}>End preview</button>
    </> : <button className="btn-quiet" disabled={busy} onClick={() => void start()}>Start read-only support preview</button>}
    {error && <p role="alert">{error}</p>}
  </section>
}
