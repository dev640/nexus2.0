import { useEffect, useState, type FormEvent } from 'react'
import { api, apiErrorMessage } from '../../lib/api'

type Mode = 'OFF' | 'IMMEDIATE' | 'SCHEDULED'
interface Settings {
  revision: number
  mode: Mode
  startsAt: string | null
  endsAt: string | null
  message: string
}

const endpoint = '/admin/settings'

function utcInput(value: string | null) {
  return value ? new Date(value).toISOString().slice(0, -1) : ''
}

export default function PlatformSettings() {
  const [draft, setDraft] = useState<Settings | null>(null)
  const [saved, setSaved] = useState<Settings | null>(null)
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    setBusy(true)
    setError('')
    setNotice('')
    api.get<Settings>(endpoint).then(({ data }) => {
      if (active) { setSaved(data); setDraft(data) }
    }).catch(reason => {
      if (active) setError(apiErrorMessage(reason, 'Could not load platform settings'))
    }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [reload])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft || busy) return
    setError('')
    setNotice('')
    if (draft.mode === 'SCHEDULED' && (!draft.startsAt || !draft.endsAt ||
      Date.parse(draft.startsAt) >= Date.parse(draft.endsAt))) {
      setError('Choose an end after the start.')
      return
    }
    setBusy(true)
    try {
      const { data } = await api.put<Settings>(endpoint, draft)
      setSaved(data)
      setDraft(data)
      setNotice('Platform settings saved.')
    } catch (reason) {
      setError(apiErrorMessage(reason, 'Could not save platform settings'))
    } finally { setBusy(false) }
  }

  return <section aria-label="Platform settings" className="panel mt-5 max-w-2xl space-y-4 p-5">
    <h2 className="font-semibold">Workspace maintenance</h2>
    <p className="text-sm text-mute">Pause workspace updates across all companies. People can still sign in and read their workspace. Operators retain access to recovery controls.</p>
    {saved && <p>Saved mode · {saved.mode === 'OFF' ? 'Off' : saved.mode === 'IMMEDIATE' ? 'Active until switched off' :
      `Scheduled from ${utcInput(saved.startsAt)} to ${utcInput(saved.endsAt)} UTC`}</p>}
    {draft && <form onSubmit={save}>
      <fieldset disabled={busy} className="grid gap-4">
        <label className="grid gap-1">Maintenance mode
          <select className="field" value={draft.mode} onChange={e => {
            setNotice('')
            setDraft({ ...draft, mode: e.target.value as Mode, startsAt: null, endsAt: null })
          }}>
            <option value="OFF">Off</option><option value="IMMEDIATE">Start immediately</option>
            <option value="SCHEDULED">Schedule a window</option>
          </select>
        </label>
        {draft.mode === 'SCHEDULED' && (['startsAt', 'endsAt'] as const).map(field =>
          <label key={field} className="grid gap-1">{field === 'startsAt' ? 'Start (UTC)' : 'End (UTC)'}
            <input type="datetime-local" className="field" step="0.001" required value={utcInput(draft[field])}
              onChange={e => { setNotice(''); setDraft({ ...draft, [field]: e.target.value ? new Date(e.target.value + 'Z').toISOString() : null }) }} />
          </label>)}
        <label className="grid gap-1">Message shown for paused updates
          <textarea className="field" required maxLength={300} value={draft.message}
            onChange={e => { setNotice(''); setDraft({ ...draft, message: e.target.value }) }} />
        </label>
        <button className="btn-ink" disabled={!draft.message.trim() || saved === draft}>Save settings</button>
      </fieldset>
    </form>}
    {busy && <p role="status">Updating settings…</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    <button type="button" className="btn-quiet" disabled={busy} onClick={() => setReload(n => n + 1)}>Reload saved settings</button>
  </section>
}
