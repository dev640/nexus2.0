import { useEffect, useState, type ReactNode } from 'react'
import { apiErrorMessage } from '../../lib/api'

export function ReportResult<T>({ load, label, children }: {
  load: (signal: AbortSignal) => Promise<T>
  label: string
  children: (data: T) => ReactNode
}) {
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState<{
    request: typeof load
    attempt: number
    outcome: { data: T } | { error: string }
  }>()
  useEffect(() => {
    const request = new AbortController()
    load(request.signal).then(data => {
      if (!request.signal.aborted) setResult({ request: load, attempt, outcome: { data } })
    }).catch((cause: unknown) => {
      if (!request.signal.aborted) setResult({ request: load, attempt, outcome: {
        error: apiErrorMessage(cause, `Could not load ${label}.`),
      } })
    })
    return () => request.abort()
  }, [load, label, attempt])
  if (result?.request !== load || result.attempt !== attempt) {
    return <p className="py-3 text-sm text-mute" role="status">Loading {label}…</p>
  }
  if ('error' in result.outcome) return <p role="alert" className="py-3 text-sm">{result.outcome.error}
    <button type="button" onClick={() => retry(n => n + 1)} className="ml-3 underline">Try again</button>
  </p>
  return children(result.outcome.data)
}
