import { useState } from 'react'
import { apiErrorMessage, type ApiAdminAccount, type ApiAdminCompany } from '../../lib/api'
import { fetchCompanyStatistics, fetchAccountRoleHistory } from '../../lib/platformReports'

export function downloadRows(name: string, format: 'json' | 'csv', rows: Record<string, unknown>[]) {
  const fields = Object.keys(rows[0] ?? {})
  function cell(value: unknown) {
    let text = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '')
    if (/^[\s]*[=+@-]|^[\r\n\t]/.test(text)) text = "'" + text
    return '"' + text.replaceAll('"', '""') + '"'
  }
  const content = format === 'json' ? JSON.stringify(rows, null, 2) :
    [fields.map(cell).join(','), ...rows.map(row => fields.map(f => cell(row[f])).join(','))].join('\r\n')
  const url = URL.createObjectURL(new Blob([content], { type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `nexus-${name}.${format}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function DirectoryExport({ kind, rows }: { kind: 'companies' | 'accounts'; rows: (ApiAdminCompany | ApiAdminAccount)[] }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(format: 'csv' | 'json') {
    setBusy(true)
    setError('')
    try {
      const data: Record<string, unknown>[] = []
      for (const row of rows) {
        data.push(kind === 'companies'
          ? { ...row, statistics: await fetchCompanyStatistics(row.id) }
          : { ...row, roleHistory: await fetchAccountRoleHistory(row.id) })
      }
      downloadRows(kind, format, data)
    } catch (cause) { setError(apiErrorMessage(cause, 'Export failed. Please retry.')) }
    finally { setBusy(false) }
  }
  return <div className="flex flex-wrap items-center gap-2">
    {(['csv','json'] as const).map(f => <button className="btn-quiet" key={f} disabled={busy || !rows.length} onClick={() => void run(f)}>Export this page ({f.toUpperCase()})</button>)}
    {busy && <span role="status">Preparing export…</span>}{error && <span role="alert">{error}</span>}
  </div>
}
