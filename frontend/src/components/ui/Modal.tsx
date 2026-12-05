import type { ReactNode } from 'react'
import { X } from 'lucide-react'

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  if (!open) return null

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="panel max-h-[90vh] w-full max-w-md overflow-y-auto p-6 shadow-pop"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="font-display text-2xl font-medium tracking-tight text-ink">{title}</h2>
          <button
            onClick={onClose}
            className="rounded-lg border border-line p-1.5 text-mute transition-colors hover:text-ink"
            aria-label="Close"
          >
            <X size={14} strokeWidth={2} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
