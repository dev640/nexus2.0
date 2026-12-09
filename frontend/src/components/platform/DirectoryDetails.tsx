import { useState, type ReactNode } from 'react'
import { Dialog } from 'radix-ui'
import {
  apiErrorMessage, apiRenameCompany, apiResumeCompany, apiSuspendCompany,
  type ApiAdminAccount, type ApiAdminCompany,
} from '../../lib/api'
import { CompanyStatistics } from './PlatformReports'
import { CompanyAdminTools, Reissue } from './AdminTools'
import PlatformSessions, { SupportPreview } from './PlatformSessions'

export function dateLabel(value?: string | null) {
  return value ? new Date(value).toLocaleString() : 'No activity recorded'
}

export function StatusBadge({ status }: { status: ApiAdminAccount['companyStatus'] }) {
  if (!status) return <span className="text-mute">Platform</span>
  const active = status === 'ACTIVE'
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${active ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}
    title={active ? 'Members can access this company.' : 'Access to this company is suspended.'}>
    {active ? 'Active' : 'Suspended'}
  </span>
}

export function Presence({ seen, suspended, now }: { seen?: string | null; suspended: boolean; now: number }) {
  if (!seen) return <span className="text-mute">Unknown</span>
  const online = !suspended && now - Date.parse(seen) <= 5 * 60_000
  return <span title={`Last activity: ${dateLabel(seen)}. Online means active within five minutes.`}
    className={online ? 'text-emerald-800' : 'text-mute'}>{online ? 'Online' : 'Offline'}</span>
}

function DetailDialog({ name, description, children }: { name: string; description: string; children: ReactNode }) {
  return <Dialog.Root>
    <Dialog.Trigger className="text-left font-semibold underline decoration-line underline-offset-4 hover:decoration-ink">{name}</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/35" />
      <Dialog.Content className="fixed inset-x-3 top-1/2 z-50 mx-auto max-h-[90dvh] max-w-2xl -translate-y-1/2 overflow-auto rounded-2xl bg-white p-5 shadow-xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <Dialog.Description className="text-sm text-mute">{description}</Dialog.Description>
            <Dialog.Title className="mt-1 break-words font-display text-2xl">{name}</Dialog.Title>
          </div>
          <Dialog.Close className="btn-quiet">Close</Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="my-5 grid grid-cols-2 gap-4 border-y border-line py-4">{rows.map(([label, value]) =>
    <div key={label}><dt className="text-sm text-mute">{label}</dt><dd className="mt-1 break-words">{value}</dd></div>
  )}</dl>
}

function CompanyProfile({ company, onChange }: {company: ApiAdminCompany; onChange: () => void}) {
  const [name, setName] = useState(company.name)
  const [status, setStatus] = useState(company.status)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [statsOpen, setStatsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [sessionsOpen, setSessionsOpen] = useState(false)
  async function save(kind: 'name' | 'status') {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      if (kind === 'name') {
        await apiRenameCompany(company.id, name.trim())
        setMessage('Company name saved.')
      } else {
        const suspend = status === 'ACTIVE'
        await (suspend ? apiSuspendCompany(company.id) : apiResumeCompany(company.id))
        setStatus(suspend ? 'SUSPENDED' : 'ACTIVE')
        setConfirm(false)
        setMessage(suspend ? 'Company suspended.' : 'Company access restored.')
      }
      onChange()
    } catch (e) { setError(apiErrorMessage(e, 'Company update failed.')) }
    finally { setBusy(false) }
  }
  return <>
    <Facts rows={[
      ['Status', <StatusBadge status={status} />], ['Accounts', company.employeeCount],
      ['Created', dateLabel(company.createdAt)], ['Last member activity', dateLabel(company.lastActiveAt)],
    ]} />
    <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); void save('name') }}>
      <label className="min-w-0 grow text-sm">Company name<input className="field mt-1 w-full" value={name} required minLength={2} maxLength={200} onChange={e => setName(e.target.value)}/></label>
      <button className="btn-ink" disabled={busy || name.trim().length < 2 || name.trim() === company.name}>Save name</button>
    </form>
    <div className="my-4 flex flex-wrap items-center gap-2">
      {confirm ? <>
        <span>{status === 'ACTIVE' ? 'Suspend access for everyone in this company?' : 'Restore company access?'}</span>
        <button className="btn-quiet" disabled={busy} onClick={() => setConfirm(false)}>Cancel</button>
        <button className="btn-ink" disabled={busy} onClick={() => void save('status')}>Confirm</button>
      </> : <button className="btn-quiet" onClick={() => setConfirm(true)}>{status === 'ACTIVE' ? 'Suspend company' : 'Resume company'}</button>}
    </div>
    {error && <p role="alert" className="text-danger">{error}</p>}
    {message && <p role="status">{message}</p>}
    <details className="border-t border-line py-3" onToggle={e => setProfileOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">Company profile and administrators</summary>
      {profileOpen && <CompanyAdminTools id={company.id} changed={onChange}/>}
    </details>
    <details className="border-t border-line py-3" onToggle={e => setStatsOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">Company statistics and history</summary>
      {statsOpen && <CompanyStatistics companyId={company.id} />}
    </details>
    <details className="border-t border-line py-3" onToggle={e => setSessionsOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">Active sessions</summary>
      {sessionsOpen && <PlatformSessions companyId={company.id} />}
    </details>
  </>
}

export function CompanyDetails({ company, onChange }: {company: ApiAdminCompany; onChange: () => void}) {
  return <DetailDialog name={company.name} description="Company details"><CompanyProfile company={company} onChange={onChange}/></DetailDialog>
}

export function AccountDetails({ account }: {account: ApiAdminAccount}) {
  return <DetailDialog name={account.name} description={account.email}>
    <Facts rows={[
      ['Company', account.companyName ?? 'Platform'], ['Role', account.role],
      ['Last sign-in', account.lastLoginAt ? dateLabel(account.lastLoginAt) : 'Not recorded'],
      ['Last activity', dateLabel(account.lastActiveAt)],
      ['Password change required', account.mustChangePassword ? 'Yes' : 'No'],
      ['Employee code', account.employeeCode ?? '—'],
    ]} />
    {account.companyId != null && account.role === 'ADMIN' && <Reissue companyId={account.companyId} id={account.id}/>}
    {account.companyId != null && <SupportPreview userId={account.id} />}
  </DetailDialog>
}
