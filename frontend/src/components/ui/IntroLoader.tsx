import { useEffect, useRef, useState } from 'react'

type IntroLoaderProps = {
  /** Keep the intro open while the app resolves its stored session. */
  visible?: boolean
  /** Used by Suspense fallbacks that should complete on their own. */
  autoExit?: boolean
  message?: string
}

const EXIT_DURATION = 650

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * A small brand moment shared by the initial bootstrap and lazy route loads.
 * The progress is deliberately cosmetic: authentication state remains the
 * source of truth, while the loader gives that work a calm, legible surface.
 */
export function IntroLoader({
  visible = true,
  autoExit = false,
  message = 'One intelligent workspace.',
}: IntroLoaderProps) {
  const [progress, setProgress] = useState(0)
  const [isExiting, setIsExiting] = useState(false)
  const [isMounted, setIsMounted] = useState(true)
  const progressRef = useRef(0)

  useEffect(() => {
    if (prefersReducedMotion()) return

    const target = visible && !autoExit ? 88 : 100
    const duration = visible && !autoExit ? 1500 : autoExit ? 720 : 420
    const startedAt = performance.now()
    let frame = 0
    let exitTimer: number | undefined

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startedAt) / duration)
      const eased = 1 - Math.pow(1 - elapsed, 3)
      const next = progressRef.current + (target - progressRef.current) * eased
      progressRef.current = Math.min(target, next)
      setProgress(Math.round(progressRef.current))

      if (elapsed < 1) {
        frame = requestAnimationFrame(tick)
        return
      }

      if (target === 100) {
        setIsExiting(true)
        exitTimer = window.setTimeout(() => setIsMounted(false), EXIT_DURATION)
      }
    }

    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      if (exitTimer !== undefined) window.clearTimeout(exitTimer)
    }
  }, [autoExit, visible])

  // An intro should never add motion for people who have asked the OS to
  // reduce it. The application still renders normally underneath.
  if (prefersReducedMotion() || !isMounted) return null

  return (
    <div
      className={`nexus-intro${isExiting ? ' is-exiting' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Loading Nexus"
    >
      <div className="nexus-intro__panel">
        <div className="nexus-intro__brand" aria-label="Nexus">
          <span>NEXUS</span>
          <i>/</i>
          <small>WORKSPACE</small>
        </div>

        <div className="nexus-intro__index" aria-hidden="true">
          [ 0.0 ] / BOOT SEQUENCE
        </div>

        <div className="nexus-intro__wordmark" aria-hidden="true">
          {['N', 'E', 'X', 'U', 'S'].map((letter, index) => (
            <span key={letter} style={{ animationDelay: `${index * 70}ms` }}>
              {letter}
            </span>
          ))}
        </div>

        <div className="nexus-intro__message">
          <span>01 / INITIALIZING</span>
          <strong>{message}</strong>
        </div>

        <div className="nexus-intro__counter" aria-label={`${progress}% loaded`}>
          <span className="nexus-intro__value">{String(progress).padStart(2, '0')}</span>
          <span className="nexus-intro__percent">%</span>
        </div>

        <div className="nexus-intro__track" aria-hidden="true">
          <div className="nexus-intro__fill" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </div>
  )
}
