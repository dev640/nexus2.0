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
    <section aria-label="Company invitations" className="mt-5 space-y-6">
      <form onSubmit={invite} className="panel grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="text-xl font-semibold sm:col-span-2">Invite someone to a company</h2>
        <label>Company
          <select required className="field" value={selectedCompany ? companyId : ''} onChange={e => setCompanyId(e.target.value)}>
            <option value="">Choose an active company</option>
            {activeCompanies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}
          </select>
        </label>
        <label>Email address
          <input required className="field" type="email" maxLength={255} value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label>Role
          <select className="field" value={role} onChange={e => setRole(e.target.value as Role)}>
            {roles.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <button disabled={busy || !selectedCompany} className="self-end justify-self-start rounded-md bg-ink px-4 py-2 text-white disabled:opacity-50">
          Send invitation
        </button>
      </form>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {message && <p role="status">{message}</p>}
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Invitation history</h2>
        <button type="button" className="text-sm underline" disabled={busy || loading} onClick={refresh}>Refresh invitations</button>
      </div>
      {listError ? <p role="alert">{listError}</p> : loading ? <p role="status">Loading invitations…</p> :
        rows.length === 0 ? <p>No invitations on this page.</p> : (
          <div className="panel overflow-x-auto">
            <table className="w-full text-left text-sm">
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
        )}
      {(page > 0 || rows.length === 50) && <nav aria-label="Invitation history pages" className="flex gap-4 text-sm">
        <button disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page + 1}</span>
        <button disabled={loading || rows.length < 50} onClick={() => setPage(page + 1)}>Next</button>
      </nav>}
    </section>
  )
}
