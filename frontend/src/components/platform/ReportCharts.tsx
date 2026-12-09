import { useEffect, useRef, type ReactNode } from 'react'
import {
  Chart, ArcElement, BarController, BarElement, CategoryScale, Legend, LinearScale,
  LineController, LineElement, PieController, PointElement, Tooltip,
} from 'chart.js'
import type { CountPoint, RoleCount } from '../../lib/platformReports'

Chart.register(ArcElement, BarController, BarElement, CategoryScale, Legend, LinearScale,
  LineController, LineElement, PieController, PointElement, Tooltip)

const palette = ['#086e75', '#bf5a36', '#5663a3', '#947025', '#783e70', '#447642']
const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' })

export function monthLabel(period: string) {
  return monthFormat.format(new Date(period + '-01T00:00:00Z'))
}

function ChartFrame({ title, children }: { title: string; children: ReactNode }) {
  return <figure className="panel min-w-0 p-4">
    <figcaption className="mb-3 font-semibold">{title}</figcaption>
    {children}
  </figure>
}

function Values({ title, dimension, labels, series }: ChartValues) {
  return <details className="mt-3 text-sm">
    <summary className="w-fit cursor-pointer underline underline-offset-4">View data for {title.toLowerCase()}</summary>
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-left tabular-nums">
        <caption className="sr-only">{title}</caption>
        <thead><tr><th scope="col">{dimension}</th>{series.map(s => <th key={s.name} scope="col">{s.name}</th>)}</tr></thead>
        <tbody>{labels.map((label, i) => <tr className="border-t border-line" key={label}>
          <th scope="row" className="py-1 font-normal">{label}</th>
          {series.map(s => <td key={s.name}>{s.values[i]}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </details>
}

interface ChartValues {
  title: string
  dimension: string
  labels: string[]
  series: { name: string; values: number[] }[]
}

export function ReportChart({ type, ...data }: ChartValues & { type: 'line' | 'pie' | 'bar' }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { labels, series, title } = data
  useEffect(() => {
    if (!ref.current || !labels.length) return
    const chart = new Chart(ref.current, {
      type,
      data: { labels, datasets: series.map((s, i) => ({
        label: s.name, data: s.values, backgroundColor: type === 'pie' ? palette : palette[i],
        borderColor: type === 'pie' ? '#ffffff' : palette[i], borderWidth: 2,
      })) },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        plugins: { legend: { display: type === 'pie' || series.length > 1, position: 'bottom' } },
        scales: type === 'pie' ? {} : { y: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    })
    return () => chart.destroy()
  }, [type, labels, series])
  return <ChartFrame title={title}>
    {labels.length ? <>
      <div aria-hidden="true" className="relative h-48"><canvas ref={ref} /></div>
      <Values {...data} />
    </> : <p className="text-sm text-mute">No accounts recorded.</p>}
  </ChartFrame>
}

export function GrowthChart({ points, title, measure }: { points: CountPoint[]; title: string; measure: string }) {
  return <ReportChart type="line" title={title} dimension="Month" labels={points.map(p => monthLabel(p.period))}
    series={[{ name: measure, values: points.map(p => p.count) }]} />
}

export function RoleChart({ roles }: { roles: RoleCount[] }) {
  return <ReportChart type="pie" title="Accounts by role" dimension="Role" labels={roles.map(r => r.role)}
    series={[{ name: 'Accounts', values: roles.map(r => r.count) }]} />
}

export function ActivityHeatmap({ points }: { points: CountPoint[] }) {
  const title = 'Audit activity over 30 days'
  const firstWeekday = points.length ? new Date(points[0].period + 'T00:00:00Z').getUTCDay() : 0
  return <ChartFrame title={title}>
    <div aria-hidden="true" className="grid max-w-sm grid-cols-7 gap-1 text-center text-xs">
      {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => <span key={day}>{day}</span>)}
      {Array.from({ length: firstWeekday }, (_, i) => <span key={i} />)}
      {points.map(p => <span key={p.period} title={`${p.period} · ${p.count} events`}
        className={'rounded py-1.5 ' + (p.count === 0 ? 'bg-stone-100 text-stone-700'
          : p.count < 5 ? 'bg-teal-200 text-teal-950' : 'bg-teal-800 text-white')}>{Number(p.period.slice(-2))}</span>)}
    </div>
    <p className="mt-2 text-xs text-mute">Daily audit events · Gray 0 · Light teal 1–4 · Dark teal 5+</p>
    <Values title={title} dimension="Date" labels={points.map(p => p.period)}
      series={[{ name: 'Events', values: points.map(p => p.count) }]} />
  </ChartFrame>
}
