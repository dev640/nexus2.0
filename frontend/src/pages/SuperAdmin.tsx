import { useEffect, useState } from 'react'
import { Building2, LogOut, RefreshCw, ShieldCheck, Users, ChartColumn, Mail, Layers } from 'lucide-react'
import { AccountDetails, CompanyDetails, dateLabel, Presence, StatusBadge } from '../components/platform/DirectoryDetails'
import PlatformReports from '../components/platform/PlatformReports'
import PlatformInvitations from '../components/platform/PlatformInvitations'
import PlatformBulk from '../components/platform/PlatformBulk'
import { DirectoryExport } from '../components/platform/DirectoryExport'
import { useNavigate, useParams } from 'react-router-dom'
import { AdminRequests } from '../components/platform/AdminTools'
import PlatformSettings from '../components/platform/PlatformSettings'
import {
  apiCreateCompany,
  apiErrorMessage,
  apiListAdminCompanies,
  apiResumeCompany,
  apiSuspendCompany,
  type ApiAdminCompany,
  type ApiCreatedCompany,
} from '../lib/api'
import { useAppStore } from '../store/useAppStore'
import {
  fetchAccountDirectory, fetchCompanyDirectory, fetchDirectorySummary,
  type AccountDirectoryQuery, type CompanyDirectoryQuery, type DirectoryPage, type DirectorySummary,
} from '../lib/platformDirectory'

const PAGE_SIZE = 20

function useDirectory<Q extends CompanyDirectoryQuery | AccountDirectoryQuery, T>(
  enabled: boolean, revision: number, initial: Q,
  fetchPage: (query: Q, signal?: AbortSignal) => Promise<DirectoryPage<T>>,
) {
  const [query, setQuery] = useState(initial)
  const [loaded, setLoaded] = useState<{ query: Q; revision: number; page: DirectoryPage<T> } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    setLoaded(null)
    setError('')
    if (!enabled) return
    const controller = new AbortController()
    fetchPage({ ...query, size: PAGE_SIZE }, controller.signal).then(page => {
      if (controller.signal.aborted) return
      const lastPage = Math.max(0, Math.ceil(page.total / page.size) - 1)
      if (page.page > lastPage) setQuery(current => ({ ...current, page: lastPage }))
      else setLoaded({ query, revision, page })
    }).catch(cause => {
      if (!controller.signal.aborted) setError(apiErrorMessage(cause, 'Could not load directory'))
    })
    return () => controller.abort()
  }, [enabled, revision, query, fetchPage])
  function update(change: Partial<Q>) {
    setQuery(current => ({ ...current, page: 0, ...change }))
  }
  const result = enabled && loaded?.query === query && loaded.revision === revision ? loaded.page : null
  return { query, result, update, error }
}

function PageControls({ result, onPage }: { result: DirectoryPage<unknown>; onPage: (page: number) => void }) {
  const { page, size, total, items } = result
  return <nav aria-label="Directory pages" className="mt-4 flex items-center gap-3 text-sm">
    <span>{total ? `${page * size + 1}–${page * size + items.length} of ${total}` : '0 results'}</span>
    <button className="btn-quiet" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</button>
    <button className="btn-quiet" disabled={(page + 1) * size >= total} onClick={() => onPage(page + 1)}>Next</button>
  </nav>
}

const views = ['companies','accounts','create','reports','invitations','bulk','requests','settings'] as const
type View = typeof views[number]

const EMPTY_CONTACT = { contactPerson: '', contactEmail: '', contactPhone: '', country: '' }

const CONTACT_FIELDS = [
  ['contactPerson', 'Contact person', 'text', 100],
  ['contactEmail', 'Contact email', 'email', 255],
  ['contactPhone', 'Contact phone', 'tel', 50],
  ['country', 'Country', 'text', 100],
] as const

export function SuperAdmin() {
  const navigate = useNavigate()
  const logout = useAppStore((state) => state.logout)
  const {section} = useParams()
  const view = views.find(key => key === section) ?? 'companies'
  const setView = (key: View) => navigate(key === 'companies' ? '/platform-admin' : '/platform-admin/' + key)
  const [companies, setCompanies] = useState<ApiAdminCompany[]>([])
  const [summary, setSummary] = useState<DirectorySummary | null>(null)
  const [summaryError, setSummaryError] = useState('')
  const [selectorError, setSelectorError] = useState('')
  const [revision, setRevision] = useState(0)
  const [now, setNow] = useState(Date.now)
  const initial = { q: '', sort: 'name', direction: 'asc', page: 0 } as const
  const company = useDirectory(view === 'companies', revision, initial as CompanyDirectoryQuery, fetchCompanyDirectory)
  const account = useDirectory(view === 'accounts', revision, initial as AccountDirectoryQuery, fetchAccountDirectory)
  const filteredCompanies = company.result?.items ?? []
  const filteredAccounts = account.result?.items ?? []
  const needsCompanies = ['accounts', 'reports', 'invitations', 'bulk'].includes(view)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    setSummary(null)
    setSummaryError('')
    fetchDirectorySummary(controller.signal).then(value => {
      if (!controller.signal.aborted) setSummary(value)
    }).catch(cause => {
      if (!controller.signal.aborted) setSummaryError(apiErrorMessage(cause, 'Could not load platform summary'))
    })
    return () => controller.abort()
  }, [revision])
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [confirmAction, setConfirmAction] = useState<{
    id: number
    action: 'suspend' | 'resume'
  } | null>(null)
  const [companyName, setCompanyName] = useState('')
  const [adminName, setAdminName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [contact, setContact] = useState(EMPTY_CONTACT)
  const [created, setCreated] = useState<ApiCreatedCompany | null>(null)

  function refreshCompanies() {
    setError('')
    setRevision(r => r + 1)
  }

  useEffect(() => {
    setSelectorError('')
    if (!needsCompanies) return
    let active = true
    apiListAdminCompanies()
      .then((result) => {
        if (active) setCompanies(result)
      })
      .catch((cause: unknown) => {
        if (active) setSelectorError(apiErrorMessage(cause, 'Could not load company options'))
      })
    return () => {
      active = false
    }
  }, [needsCompanies, revision])

  async function handleCompanyAction(id: number, action: 'suspend' | 'resume') {
    setWorking(true)
    setError('')
    try {
      if (action === 'suspend') await apiSuspendCompany(id)
      else await apiResumeCompany(id)
      setConfirmAction(null)
      refreshCompanies()
    } catch (cause) {
      setError(apiErrorMessage(cause, `Could not ${action} company`))
    } finally {
      setWorking(false)
    }
  }

  async function handleCreateCompany(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setWorking(true)
    setError('')
    setCreated(null)
    try {
      const result = await apiCreateCompany({
        name: companyName.trim(),
        adminName: adminName.trim(),
        adminEmail: adminEmail.trim(),
        ...contact,
      })
      setCreated(result)
      setCompanyName('')
      setAdminName('')
      setAdminEmail('')
      setContact(EMPTY_CONTACT)
      refreshCompanies()
    } catch (cause) {
      setError(apiErrorMessage(cause, 'Could not create the company'))
    } finally {
      setWorking(false)
    }
  }

  function handleLogout() {
    logout()
    navigate('/', { replace: true })
  }

  return (
    <main className="platform-page min-h-screen bg-paper text-ink">
      <header className="platform-page__header flex items-center justify-between border-b border-line bg-white px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <ShieldCheck size={20} strokeWidth={1.6} />
          <div>
            <p className="text-xs font-medium uppercase text-mute">Nexus</p>
            <h1 className="text-lg font-semibold">Platform administration</h1>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm hover:bg-paper"
        >
          <LogOut size={16} />
          Sign out
        </button>
      </header>

      <div className="platform-page__content mx-auto max-w-6xl px-5 py-7 sm:px-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase text-mute">Global access</p>
            <h2 className="mt-1 text-2xl font-semibold">Companies and accounts</h2>
          </div>
          <button
            type="button"
            onClick={() => void refreshCompanies()}
            disabled={working}
            aria-label="Refresh platform data"
            title="Refresh platform data"
            className="rounded-md border border-line p-2 hover:bg-white disabled:opacity-50"
          >
            <RefreshCw size={17} />
          </button>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          {[
            ['Companies', summary?.totalCompanies],
            ['Active', summary?.activeCompanies],
            ['Suspended', summary?.suspendedCompanies],
            ['New in 30 days', summary?.recentCompanies],
            ['Accounts', summary?.totalAccounts], ['Pending invitations', summary?.pendingInvites],
          ].map(([label,value]) => <div className="rounded-xl border border-line bg-white p-4" key={label}>
            <dt className="text-sm text-mute">{label}</dt><dd className="mt-1 font-display text-3xl">{value ?? '—'}</dd>
          </div>)}
        </dl>
        <nav aria-label="Platform administration views" className="tabs mt-6">
          {([
            ['companies', 'Companies', Building2],
            ['accounts', 'Accounts', Users],
            ['create', 'New company', Building2],
            ['reports', 'Reports', ChartColumn],
            ['invitations', 'Invitations', Mail],
            ['bulk', 'Bulk actions', Layers],
            ['requests', 'Password requests', ShieldCheck],
            ['settings', 'Platform settings', Layers],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              aria-current={view === key ? 'page' : undefined}
              data-active={view === key}
              onClick={() => { setView(key); setError(''); setCreated(null); setConfirmAction(null) }}
              className="tab"
            >
              <Icon size={15} strokeWidth={1.75} />
              {label}
            </button>
          ))}
        </nav>

        {(error || summaryError || selectorError) && (
          <p role="alert" className="mt-5 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {[error, summaryError, selectorError].filter(Boolean).join(' · ')}
          </p>
        )}

        {view === 'companies' && (
          <section aria-label="Companies" className="mt-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <input type="search" aria-label="Search companies" placeholder="Search companies" value={company.query.q} onChange={e => company.update({ q: e.target.value })} className="field w-full sm:w-80"/>
              <label>Sort by <select className="field" value={company.query.sort}
                onChange={e => company.update({ sort: e.target.value as CompanyDirectoryQuery['sort'] })}>
                <option value="name">Name</option>
                <option value="status">Status</option>
                <option value="employeeCount">Account count</option>
                <option value="createdAt">Creation date</option>
                <option value="lastActiveAt">Last active</option>
                <option value="id">ID</option>
              </select></label>
              <label>Direction <select className="field" value={company.query.direction}
                onChange={e => company.update({ direction: e.target.value as 'asc' | 'desc' })}>
                <option value="asc">Ascending</option>
                <option value="desc">Descending</option>
              </select></label>
              <DirectoryExport kind="companies" rows={filteredCompanies} />
            </div>
            {company.error ? <p role="alert">{company.error}</p> : !company.result ? (
              <p role="status" className="py-8 text-sm text-mute">Loading companies...</p>
            ) : filteredCompanies.length === 0 ? (
              <p className="py-8 text-sm text-mute">No companies found.</p>
            ) : (
              <div className="panel divide-y divide-line overflow-hidden">
                {filteredCompanies.map((company) => (
                  <article key={company.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-5">
                    <div className="min-w-0">
                      <h3><CompanyDetails company={company} onChange={() => void refreshCompanies()}/></h3>
                      <p className="mt-1 text-sm text-mute">
                        {company.employeeCount} account{company.employeeCount === 1 ? '' : 's'}
                        <span className="mx-2">·</span>
                        Created {new Date(company.createdAt).toLocaleDateString()}
                      </p>
                      <p className="text-sm text-mute"><Presence now={now} seen={company.lastActiveAt} suspended={company.status === 'SUSPENDED'}/> · {dateLabel(company.lastActiveAt)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={company.status}/>
                      {confirmAction?.id === company.id ? (
                        <div className="flex items-center gap-2 text-sm">
                          <span>Confirm {confirmAction.action}?</span>
                          <button
                            type="button"
                            onClick={() => setConfirmAction(null)}
                            disabled={working}
                            className="rounded-md border border-line px-2.5 py-1.5 hover:bg-paper"
                          >Cancel</button>
                          <button
                            type="button"
                            onClick={() => void handleCompanyAction(company.id, confirmAction.action)}
                            disabled={working}
                            className="rounded-md bg-ink px-2.5 py-1.5 text-white hover:bg-black disabled:opacity-50"
                          >{working ? 'Working...' : 'Confirm'}</button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmAction({
                            id: company.id,
                            action: company.status === 'ACTIVE' ? 'suspend' : 'resume',
                          })}
                          className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-paper"
                        >
                          {company.status === 'ACTIVE' ? 'Suspend' : 'Resume'}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
            {company.result && <PageControls result={company.result} onPage={page => company.update({ page })}/> }
          </section>
        )}

        {view === 'accounts' && (
          <section aria-label="Accounts" className="mt-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <input type="search" aria-label="Search accounts" placeholder="Search name or email" value={account.query.q} onChange={e => account.update({ q: e.target.value })} className="field w-full sm:w-80"/>
              <label>Sort by <select className="field" value={account.query.sort}
                onChange={e => account.update({ sort: e.target.value as AccountDirectoryQuery['sort'] })}>
                <option value="name">Name</option>
                <option value="email">Email</option>
                <option value="role">Role</option>
                <option value="companyName">Company name</option>
                <option value="companyStatus">Company status</option>
                <option value="lastLoginAt">Last login</option>
                <option value="lastActiveAt">Last active</option>
                <option value="id">ID</option>
              </select></label>
              <label>Direction <select className="field" value={account.query.direction}
                onChange={e => account.update({ direction: e.target.value as 'asc' | 'desc' })}>
                <option value="asc">Ascending</option>
                <option value="desc">Descending</option>
              </select></label>
              <DirectoryExport kind="accounts" rows={filteredAccounts}/>
            </div>
            <label className="mb-4 flex max-w-sm items-center gap-3 text-sm">
              <span className="shrink-0 text-mute">Company</span>
              <select
                value={account.query.companyId ?? ''}
                onChange={(event) => account.update({ companyId: Number(event.target.value) || undefined })}
                className="field min-w-0 flex-1"
              >
                <option value="">All companies</option>
                {companies.map((company) => (
                  <option key={company.id} value={company.id}>{company.name}</option>
                ))}
              </select>
            </label>
            {account.error ? <p role="alert">{account.error}</p> : !account.result ? (
              <p role="status" className="py-8 text-sm text-mute">Loading accounts...</p>
            ) : (
              <div className="overflow-x-auto border-y border-line bg-white">
                <table className="table min-w-[680px]">
                  <thead>
                    <tr className="border-b border-line text-xs uppercase text-mute">
                      <th className="px-4 py-3 font-medium">Account</th>
                      <th className="px-4 py-3 font-medium">Company</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Company status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredAccounts.map((account) => (
                      <tr key={account.id}>
                        <td className="px-4 py-3">
                          <AccountDetails account={account}/>
                          <p className="text-xs text-mute">{account.email}</p>
                        </td>
                        <td className="px-4 py-3">{account.companyName ?? 'No company'}</td>
                        <td className="px-4 py-3">{account.role}</td>
                        <td className="px-4 py-3"><StatusBadge status={account.companyStatus}/><p className="mt-1 text-xs"><Presence seen={account.lastActiveAt} suspended={account.companyStatus === 'SUSPENDED'} now={now}/></p></td>
                      </tr>
                    ))}
                    {filteredAccounts.length === 0 && (
                      <tr><td colSpan={4} className="px-4 py-8 text-center text-mute">No accounts found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
            {account.result && <PageControls result={account.result} onPage={page => account.update({ page })}/> }
          </section>
        )}

        {view === 'requests' && <AdminRequests/>}
        {view === 'settings' && <PlatformSettings/>}
        {view === 'reports' && <PlatformReports companies={companies}/>}
        {view === 'invitations' && <PlatformInvitations companies={companies} onChange={() => setRevision(r => r + 1)}/>}
        {view === 'bulk' && <PlatformBulk companies={companies} onChange={() => void refreshCompanies()}/>}
        {view === 'create' && (
          <section aria-label="Create company" className="mt-5 max-w-2xl">
            <form onSubmit={(event) => void handleCreateCompany(event)} className="panel grid gap-4 px-4 py-5 sm:grid-cols-2 sm:px-5">
              <label className="grid gap-1 text-sm">
                Company name
                <input required minLength={2} maxLength={200} value={companyName} onChange={(event) => setCompanyName(event.target.value)} className="rounded-md border border-line px-3 py-2 outline-none focus:border-ink" />
              </label>
              <span className="hidden sm:block" />
              <label className="grid gap-1 text-sm">
                First admin name
                <input required minLength={2} maxLength={100} value={adminName} onChange={(event) => setAdminName(event.target.value)} className="rounded-md border border-line px-3 py-2 outline-none focus:border-ink" />
              </label>
              <label className="grid gap-1 text-sm">
                First admin email
                <input required type="email" value={adminEmail} onChange={(event) => setAdminEmail(event.target.value)} className="rounded-md border border-line px-3 py-2 outline-none focus:border-ink" />
              </label>
              {CONTACT_FIELDS.map(([key, label, type, maxLength]) => (
                <label key={key} className="grid gap-1 text-sm">
                  {label}
                  <input required type={type} maxLength={maxLength} value={contact[key]} onChange={(event) => setContact({ ...contact, [key]: event.target.value })} className="rounded-md border border-line px-3 py-2 outline-none focus:border-ink" />
                </label>
              ))}
              <button type="submit" disabled={working} className="flex items-center justify-center gap-2 justify-self-start btn-ink disabled:opacity-50 sm:col-span-2">
                <Building2 size={16} />
                {working ? 'Creating...' : 'Create company'}
              </button>
            </form>
            {created && (
              <div role="status" className="mt-5 border border-emerald-300 bg-emerald-50 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-medium">{created.companyName} created</h3>
                    <p className="mt-1 text-sm text-ink/75">Initial password for {created.adminEmail}</p>
                    <p className="mt-2 select-all font-mono text-sm">{created.generatedPassword}</p>
                    <p className="mt-2 text-xs text-mute">This password is shown once. The new admin must change it at first sign-in.</p>
                  </div>
                  <button type="button" onClick={() => setCreated(null)} aria-label="Dismiss initial password" className="rounded-md border border-line px-2.5 py-1.5 text-sm hover:bg-white">Dismiss</button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  )
}
