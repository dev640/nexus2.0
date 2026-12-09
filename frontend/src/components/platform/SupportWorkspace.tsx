import { useEffect, useState } from 'react'
import { Dialog } from 'radix-ui'
import { api } from '../../lib/api'

const sections = [
  ['Projects', '/projects'], ['Tasks', '/tasks'], ['Sprints', '/sprints'],
  ['Team', '/users'], ['Wiki', '/wiki'], ['Whiteboard', '/whiteboard/notes'],
  ['Chat', '/chat/channels'], ['Inbox', '/messages'], ['Sent mail', '/messages/sent'],
  ['Notifications', '/notifications'], ['AI conversations', '/ai/conversations'],
  ['Analytics', '/analytics/overview'],
] as const

type Item = Record<string, unknown>
type Preview = { id: string; expiresAt: string }
type Profile = { name: string; email: string; role: string }

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function title(item: Item): string {
  return text(item.title || item.name || item.subject || item.goal || item.body || item.content)
    || (item.number ? 'Sprint ' + text(item.number) : 'Details')
}

/** DTO values are rendered as text, including user-authored Markdown and HTML. */
function Value({ value }: { value: unknown }) {
  if (value == null) return <span>—</span>
  if (typeof value === 'boolean') return <span>{value ? 'Yes' : 'No'}</span>
  if (Array.isArray(value)) return <ul className="space-y-2">{value.map((entry, i) =>
    <li key={i}><Value value={entry} /></li>)}</ul>
  if (typeof value === 'object') return <Fields item={value as Item} />
  return <span className="whitespace-pre-wrap break-words">{String(value)}</span>
}

function Fields({ item }: { item: Item }) {
  return <dl className="space-y-3">{Object.entries(item).filter(([key]) =>
    !['id', 'supabaseId'].includes(key)).map(([key, value]) => <div key={key}>
    <dt className="text-xs font-semibold capitalize text-mute">{key.replace(/([A-Z])/g, ' $1')}</dt>
    <dd className="mt-1"><Value value={value} /></dd>
  </div>)}</dl>
}

export default function SupportWorkspace({ preview, ending, onExit }: {
  preview: Preview; ending: boolean; onExit: () => void
}) {
  const [path, setPath] = useState<string>('/projects')
  const [data, setData] = useState<unknown>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [error, setError] = useState('')
  const [unavailable, setUnavailable] = useState(false)
  const [selected, setSelected] = useState<Item | null>(null)
  const [revision, setRevision] = useState(0)
  const [now, setNow] = useState(Date.now())
  const headers = { 'X-Support-Preview': preview.id }
  const expired = now >= Date.parse(preview.expiresAt)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const abort = new AbortController()
    async function validate() {
      try {
        const result = await api.get<Profile>('/users/me', {
          headers: { 'X-Support-Preview': preview.id }, signal: abort.signal,
        })
        if (!abort.signal.aborted) setProfile(result.data)
      } catch {
        if (!abort.signal.aborted) {
          setUnavailable(true)
          setData(null)
          setSelected(null)
          setError('This support preview has ended or access is unavailable.')
        }
      }
    }
    void validate()
    const timer = window.setInterval(() => void validate(), 15_000)
    return () => { abort.abort(); window.clearInterval(timer) }
  }, [preview.id])

  useEffect(() => {
    if (expired || unavailable) return
    const abort = new AbortController()
    setData(null)
    setSelected(null)
    setError('')
    api.get<unknown>(path, { headers: { 'X-Support-Preview': preview.id }, signal: abort.signal })
      .then(result => { if (!abort.signal.aborted) setData(result.data) })
      .catch(() => { if (!abort.signal.aborted) setError('This view is unavailable for this user.') })
    return () => abort.abort()
  }, [path, preview.id, revision, expired, unavailable])

  async function open(item: Item) {
    setSelected(item)
    // Lists for these resources contain summaries. Fetch the authorized full detail.
    const detail = path === '/chat/channels' ? '/chat/channels/' + item.id + '/messages'
      : ['/wiki', '/ai/conversations'].includes(path) ? path + '/' + item.id : null
    if (!detail) return
    try {
      const result = await api.get<unknown>(detail, { headers })
      setSelected({ ...item, content: result.data })
    } catch { setError('The selected content is unavailable for this user.') }
  }

  return <Dialog.Root open onOpenChange={open => { if (!open && !ending) onExit() }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/50" />
      <Dialog.Content className="fixed inset-3 z-[61] flex flex-col overflow-hidden rounded-xl bg-white p-5 shadow-xl">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <Dialog.Title className="font-display text-xl">Viewing as {profile?.name ?? 'user'}</Dialog.Title>
            <Dialog.Description className="text-sm text-mute">
              Read-only support session · {profile?.role} · Expires {new Date(preview.expiresAt).toLocaleTimeString()}
            </Dialog.Description>
          </div>
          <button className="btn-ink" disabled={ending} onClick={onExit}>Exit user view</button>
        </header>
        {expired || unavailable ? <p role="alert" className="py-5">The support view is closed. Exit to return to the platform.</p> : <>
          <nav aria-label="User workspace" className="flex flex-wrap gap-2 border-b border-line py-3">
            {sections.map(([label, url]) => <button key={url} className={path === url ? 'btn-ink' : 'btn-quiet'}
              aria-pressed={path === url} onClick={() => setPath(url)}>{label}</button>)}
          </nav>
          <div className="flex items-center gap-3 py-3">
            <span>{profile?.email}</span>
            <button className="btn-quiet" onClick={() => setRevision(n => n + 1)}>Refresh view</button>
            {selected && <button className="btn-quiet" onClick={() => setSelected(null)}>Back to list</button>}
          </div>
          {error && <p role="alert">{error}</p>}
          <main className="min-h-0 flex-1 overflow-auto">
            {selected ? <Fields item={selected} /> : data === null ? !error && <p role="status">Loading workspace…</p>
              : Array.isArray(data) ? data.length === 0 ? <p>No items visible to this user.</p>
                : <ul className="divide-y divide-line">{data.map((item: Item, index) => <li key={text(item.id) || index}>
                  <button className="w-full px-2 py-4 text-left hover:bg-slate-50" onClick={() => void open(item)}>
                    <strong className="line-clamp-2">{title(item)}</strong>
                    <p className="text-sm text-mute">{[item.status, item.projectName, item.priority, item.email].map(text).filter(Boolean).join(' · ')}</p>
                  </button>
                </li>)}</ul> : <Value value={data} />}
          </main>
        </>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
