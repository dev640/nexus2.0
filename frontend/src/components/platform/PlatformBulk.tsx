import { useEffect, useState } from 'react'
import { api, apiErrorMessage, apiListAdminAccounts, type ApiAdminAccount, type ApiAdminCompany,
  type ApiUserRole } from '../../lib/api'

type Action = 'suspend' | 'resume' | 'roles' | 'delete'
type WorkspaceRole = Exclude<ApiUserRole, 'SUPER_ADMIN'>
const roles: WorkspaceRole[] = ['ADMIN', 'MANAGER', 'DEVELOPER', 'MEMBER', 'VIEWER']
const actions: Record<Action, string> = {
  suspend: 'Suspend companies',
  resume: 'Resume companies',
  roles: 'Change account roles',
  delete: 'Delete companies',
}

export default function PlatformBulk({ companies, onChange }: {
  companies: ApiAdminCompany[]
  onChange: () => void
}) {
  const [action, setAction] = useState<Action>('suspend')
  const [selected, setSelected] = useState<number[]>([])
  const [role, setRole] = useState<WorkspaceRole | ''>('')
  const [review, setReview] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const [accounts, setAccounts] = useState<ApiAdminAccount[]>([])
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (action !== 'roles') return
    let active = true
    setLoading(true)
    setAccounts([])
    apiListAdminAccounts().then(result => {
      if (active) setAccounts(result)
    }).catch(cause => {
      if (active) setError(apiErrorMessage(cause, 'Could not load accounts'))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [action, revision])

  const eligibleAccounts = accounts.filter(a => a.companyId !== null && a.role !== 'SUPER_ADMIN')
  const rows = action === 'roles'
    ? eligibleAccounts.map(a => ({ id: a.id, name: a.name, detail: [a.companyName, a.email, a.role].join(' · ') }))
    : companies.filter(c => action === 'delete' || c.status === (action === 'suspend' ? 'ACTIVE' : 'SUSPENDED'))
      .map(c => ({ id: c.id, name: c.name, detail: `${c.status} · ${c.employeeCount} accounts` }))
  const targets = rows.filter(row => selected.includes(row.id)).sort((a, b) => a.id - b.id)
  const ids = targets.map(row => row.id)
  // The server wants the company names in id order: an id list copied from the
  // request is not proof the operator knows which companies are removed.
  const phrase = `DELETE ${targets.map(row => row.name).join(', ')}`
  const limit = action === 'delete' ? 10 : 100
  const reviewing = action === 'delete' && review === phrase
  const canSubmit = ids.length > 0 && ids.length <= limit && (action !== 'roles' || role !== '')

  function switchAction(next: Action) {
    setAction(next)
    setSelected([])
    setReview(null)
    setConfirmation('')
    setRole('')
    setError('')
    setMessage('')
  }

  async function submit() {
    if (busy || !canSubmit) return
    if (action === 'delete' && (!reviewing || confirmation !== phrase)) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (action === 'roles') {
        const changes = eligibleAccounts.filter(a => ids.includes(a.id))
          .map(a => ({ companyId: a.companyId, accountId: a.id, role }))
        await api.post('/admin/bulk/accounts/roles', { changes })
      } else {
        await api.post(`/admin/bulk/companies/${action}`, action === 'delete'
          ? { companyIds: ids, confirmation } : { companyIds: ids })
      }
      setSelected([])
      setReview(null)
      setConfirmation('')
      const pastTense = { suspend: 'suspended', resume: 'resumed', delete: 'deleted' }
      setMessage(action === 'roles'
        ? `Applied the role to ${ids.length} selected account(s).`
        : `${ids.length} ${ids.length === 1 ? 'company' : 'companies'} ${pastTense[action]}.`)
      if (action === 'roles') setRevision(n => n + 1)
      onChange()
    } catch (cause) {
      setError(apiErrorMessage(cause, 'Could not complete the bulk action'))
    } finally {
      setBusy(false)
    }
  }

  return <section aria-label="Bulk actions" className="platform-bulk-panel panel mt-5 w-full max-w-5xl space-y-5 p-4 sm:p-6">
    <label className="grid w-full max-w-md gap-1 text-sm font-medium">Bulk action
      <select className="field" disabled={busy} value={action} onChange={e => switchAction(e.target.value as Action)}>
        {Object.entries(actions).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>
    <fieldset disabled={busy || reviewing} className="platform-bulk-selection min-w-0">
      <legend className="mb-2 font-semibold">{action === 'roles' ? 'Select accounts' : 'Select companies'}</legend>
      {action === 'roles' && loading ? <p role="status" className="py-4 text-sm text-mute">Loading accounts…</p> : <div className="platform-bulk-list max-h-80 overflow-y-auto divide-y divide-line border-y border-line">
        {rows.map(row => <label key={row.id} className="flex min-w-0 items-start gap-3 py-3">
          <input type="checkbox" checked={selected.includes(row.id)}
            disabled={ids.length >= limit && !selected.includes(row.id)}
            onChange={e => {
              const checked = e.target.checked
              setSelected(current => checked ? [...current, row.id] : current.filter(id => id !== row.id))
              setReview(null)
              setConfirmation('')
              setMessage('')
            }} />
          <span className="min-w-0 break-words"><strong>{row.name}</strong><span className="block text-sm text-mute">{row.detail}</span></span>
        </label>)}
        {rows.length === 0 && <p className="py-3 text-sm text-mute">No eligible {action === 'roles' ? 'accounts' : 'companies'}.</p>}
      </div>}
      <p className="mt-2 text-sm text-mute">{ids.length} selected · {limit} maximum</p>
    </fieldset>
    {action === 'roles' && <label className="grid w-full max-w-md gap-1 text-sm font-medium">New role
      <select className="field" disabled={busy} value={role} onChange={e => setRole(e.target.value as WorkspaceRole | '')}>
        <option value="">Choose a role</option>
        {roles.map(r => <option key={r}>{r}</option>)}
      </select>
    </label>}
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="text-sm">{message}</p>}
    {reviewing ? <div className="space-y-3 rounded-xl border border-red-300 bg-red-50/50 p-4 sm:p-5">
      <h3 className="font-semibold">Confirm permanent deletion</h3>
      <p className="text-sm">These companies, their accounts and their workspace data will be permanently deleted. Audit history will be retained.</p>
      <ul className="list-inside list-disc">{targets.map(row => <li key={row.id}>{row.name} (#{row.id})</li>)}</ul>
      <label className="grid gap-1 text-sm">Type <code className="break-all">{phrase}</code> to confirm
        <input className="field" autoComplete="off" disabled={busy} value={confirmation}
          onChange={e => setConfirmation(e.target.value)} />
      </label>
      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:gap-3">
        <button type="button" className="btn-quiet" disabled={busy} onClick={() => { setReview(null); setConfirmation('') }}>Cancel</button>
        <button type="button" className="btn-ink disabled:opacity-50" disabled={busy || confirmation !== phrase} onClick={() => void submit()}>
          {busy ? 'Deleting…' : 'Permanently delete'}
        </button>
      </div>
    </div> : <button type="button" className="btn-ink min-h-11 w-full disabled:opacity-50 sm:w-fit" disabled={busy || !canSubmit}
      onClick={() => {
        if (action === 'delete') { setReview(phrase); setConfirmation('') }
        else void submit()
      }}>{busy ? 'Applying…' : action === 'delete' ? 'Review deletion' : actions[action]}</button>}
  </section>
}
