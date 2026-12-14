import { useEffect, useState } from 'react'
import { api, apiErrorMessage, apiListAdminAccounts, type ApiAdminAccount, type ApiCreatedUser } from '../../lib/api'

function OneTimePassword({ value, dismiss }: {value: ApiCreatedUser | null; dismiss: () => void}) {
  if (!value?.password) return null
  return <div className="my-3 grid gap-3 rounded-xl border border-line bg-paper p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
    <div className="min-w-0"><p className="text-sm">One-time password for {value.email}</p><code className="mt-1 block select-all break-all font-mono text-sm">{value.password}</code></div>
    <button className="btn-quiet" onClick={dismiss}>Dismiss password</button>
  </div>
}

const fields = [
  ['legalName','Legal name',200],['registrationNo','Registration number',100],['industry','Industry',100],
  ['address','Address',2000],['city','City',100],['country','Country',100],['contactPerson','Contact person',100],
  ['contactEmail','Contact email',255],['contactPhone','Contact phone',50],['website','Website',255],['companySize','Company size',50],
] as const

export function CompanyAdminTools({ id, changed }: {id: number; changed: () => void}) {
  const [profile, setProfile] = useState<Record<string,string> | null>(null)
  const [error,setError] = useState('')
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  const [issued,setIssued] = useState<ApiCreatedUser | null>(null)
  const [retry,setRetry] = useState(0)
  const [admins,setAdmins] = useState<ApiAdminAccount[] | null>(null)
  const [adminsRevision,setAdminsRevision] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    api.get(`/admin/companies/${id}`, {signal:request.signal}).then(r => {
      setProfile(Object.fromEntries(fields.map(([k]) => [k,r.data[k] ?? ''])))
      setError('')
    }).catch(e => { if (!request.signal.aborted) setError(apiErrorMessage(e,'Could not load profile.')) })
    return () => request.abort()
  }, [id,retry])
  useEffect(() => {
    let active = true
    apiListAdminAccounts(id).then(rows => {
      if (active) setAdmins(rows.filter(row => row.role === 'ADMIN'))
    }).catch(() => { if (active) setAdmins([]) })
    return () => { active = false }
  }, [id, adminsRevision])
  async function submit(form: HTMLFormElement, add: boolean) {
    const data = Object.fromEntries(new FormData(form))
    setBusy(true); setError(''); setMessage(''); setIssued(null)
    try {
      if (add) {
        setIssued((await api.post<ApiCreatedUser>(`/admin/companies/${id}/admins`, data)).data)
        form.reset()
        setAdminsRevision(value => value + 1)
        changed()
      } else {
        const edits = Object.fromEntries(Object.entries(data).filter(([k,v]) => v !== profile?.[k]))
        await api.patch(`/admin/companies/${id}`, edits)
        setProfile(data as Record<string,string>)
        setMessage('Profile saved.')
      }
    } catch (e) { setError(apiErrorMessage(e,'Could not save changes.')) }
    finally { setBusy(false) }
  }
  return <div className="space-y-3">
    {error && <p role="alert">{error}</p>}
    {profile ? <form className="grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void submit(e.currentTarget,false) }}>
      {fields.map(([name,label,max]) => <label key={name} className="grid gap-1 text-sm">{label}<input className="field" name={name} defaultValue={profile[name]} maxLength={max} type={name==='contactEmail'?'email':'text'}/></label>)}
      <button className="btn-ink" disabled={busy}>Save profile</button>
    </form> : error ? <button className="btn-quiet" onClick={() => setRetry(v=>v+1)}>Retry profile</button> : <p>Loading profile…</p>}
    <section className="border-t border-line pt-3" aria-label="Company administrators">
      <h3 className="font-semibold">Administrators</h3>
      {admins === null ? <p>Loading administrators…</p> : admins.length === 0 ? <p>No administrators yet.</p> :
        <ul className="divide-y divide-line">{admins.map(admin =>
          <li key={admin.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div><strong>{admin.name}</strong><p className="text-sm text-mute">
              {admin.email}{admin.mustChangePassword ? ' · must change password' : ''}</p></div>
            <Reissue companyId={id} id={admin.id}/>
          </li>)}</ul>}
    </section>
    <form className="grid gap-3 border-t border-line pt-3" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget,true)}}>
      <h3 className="font-semibold">Add company administrator</h3>
      <label>Admin name<input className="field w-full" name="name" minLength={2} maxLength={100} required/></label>
      <label>Admin email<input className="field w-full" type="email" name="email" required maxLength={255}/></label>
      <button className="btn-quiet" disabled={busy}>Create administrator</button>
    </form>
    {message && <p role="status">{message}</p>}
    <OneTimePassword value={issued} dismiss={()=>setIssued(null)}/>
  </div>
}

export function Reissue({ companyId, id }: {companyId:number; id:number}) {
  const [issued,setIssued]=useState<ApiCreatedUser|null>(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function run() {
    if (!window.confirm('Replace the current password and end this administrator’s sessions?')) return
    setBusy(true);setError('');setIssued(null)
    try { setIssued((await api.post<ApiCreatedUser>(`/admin/companies/${companyId}/admins/${id}/reissue`)).data) }
    catch(e) {setError(apiErrorMessage(e,'Could not reissue credentials.'))} finally {setBusy(false)}
  }
  return <div><button className="btn-quiet" disabled={busy} onClick={()=>void run()}>Reissue admin password</button>
    {error && <p role="alert">{error}</p>}<OneTimePassword value={issued} dismiss={()=>setIssued(null)}/></div>
}

type Reset = {id:number; companyName:string; email:string; requestedAt:string}
export function AdminRequests() {
  const [rows,setRows]=useState<Reset[] | null>(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [retry,setRetry]=useState(0)
  const [issued,setIssued]=useState<ApiCreatedUser|null>(null)
  useEffect(()=>{
    const ctrl=new AbortController()
    api.get<Reset[]>('/admin/admin-password-resets',{signal:ctrl.signal}).then(r=>{setRows(r.data);setError('')}).catch(e=>{
      if(!ctrl.signal.aborted) setError(apiErrorMessage(e,'Could not load requests.'))
    })
    return ()=>ctrl.abort()
  },[retry])
  async function answer(row:Reset, action:'resolve'|'dismiss') {
    if(!window.confirm(`${action==='resolve'?'Issue a new password for':'Dismiss the request from'} ${row.email}?`)) return
    setBusy(true);setError('');setIssued(null)
    try {
      const r=await api.post<ApiCreatedUser>(`/admin/admin-password-resets/${row.id}/${action}`)
      if(action==='resolve')setIssued(r.data)
      setRows(old=>old?.filter(v=>v.id!==row.id) ?? [])
    } catch(e){setError(apiErrorMessage(e,'Could not update request.'))} finally {setBusy(false)}
  }
  return <section aria-label="Administrator password requests" className="platform-password-requests panel mt-5 space-y-4 p-4 sm:p-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="font-display text-xl sm:text-2xl">Administrator password requests</h2><p className="mt-1 text-sm text-mute">Review requests and issue a one-time password when appropriate.</p></div>
      <button className="btn-quiet" disabled={busy} onClick={()=>setRetry(v=>v+1)}>Refresh requests</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <OneTimePassword value={issued} dismiss={()=>setIssued(null)}/>
    {rows===null ? !error && <p>Loading requests…</p> : rows.length===0 ? <p>No pending requests.</p> : rows.map(row=>
      <article className="platform-password-request grid min-w-0 gap-3 border-t border-line py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" key={row.id}>
        <div className="min-w-0"><p className="break-all font-medium">{row.email}</p><small className="block break-words text-mute">{row.companyName} · {new Date(row.requestedAt).toLocaleString()}</small></div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button className="btn-quiet" disabled={busy} onClick={()=>void answer(row,'dismiss')}>Dismiss request</button>
          <button className="btn-ink" disabled={busy} onClick={()=>void answer(row,'resolve')}>Issue password</button>
        </div>
      </article>)}
  </section>
}
