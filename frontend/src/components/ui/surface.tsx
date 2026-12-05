import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'

/**
 * Shared page furniture. Every page in the app composes these so the app has one
 * header rhythm, one panel surface and one tab treatment instead of a dozen
 * near-copies of the same markup.
 */

export function Page({
  children,
  className = '',
  wide = false,
}: {
  children: ReactNode
  className?: string
  wide?: boolean
}) {
  return (
    <div className={`${wide ? 'mx-auto w-full px-4 py-8 sm:px-6 sm:py-10 lg:px-8' : 'page'} ${className}`}>
      {children}
    </div>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className = '',
}: {
  eyebrow?: ReactNode
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={`page-head ${className}`}>
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <h1 className="page-title text-[2.35rem] sm:text-5xl lg:text-[3.5rem]">{title}</h1>
        {description && <p className="page-lede">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function Panel({
  children,
  className = '',
  title,
  description,
  action,
  accent = false,
  bodyClassName = 'p-5 sm:p-6',
}: {
  children?: ReactNode
  className?: string
  title?: ReactNode
  description?: ReactNode
  action?: ReactNode
  accent?: boolean
  bodyClassName?: string
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className={`panel-title ${accent ? 'panel-title-accent' : ''}`}>{title}</h2>
            {description && <p className="mt-1 text-xs leading-relaxed text-mute">{description}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

export function Stat({
  label,
  value,
  sub,
  accent = false,
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  accent?: boolean
}) {
  return (
    <div className={`panel relative overflow-hidden p-5 sm:p-6 ${accent ? 'bg-ink text-white' : ''}`}>
      {accent && (
        <span className="absolute inset-x-0 top-0 h-1 bg-accent" aria-hidden="true" />
      )}
      <div
        className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${
          accent ? 'text-white/55' : 'text-mute'
        }`}
      >
        {label}
      </div>
      <div className={`stat-value mt-3 ${accent ? 'text-white' : ''}`}>{value}</div>
      {sub && (
        <div className={`mt-2 text-xs ${accent ? 'text-white/60' : 'text-mute'}`}>{sub}</div>
      )}
    </div>
  )
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
  className = '',
}: {
  items: { value: T; label: ReactNode; count?: number }[]
  value: T
  onChange: (value: T) => void
  label?: string
  className?: string
}) {
  return (
    <div role="tablist" aria-label={label} className={`tabs ${className}`}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={item.value === value}
          data-active={item.value === value}
          onClick={() => onChange(item.value)}
          className="tab"
        >
          {item.label}
          {item.count != null && item.count > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                item.value === value ? 'bg-white/20 text-white' : 'bg-paper text-mute'
              }`}
            >
              {item.count > 99 ? '99+' : item.count}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

export function Empty({
  title,
  hint,
  action,
  className = '',
}: {
  title: ReactNode
  hint?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-col items-start gap-2 rounded-xl border border-dashed border-line-strong bg-paper/50 px-5 py-8 ${className}`}>
      <p className="text-sm font-medium text-ink">{title}</p>
      {hint && <p className="max-w-md text-sm leading-relaxed text-mute">{hint}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}

export function InlineLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a
      href={to}
      className="group inline-flex items-center gap-1 text-sm font-medium text-ink underline decoration-line-strong decoration-1 underline-offset-4 transition-colors hover:decoration-ink"
    >
      {children}
      <ArrowRight
        size={14}
        strokeWidth={1.75}
        className="transition-transform group-hover:translate-x-0.5"
      />
    </a>
  )
}
