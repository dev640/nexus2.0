import { useEffect, useState, type FormEvent } from 'react'
import { api, apiErrorMessage, type ApiAdminCompany } from '../../lib/api'

const base = '/admin/invitations'
const roles = ['MEMBER', 'VIEWER', 'DEVELOPER', 'MANAGER', 'ADMIN'] as const
const states = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  EXPIRED: 'Expired',
  REVOKED: 'Revoked',
  DELIVERY_FAILED: 'Delivery failed',
}
type Role = typeof roles[number]
interface Invitation {
  id: number
  companyId: number
  email: string
  role: Role
  invitedBy: string
  status: keyof typeof states
  createdAt: string
  expiresAt: string
  acceptedAt: string | null
}

export async function getPendingInvitationCount(): Promise<number> {
  return (await api.get<number>(base + '/pending-count')).data
}

export default function PlatformInvitations({ companies, onChange }: {
  companies: ApiAdminCompany[]
  onChange: () => void
}) {
  const [companyId, setCompanyId] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('MEMBER')
  const [rows, setRows] = useState<Invitation[]>([])
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [listError, setListError] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const activeCompanies = companies.filter(company => company.status === 'ACTIVE')
  const selectedCompany = activeCompanies.find(company => String(company.id) === companyId)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setListError('')
    api.get<Invitation[]>(base, { params: { page }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setRows(data) })
      .catch(cause => { if (!controller.signal.aborted) setListError(apiErrorMessage(cause, 'Could not load invitations')) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [page, revision])

  function refresh() {
    setRevision(value => value + 1)
    onChange()
  }

  async function invite(event: FormEvent) {
    event.preventDefault()
    if (!selectedCompany || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { data } = await api.post<Invitation>(base, { companyId: selectedCompany.id, email: email.trim(), role })
      if (data.status === 'DELIVERY_FAILED') {
        setError('Email delivery failed. Check the SMTP configuration and send a new invitation.')
      } else {
        setMessage(`Invitation sent to ${data.email}.`)
        setEmail('')
      }
      setPage(0)
      refresh()
    } catch (cause) {
      setError(apiErrorMessage(cause, 'Could not send the invitation'))
    } finally {
      setBusy(false)
    }
  }

  async function revoke(invitation: Invitation) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await api.post(`${base}/${invitation.id}/revoke`)
      setMessage(`Invitation to ${invitation.email} revoked.`)
    } catch (cause) {
      setError(apiErrorMessage(cause, 'Could not revoke the invitation'))
    } finally {
      refresh()
      setBusy(false)
    }
  }

  return (
    <section aria-label="Company invitations" className="platform-invitations mt-5 space-y-6">
      <form onSubmit={invite} className="panel grid gap-4 p-4 sm:p-6 md:grid-cols-2">
        <div className="sm:col-span-2">
          <h2 className="text-xl font-semibold">Invite someone to a company</h2>
          <p className="mt-1 text-sm text-mute">Choose a workspace, set access, and send an invitation.</p>
        </div>
        <label className="grid min-w-0 gap-1 text-sm">Company
          <select required className="field" value={selectedCompany ? companyId : ''} onChange={e => setCompanyId(e.target.value)}>
            <option value="">Choose an active company</option>
            {activeCompanies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">Email address
          <input required className="field" type="email" maxLength={255} value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label className="grid min-w-0 gap-1 text-sm">Role
          <select className="field" value={role} onChange={e => setRole(e.target.value as Role)}>
            {roles.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <button disabled={busy || !selectedCompany} className="min-h-11 self-end justify-self-start rounded-md bg-ink px-4 py-2 text-white disabled:opacity-50">
          Send invitation
        </button>
      </form>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {message && <p role="status">{message}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Invitation history</h2>
        <button type="button" className="min-h-11 rounded-md px-3 text-sm underline underline-offset-4" disabled={busy || loading} onClick={refresh}>Refresh invitations</button>
      </div>
      {listError ? <p role="alert">{listError}</p> : loading ? <p role="status">Loading invitations…</p> :
        rows.length === 0 ? <p>No invitations on this page.</p> : (
          <>
          <div className="platform-invitation-cards space-y-2 md:hidden">
            {rows.map(row => <article key={row.id} className="panel min-w-0 p-4">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="break-all font-semibold">{row.email}</h3>
                  <p className="mt-1 break-words text-sm text-mute">{companies.find(c => c.id === row.companyId)?.name ?? `Company #${row.companyId}`}</p>
                </div>
                <span className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs font-medium">{states[row.status]}</span>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-3 text-sm">
                <div><dt className="text-xs font-semibold uppercase tracking-wide text-mute">Role</dt><dd className="mt-1">{row.role}</dd></div>
                <div><dt className="text-xs font-semibold uppercase tracking-wide text-mute">Expires</dt><dd className="mt-1">{new Date(row.expiresAt).toLocaleDateString()}</dd></div>
                <div className="col-span-2"><dt className="text-xs font-semibold uppercase tracking-wide text-mute">Invited by</dt><dd className="mt-1 break-all">{row.invitedBy}</dd></div>
                {row.status === 'PENDING' && <div className="col-span-2 pt-1"><button type="button" className="min-h-11 rounded-md border border-line px-3 text-sm underline underline-offset-4" disabled={busy} aria-label={`Revoke invitation to ${row.email}`} onClick={() => void revoke(row)}>Revoke invitation</button></div>}
              </dl>
            </article>)}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead><tr>{['Recipient', 'Company', 'Role', 'Status', 'Expires', ''].map(label =>
                <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
              <tbody>{rows.map(row => <tr key={row.id} className="border-t border-line">
                <td className="p-3">{row.email}<small className="block text-mute">Invited by {row.invitedBy}</small></td>
                <td className="p-3">{companies.find(c => c.id === row.companyId)?.name ?? `Company #${row.companyId}`}</td>
                <td className="p-3">{row.role}</td>
                <td className="p-3">{states[row.status]}{row.acceptedAt && <small className="block">{new Date(row.acceptedAt).toLocaleString()}</small>}</td>
                <td className="p-3">{new Date(row.expiresAt).toLocaleString()}</td>
                <td className="p-3">{row.status === 'PENDING' &&
                  <button type="button" className="underline" disabled={busy} aria-label={`Revoke invitation to ${row.email}`} onClick={() => void revoke(row)}>Revoke</button>}
                </td>
              </tr>)}</tbody>
            </table>
          </div>
          </>
        )}
      {(page > 0 || rows.length === 50) && <nav aria-label="Invitation history pages" className="flex flex-wrap items-center gap-2 text-sm">
        <button className="btn-quiet" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page + 1}</span>
        <button className="btn-quiet" disabled={loading || rows.length < 50} onClick={() => setPage(page + 1)}>Next</button>
      </nav>}
    </section>
  )
}
