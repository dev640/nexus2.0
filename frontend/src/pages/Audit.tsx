import { useEffect, useState } from 'react'
import {
  apiListAdminAccounts,
  apiListAdminCompanies,
  apiListPasswordResets,
} from '../lib/api'

type View = 'audit-log' | 'password-resets' | 'companies' | 'accounts'

export function Audit() {
  const [view, setView] = useState<View>('audit-log')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [companyFilter, setCompanyFilter] = useState('')

  // Audit log
  const [auditEntries, setAuditEntries] = useState<Array<{
    id: number
    actorEmail: string
    companyId: number | null
    action: string
    entityType: string
    entityId: string
    ip: string
    createdAt: string
  }>>([])
  const [auditPage, setAuditPage] = useState(0)
  const auditSize = 50

  // Password resets
  const [resetRequests, setResetRequests] = useState<Array<{
    id: number
    userEmail: string
    status: 'PENDING' | 'RESOLVED' | 'DISMISSED'
    requestedAt: string
    resolvedAt: string | null
    resolvedByName: string | null
    note: string | null
  }>>([])
  const [resetPage, setResetPage] = useState(0)
  // Companies
  const [companies, setCompanies] = useState<Array<{
    id: number
    name: string
    status: 'ACTIVE' | 'SUSPENDED'
    employeeCount: number
    createdAt: string
  }>>([])

  // Accounts
  const [accounts, setAccounts] = useState<Array<{
    id: number
    name: string
    email: string
    role: string
    companyName: string | null
    companyStatus: string | null
  }>>([])

  useEffect(() => {
    void refreshAuditLog()
    void refreshResetRequests()
    void refreshCompanies()
    void refreshAccounts()
  }, [])

  async function refreshAuditLog() {
    setError('')
    try {
      const entries = await fetch('/api/admin/audit?page=' + auditPage + '&size=' + auditSize)
      .then(r => r.json())
      setAuditEntries(entries)
    } catch (cause) {
      setError('Could not load audit log')
    }
  }

  async function refreshResetRequests() {
    setError('')
    try {
      const requests = await apiListPasswordResets(true)
      setResetRequests(requests)
    } catch (cause) {
      setError('Could not load password reset requests')
    }
  }

  async function refreshCompanies() {
    setLoading(true)
    setError('')
    try {
      const data = await apiListAdminCompanies()
      setCompanies(data)
    } catch (cause) {
      setError('Could not load companies')
    } finally {
      setLoading(false)
    }
  }

  async function refreshAccounts(companyId?: number) {
    setLoading(true)
    setError('')
    try {
      const data = await apiListAdminAccounts(companyId)
      setAccounts(data)
    } catch (cause) {
      setError('Could not load accounts')
    } finally {
      setLoading(false)
    }
  }

  function handleViewChange(newView: View) {
    setView(newView)
    setAuditEntries([])
    setResetRequests([])
    setCompanies([])
    setAccounts([])
  }

  return (
    <div className="px-4 py-6 sm:px-8 sm:py-8 lg:px-16 lg:py-12">
      <div className="mb-1 text-xs font-medium uppercase tracking-widest text-mute">
        Administration
      </div>
      <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl lg:text-5xl">
        Audit
      </h1>
      <p className="mt-3 max-w-2xl text-base text-mute">
        Platform administration audit trail and account management
      </p>

      <nav aria-label="Audit views" className="mt-6 flex border-b border-line">
        {['audit-log', 'password-resets', 'companies', 'accounts'].map((v, i) => (
          <button
            key={v}
            type="button"
            aria-current={view === v ? 'page' : undefined}
            onClick={() => handleViewChange(v as View)}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm ${
              view === v
                ? 'border-ink font-medium text-ink'
                : 'border-transparent text-mute hover:text-ink'
            }`}
          >
            {['Audit Log', 'Password Resets', 'Companies', 'Accounts'][i]}
          </button>
        ))}
      </nav>

      {error && (
        <p role="alert" className="mt-5 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {view === 'audit-log' && (
        <section aria-label="Audit log" className="mt-5">
          {auditEntries.length === 0 ? (
            <p role="status" className="py-8 text-sm text-mute">No audit entries found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase text-mute">
                    <th className="px-4 py-3 font-medium">ID</th>
                    <th className="px-4 py-3 font-medium">Actor</th>
                    <th className="px-4 py-3 font-medium">Company</th>
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Entity Type</th>
                    <th className="px-4 py-3 font-medium">Entity ID</th>
                    <th className="px-4 py-3 font-medium">IP</th>
                    <th className="px-4 py-3 font-medium">Created At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {auditEntries.map((entry) => (
                    <tr key={entry.id} className="text-xs">
                      <td className="px-4 py-3">{entry.id}</td>
                      <td className="px-4 py-3">{entry.actorEmail}</td>
                      <td className="px-4 py-3">{entry.companyId !== null ? 'Company ' + entry.companyId : 'SUPER_ADMIN'}</td>
                      <td className="px-4 py-3">{entry.action}</td>
                      <td className="px-4 py-3">{entry.entityType}</td>
                      <td className="px-4 py-3">{entry.entityId}</td>
                      <td className="px-4 py-3">{entry.ip}</td>
                      <td className="px-4 py-3">{entry.createdAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-4 flex justify-between items-center">
            <p className="text-sm text-mute">
              Page {auditPage + 1} of Math.ceil(/* total would come from API */ 1)
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setAuditPage(prev => Math.max(0, prev - 1))}
                disabled={auditPage === 0}
                className="rounded-md border border-line px-2 py-1 text-sm hover:bg-white disabled:opacity-50"
              >
                Prev
              </button>
              <button
                onClick={() => setAuditPage(prev => prev + 1)}
                className="rounded-md border border-line px-2 py-1 text-sm hover:bg-white disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {view === 'password-resets' && (
        <section aria-label="Password reset requests" className="mt-5">
          {resetRequests.length === 0 ? (
            <p role="status" className="py-8 text-sm text-mute">No open password reset requests.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase text-mute">
                    <th className="px-4 py-3 font-medium">ID</th>
                    <th className="px-4 py-3 font-medium">User Email</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Requested At</th>
                    <th className="px-4 py-3 font-medium">Resolved At</th>
                    <th className="px-4 py-3 font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {resetRequests.map((r) => (
                    <tr key={r.id} className="text-xs">
                      <td className="px-4 py-3">{r.id}</td>
                      <td className="px-4 py-3">{r.userEmail}</td>
                      <td className="px-4 py-3">{r.status}</td>
                      <td className="px-4 py-3">{r.requestedAt}</td>
                      <td className="px-4 py-3">{r.resolvedAt || '-'}</td>
                      <td className="px-4 py-3">{r.note || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-4 flex justify-between items-center">
            <p className="text-sm text-mute">Page {resetPage + 1}</p>
            <div className="flex gap-2">
              <button
                onClick={() => setResetPage(prev => Math.max(0, prev - 1))}
                disabled={resetPage === 0}
                className="rounded-md border border-line px-2 py-1 text-sm hover:bg-white disabled:opacity-50"
              >
                Prev
              </button>
              <button
                onClick={() => setResetPage(prev => prev + 1)}
                className="rounded-md border border-line px-2 py-1 text-sm hover:bg-white disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {view === 'companies' && (
        <section aria-label="Companies" className="mt-5">
          {loading ? (
            <p role="status" className="py-8 text-sm text-mute">Loading companies...</p>
          ) : companies.length === 0 ? (
            <p className="py-8 text-sm text-mute">No companies found.</p>
          ) : (
            <div className="divide-y divide-line border-y border-line bg-white">
              {companies.map((company) => (
                <article key={company.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-5">
                  <div className="min-w-0">
                    <h3 className="truncate font-medium">{company.name}</h3>
                    <p className="mt-1 text-sm text-mute">
                      {company.employeeCount} account{company.employeeCount === 1 ? '' : 's'}
                      Created {new Date(company.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-semibold ${company.status === 'ACTIVE' ? 'text-emerald-700' : 'text-danger'}`}>
                      {company.status}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {view === 'accounts' && (
        <section aria-label="Accounts" className="mt-5">
          <label className="mb-4 flex max-w-sm items-center gap-3 text-sm">
            <span className="shrink-0 text-mute">Company</span>
            <select
              value={companyFilter}
              onChange={(event) => setCompanyFilter(event.target.value)}
              className="min-w-0 flex-1 rounded-md border border-line bg-white px-3 py-2 outline-none focus:border-ink"
            >
              <option value="">All companies</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </label>
          {loading ? (
            <p role="status" className="py-8 text-sm text-mute">Loading accounts...</p>
          ) : (
            <div className="overflow-x-auto border-y border-line bg-white">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase text-mute">
                    <th className="px-4 py-3 font-medium">Account</th>
                    <th className="px-4 py-3 font-medium">Company</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Company Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {accounts.map((account) => (
                    <tr key={account.id} className="text-sm">
                      <td className="px-4 py-3">
                        <p className="font-medium">{account.name}</p>
                        <p className="text-xs text-mute">{account.email}</p>
                      </td>
                      <td className="px-4 py-3">{account.companyName ?? 'No company'}</td>
                      <td className="px-4 py-3">{account.role}</td>
                      <td className="px-4 py-3">{account.companyStatus ?? 'N/A'}</td>
                    </tr>
                  ))}
                  {accounts.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-mute">No accounts found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  )
}