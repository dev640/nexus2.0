import { useCallback, useState, type FormEvent } from 'react'
import { apiErrorMessage, type ApiAdminCompany } from '../../lib/api'
import { downloadAudit, fetchEvents, type EventFeed, type ReportEvent, type ReportFilters } from '../../lib/platformReports'
import { ReportResult } from './ReportResult'

const button = 'min-h-11 rounded-md border border-line bg-white px-3 py-2 text-sm hover:bg-paper disabled:opacity-50'
const field = 'mt-1 block min-h-11 w-full rounded-md border border-line bg-white px-3 py-2 text-sm'
const actionLabel = (action: string) => action.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())
const companyLabel = (e: ReportEvent) => e.companyName ?? (e.companyId == null ? 'Platform' : `Company #${e.companyId}`)
const actorLabel = (e: ReportEvent) => e.actorEmail ?? (e.actorUserId == null ? 'Unrecorded actor' : `User #${e.actorUserId}`)
const targetLabel = (e: ReportEvent) => [e.entityType, e.entityId].filter(Boolean).join(' #') || '—'

function EventTime({ value }: { value: string }) {
  return <time dateTime={value}>{new Date(value).toLocaleString()}</time>
}

export function EventList({ events, empty }: { events: ReportEvent[]; empty: string }) {
  if (!events.length) return <p className="py-2 text-sm text-mute">{empty}</p>
  return <ol className="ml-1 space-y-3 border-l border-line pl-4">
    {events.map(e => <li key={e.id} className="relative">
      <span aria-hidden="true" className="absolute -left-[21px] top-2 h-2 w-2 rounded-full bg-teal-700" />
      <strong className="text-sm">{actionLabel(e.action)}</strong>
      <p className="break-words text-sm">{companyLabel(e)} · {targetLabel(e)} · {actorLabel(e)}</p>
      <p className="text-xs text-mute"><EventTime value={e.createdAt} /></p>
    </li>)}
  </ol>
}

function AuditTable({ events }: { events: ReportEvent[] }) {
  if (!events.length) return <p className="py-2 text-sm text-mute">No matching audit events.</p>
  return <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
    <caption className="sr-only">Filtered audit events, newest first</caption>
    <thead><tr>{['Time', 'Action', 'Actor', 'Company', 'Target'].map(name =>
      <th scope="col" className="px-2 py-2" key={name}>{name}</th>)}</tr></thead>
    <tbody>{events.map(e => <tr key={e.id} className="border-t border-line align-top">
      <td className="px-2 py-2"><EventTime value={e.createdAt} /></td>
      <td className="px-2 py-2">{actionLabel(e.action)}</td>
      <td className="break-all px-2 py-2">{actorLabel(e)}</td><td className="px-2 py-2">{companyLabel(e)}</td>
      <td className="px-2 py-2">{targetLabel(e)}</td>
    </tr>)}</tbody>
  </table></div>
}

function EventBrowser({ feed, companies }: { feed: EventFeed; companies: ApiAdminCompany[] }) {
  const audit = feed === 'audit-logs'
  const [filters, setFilters] = useState<ReportFilters>({})
  const [page, setPage] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const load = useCallback((signal: AbortSignal) => fetchEvents(feed, filters, page, signal), [feed, filters, page])

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const value = (name: string) => String(data.get(name) ?? '').trim() || undefined
    const from = value('from'), to = value('to')
    if (from && to && from > to) {
      setError('Start date must be on or before end date.')
      return
    }
    setError('')
    setPage(0)
    setFilters({ from, to, companyId: value('companyId') ? Number(value('companyId')) : undefined,
      action: value('action'), user: value('user'), q: value('q') })
  }

  async function save(format: 'csv' | 'json') {
    setError('')
    setExporting(true)
    try {
      await downloadAudit(format, filters)
    } catch (cause) {
      setError(apiErrorMessage(cause, 'Could not export the audit log.'))
    } finally {
      setExporting(false)
    }
  }

  return <div className="space-y-4">
    <form onSubmit={apply} className="space-y-3" onReset={() => { setFilters({}); setPage(0); setError('') }}>
      <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {audit && <>
          <label>Search audit logs<input className={field} name="q" type="search" placeholder="Action, actor, company or target" /></label>
          <label>Action type<input className={field} name="action" list="platform-audit-actions" placeholder="Any action" /></label>
          <datalist id="platform-audit-actions">
            {['COMPANY_CREATED', 'COMPANY_UPDATED', 'COMPANY_SUSPENDED', 'COMPANY_REINSTATED', 'USER_CREATED',
              'USER_DELETED', 'USER_ROLE_CHANGED', 'ADMIN_CREDENTIALS_REISSUED', 'PASSWORD_CHANGED', 'LOGIN_FAILED',
              'PASSWORD_RESET_REQUESTED', 'PASSWORD_RESET_RESOLVED', 'PASSWORD_RESET_DISMISSED',
              'COMPANY_DELETED', 'COMPANY_INVITATION_CREATED', 'COMPANY_INVITATION_REVOKED',
              'COMPANY_INVITATION_DELIVERY_FAILED', 'COMPANY_LOGOUT', 'SESSION_REVOKED',
              'SUPPORT_PREVIEW_STARTED', 'SUPPORT_PREVIEW_ENDED', 'PLATFORM_SETTINGS_UPDATED'].map(action =>
              <option key={action} value={action}>{actionLabel(action)}</option>)}
          </datalist>
          <label>Actor<input className={field} name="user" placeholder="Email or user ID" /></label>
        </>}
        <label>Company<select className={field} name="companyId">
          <option value="">All companies</option>
          {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        <label>Start date<input className={field} type="date" name="from" /></label>
        <label>End date<input className={field} type="date" name="to" /></label>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"><button className={button} type="submit">Apply filters</button>
        <button className={button} type="reset">Clear filters</button></div>
    </form>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <ReportResult load={load} label={audit ? 'audit logs' : 'activities'}>{result => <>
      {audit ? <AuditTable events={result.items} /> : <EventList events={result.items} empty="No matching activities." />}
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <span className="mr-auto text-sm" aria-live="polite">{result.total} events
          {result.total > 0 && ` · Page ${page + 1} of ${Math.ceil(result.total / result.size)}`}</span>
        <button type="button" className={button} disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
        <button type="button" className={button} disabled={(page + 1) * result.size >= result.total}
          onClick={() => setPage(page + 1)}>Next</button>
        {audit && (['csv', 'json'] as const).map(format =>
          <button key={format} className={button} type="button" disabled={exporting}
            onClick={() => void save(format)}>Export {format.toUpperCase()}</button>)}
      </div>
    </>}</ReportResult>
  </div>
}

export function ReportEvents({ companies }: { companies: ApiAdminCompany[] }) {
  const [feed, setFeed] = useState<EventFeed>('activities')
  return <section className="panel space-y-4 p-3 sm:p-5" aria-label="Administrative events">
    <nav className="platform-report-tabs" aria-label="Event views">
      {(['activities', 'audit-logs'] as const).map(value =>
        <button type="button" key={value} className="tab" data-active={feed === value}
          aria-pressed={feed === value} onClick={() => setFeed(value)}>
          {value === 'activities' ? 'Activity timeline' : 'Audit logs'}
        </button>)}
    </nav>
    <EventBrowser key={feed} feed={feed} companies={companies} />
  </section>
}
