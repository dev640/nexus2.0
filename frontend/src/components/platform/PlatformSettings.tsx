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

  return <section aria-label="Platform settings" className="platform-settings panel mt-5 w-full max-w-4xl space-y-5 p-4 sm:p-6">
    <header>
      <h2 className="font-display text-xl font-medium sm:text-2xl">Workspace maintenance</h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-mute">Pause workspace updates across all companies. People can still sign in and read their workspace. Operators retain access to recovery controls.</p>
    </header>
    {saved && <p className="rounded-lg border border-line bg-paper px-4 py-3 text-sm"><span className="font-semibold">Saved mode</span><span className="mx-2 text-mute">·</span>{saved.mode === 'OFF' ? 'Off' : saved.mode === 'IMMEDIATE' ? 'Active until switched off' :
      `Scheduled from ${utcInput(saved.startsAt)} to ${utcInput(saved.endsAt)} UTC`}</p>}
    {draft && <form onSubmit={save}>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 md:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm font-medium">Maintenance mode
          <select className="field" value={draft.mode} onChange={e => {
            setNotice('')
            setDraft({ ...draft, mode: e.target.value as Mode, startsAt: null, endsAt: null })
          }}>
            <option value="OFF">Off</option><option value="IMMEDIATE">Start immediately</option>
            <option value="SCHEDULED">Schedule a window</option>
          </select>
        </label>
        {draft.mode === 'SCHEDULED' && (['startsAt', 'endsAt'] as const).map(field =>
          <label key={field} className="grid min-w-0 gap-1 text-sm font-medium">{field === 'startsAt' ? 'Start (UTC)' : 'End (UTC)'}
            <input type="datetime-local" className="field" step="0.001" required value={utcInput(draft[field])}
              onChange={e => { setNotice(''); setDraft({ ...draft, [field]: e.target.value ? new Date(e.target.value + 'Z').toISOString() : null }) }} />
          </label>)}
        <label className="grid min-w-0 gap-1 text-sm font-medium md:col-span-2">Message shown for paused updates
          <textarea className="field min-h-28 resize-y font-normal" required maxLength={300} value={draft.message}
            onChange={e => { setNotice(''); setDraft({ ...draft, message: e.target.value }) }} />
        </label>
        <button className="btn-ink min-h-11 w-full sm:w-fit md:col-span-2" disabled={!draft.message.trim() || saved === draft}>Save settings</button>
      </fieldset>
    </form>}
    {busy && <p role="status">Updating settings…</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    <div className="border-t border-line pt-4">
      <button type="button" className="btn-quiet" disabled={busy} onClick={() => setReload(n => n + 1)}>Reload saved settings</button>
    </div>
  </section>
}
