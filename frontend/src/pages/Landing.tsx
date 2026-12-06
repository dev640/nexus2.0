import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Check,
  GitBranch,
  Kanban,
  Layers,
  MessageSquare,
  PenTool,
  Rocket,
  Sparkles,
} from 'lucide-react'
import { Reveal } from '../components/marketing/Reveal'
import { MagneticButton } from '../components/ui/MagneticButton'
import { MarqueeBand } from '../components/ui/MarqueeBand'

const capabilities = [
  {
    icon: Kanban,
    label: 'Work in motion',
    title: 'A board that explains itself.',
    body: 'Projects, sprints, owners and blockers stay connected, so the next move is always visible.',
    tone: 'light',
  },
  {
    icon: BookOpen,
    label: 'Knowledge in context',
    title: 'Docs where decisions happen.',
    body: 'Keep specs, notes and runbooks beside the work they describe instead of scattered across tabs.',
    tone: 'accent',
  },
  {
    icon: Sparkles,
    label: 'Context on demand',
    title: 'Ask the workspace.',
    body: 'Nexus AI turns your permission-filtered projects, tasks and wiki into useful answers with sources.',
    tone: 'dark',
  },
  {
    icon: BarChart3,
    label: 'A better signal',
    title: 'Progress without the ceremony.',
    body: 'See sprint health, throughput and team load without exporting another spreadsheet.',
    tone: 'light',
  },
] as const

const flowItems = [
  {
    key: 'plan',
    label: 'Plan',
    title: 'Make the shape of the work clear.',
    body: 'Start with the outcome, break it into a useful backlog, then give the next sprint a deliberate edge.',
    icon: Layers,
    accent: 'var(--color-accent)',
    rows: [
      ['Project brief', 'Ready for review'],
      ['Backlog refinement', '12 items'],
      ['Sprint 08', 'In planning'],
    ],
  },
  {
    key: 'build',
    label: 'Build',
    title: 'Keep momentum visible to everyone.',
    body: 'One shared view for ownership, status and blockers makes async work easier to pick up and move forward.',
    icon: GitBranch,
    accent: '#b8a9ff',
    rows: [
      ['Design system', 'In progress'],
      ['API integration', 'In review'],
      ['QA checklist', 'Blocked'],
    ],
  },
  {
    key: 'ship',
    label: 'Ship',
    title: 'Turn the latest signal into action.',
    body: 'Ask what changed, what is at risk and what needs attention before the next handoff.',
    icon: Rocket,
    accent: '#8bd4c0',
    rows: [
      ['What changed recently?', 'Answered'],
      ['Two items need attention', 'Open'],
      ['Release notes', 'Draft'],
    ],
  },
] as const

const faqItems = [
  {
    question: 'What does Nexus bring together?',
    answer: 'Projects, tasks, sprints, boards, wiki pages, whiteboards, messages, analytics and Nexus AI live in one connected workspace.',
  },
  {
    question: 'How does Nexus AI use our workspace?',
    answer: 'It retrieves the most relevant permission-filtered Nexus content for each question, then answers with the sources behind it.',
  },
  {
    question: 'Can a team use Nexus asynchronously?',
    answer: 'Yes. Ownership, status, decisions and the latest project context stay visible so people can pick work up without another meeting.',
  },
  {
    question: 'What can I understand at a glance?',
    answer: 'The home view brings your focus, sprint health, inbox and workspace brief into one readable overview.',
  },
] as const

export function Landing() {
  const navigate = useNavigate()
  const [activeFlow, setActiveFlow] = useState<(typeof flowItems)[number]['key']>('plan')
  const active = flowItems.find((item) => item.key === activeFlow) ?? flowItems[0]

  return (
    <main className="landing-page min-h-screen overflow-hidden bg-paper text-ink">
      <SiteNav />

      <section className="landing-hero relative isolate overflow-hidden border-b border-line">
        <div aria-hidden className="landing-hero__grid pointer-events-none absolute inset-0 -z-10" />
        <div aria-hidden className="landing-orb landing-orb--accent pointer-events-none absolute -z-10" />
        <div aria-hidden className="landing-orb landing-orb--violet pointer-events-none absolute -z-10" />

        <div className="landing-container mx-auto max-w-7xl px-5 pb-14 pt-32 sm:px-8 sm:pb-20 sm:pt-40 lg:px-10">
          <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,0.84fr)_minmax(560px,1.16fr)] lg:gap-16">
            <div className="relative z-10 max-w-2xl">
              <Reveal>
                <div className="flex items-center gap-3 eyebrow">
                  <span className="landing-live-dot" aria-hidden />
                  One workspace for the work that matters
                </div>
              </Reveal>
              <Reveal delay={80}>
                <h1 className="landing-hero__title mt-7 font-display text-[clamp(3.7rem,8vw,7.8rem)] font-medium leading-[0.87] tracking-[-0.085em]">
                  Clarity for teams that <em>ship.</em>
                </h1>
              </Reveal>
              <Reveal delay={160}>
                <p className="landing-hero__lede mt-7 max-w-xl text-lg leading-relaxed text-mute sm:text-xl">
                  Nexus brings planning, building, documentation and intelligence into one calm operating system for your team.
                </p>
              </Reveal>
              <Reveal delay={240}>
                <div className="mt-9 flex flex-wrap items-center gap-3">
                  <MagneticButton
                    onClick={() => navigate('/login')}
                    className="btn-ink landing-cta landing-cta--primary px-5 py-3"
                  >
                    Start a workspace
                  </MagneticButton>
                  <a href="#system" className="landing-text-link px-2 py-3 text-sm font-medium">
                    Explore the system
                  </a>
                </div>
              </Reveal>
              <Reveal delay={300}>
                <div className="mt-12 grid max-w-lg grid-cols-2 gap-x-8 gap-y-4 border-t border-line pt-5 text-sm text-mute sm:grid-cols-4">
                  {['Plan', 'Build', 'Document', 'Learn'].map((item) => (
                    <div key={item} className="flex items-center gap-2">
                      <Check size={14} strokeWidth={1.8} className="text-ink" />
                      {item}
                    </div>
                  ))}
                </div>
              </Reveal>
            </div>

            <Reveal delay={140} className="relative">
              <WorkspacePreview />
              <div className="landing-float-card landing-float-card--pulse">
                <span className="eyebrow">Live project pulse</span>
                <strong>Everything is in view.</strong>
                <span className="landing-pulse-line"><i /><i /><i /><i /><i /><i /><i /></span>
              </div>
              <div className="landing-float-card landing-float-card--note">
                <span className="landing-float-card__icon"><MessageSquare size={14} /></span>
                <span>
                  <strong>Ask Nexus AI</strong>
                  <small>“What changed this week?”</small>
                </span>
              </div>
            </Reveal>
          </div>

          <Reveal delay={320}>
            <div className="landing-scroll-cue mt-16 hidden items-center gap-3 text-xs text-mute lg:flex">
              <span className="landing-scroll-cue__line" />
              Scroll to see the system
            </div>
          </Reveal>
        </div>
      </section>

      <div className="landing-marquee border-b border-line bg-ink py-4 text-white">
        <MarqueeBand
          items={['Plan with intent', 'Build with context', 'Document the decision', 'Ship with confidence']}
          durationSeconds={24}
          className="text-white/70"
        />
      </div>

      <section id="system" className="landing-section mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32 lg:px-10">
        <div className="grid gap-12 lg:grid-cols-[0.7fr_1.3fr] lg:gap-24">
          <Reveal>
            <p className="panel-title panel-title-accent">The system</p>
            <h2 className="landing-section-title mt-5 max-w-md font-display text-4xl font-medium leading-[0.95] tracking-[-0.06em] sm:text-6xl">
              Less hunting. More moving.
            </h2>
            <p className="mt-6 max-w-sm text-base leading-relaxed text-mute">
              Every part of the workspace is designed to make the next useful action easier to find.
            </p>
          </Reveal>

          <div className="grid gap-3 sm:grid-cols-2">
            {capabilities.map((item, index) => {
              const Icon = item.icon
              return (
                <Reveal key={item.title} delay={index * 70} className="h-full">
                  <article className={`landing-capability landing-capability--${item.tone} h-full`}>
                    <div className="flex items-start justify-between gap-4">
                      <span className="landing-capability__icon"><Icon size={20} strokeWidth={1.6} /></span>
                      <ArrowUpRight size={17} strokeWidth={1.5} className="landing-capability__arrow" />
                    </div>
                    <p className="mt-8 eyebrow">{item.label}</p>
                    <h3 className="mt-3 max-w-xs font-display text-2xl font-medium leading-tight tracking-[-0.04em]">
                      {item.title}
                    </h3>
                    <p className="mt-4 max-w-sm text-base leading-relaxed opacity-75">{item.body}</p>
                  </article>
                </Reveal>
              )
            })}
          </div>
        </div>
      </section>

      <section id="rhythm" className="border-y border-line bg-white">
        <div className="landing-section mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32 lg:px-10">
          <Reveal>
            <div className="flex flex-col justify-between gap-6 border-b border-line pb-8 sm:flex-row sm:items-end">
              <div>
                <p className="panel-title">A shared rhythm</p>
                <h2 className="landing-section-title mt-5 max-w-2xl font-display text-4xl font-medium leading-[0.94] tracking-[-0.06em] sm:text-6xl">
                  Your team should not need a tour guide.
                </h2>
              </div>
              <p className="max-w-xs text-base leading-relaxed text-mute">
                Move from intention to execution with a structure that stays readable as the work gets complex.
              </p>
            </div>
          </Reveal>

          <div className="mt-10 grid gap-8 lg:grid-cols-[0.72fr_1.28fr] lg:gap-16">
            <Reveal>
              <div className="grid gap-2" role="tablist" aria-label="Workspace rhythm">
                {flowItems.map((item) => {
                  const Icon = item.icon
                  const isActive = item.key === active.key
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveFlow(item.key)}
                      className={`landing-flow-tab ${isActive ? 'is-active' : ''}`}
                    >
                      <span className="landing-flow-tab__icon"><Icon size={18} strokeWidth={1.6} /></span>
                      <span>
                        <span className="landing-flow-tab__label">{item.label}</span>
                        <span className="landing-flow-tab__title">{item.title}</span>
                      </span>
                      <span className="landing-flow-tab__indicator" style={{ backgroundColor: item.accent }} />
                    </button>
                  )
                })}
              </div>
            </Reveal>

            <Reveal delay={120}>
              <div className="landing-rhythm-preview" key={active.key}>
                <div className="landing-rhythm-preview__header">
                  <div>
                    <span className="eyebrow">{active.label} workspace</span>
                    <h3 className="mt-3 max-w-md font-display text-3xl font-medium leading-tight tracking-[-0.05em] sm:text-4xl">
                      {active.title}
                    </h3>
                  </div>
                  <span className="landing-rhythm-preview__status" style={{ backgroundColor: active.accent }} />
                </div>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-white/65">{active.body}</p>
                <div className="landing-rhythm-preview__rows mt-10">
                  {active.rows.map(([label, status]) => (
                    <div key={label} className="landing-rhythm-row">
                      <span>{label}</span>
                      <span className="landing-rhythm-row__status">{status}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-9 flex items-center justify-between border-t border-white/15 pt-5 text-xs text-white/45">
                  <span>Illustrative workspace preview</span>
                  <Activity size={15} strokeWidth={1.5} />
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section id="workspace" className="landing-section mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32 lg:px-10">
        <Reveal>
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <p className="panel-title panel-title-accent">Inside the workspace</p>
              <h2 className="landing-section-title mt-5 max-w-3xl font-display text-4xl font-medium leading-[0.94] tracking-[-0.06em] sm:text-6xl">
                Advanced where it helps. Quiet everywhere else.
              </h2>
            </div>
            <Link to="/login" className="landing-text-link whitespace-nowrap pb-1 text-sm font-medium">
              Open the preview
            </Link>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-3 lg:grid-cols-[1.08fr_0.92fr]">
          <Reveal className="h-full">
            <div className="landing-feature-board h-full">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="eyebrow">Project clarity</p>
                  <h3 className="mt-3 max-w-sm font-display text-3xl font-medium leading-tight tracking-[-0.05em] sm:text-4xl">
                    The important signal, without the noise.
                  </h3>
                </div>
                <span className="landing-feature-board__badge">Live</span>
              </div>
              <div className="landing-board-grid mt-12">
                {['Backlog', 'In progress', 'In review', 'Done'].map((column, columnIndex) => (
                  <div key={column} className="landing-board-column">
                    <div className="flex items-center justify-between gap-2">
                      <span className="eyebrow">{column}</span>
                      <span className="text-xs text-mute">{columnIndex + 1}</span>
                    </div>
                    <div className="mt-4 grid gap-2">
                      {[0, 1].map((card) => (
                        <div key={card} className={`landing-board-card ${columnIndex === 2 && card === 1 ? 'landing-board-card--highlight' : ''}`}>
                          <span className="landing-board-card__dot" />
                          <span>{columnIndex === 2 && card === 1 ? 'Review release notes' : ['Define scope', 'Map dependencies', 'Share context', 'Ship update'][columnIndex]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <Reveal delay={80} className="h-full">
              <div className="landing-feature-mini landing-feature-mini--dark h-full">
                <div className="flex items-center justify-between">
                  <span className="landing-feature-mini__icon"><PenTool size={18} strokeWidth={1.6} /></span>
                  <span className="eyebrow text-white/55">Nexus AI</span>
                </div>
                <h3 className="mt-12 max-w-sm font-display text-2xl font-medium leading-tight tracking-[-0.04em]">
                  The answer should come with its context.
                </h3>
                <p className="mt-3 max-w-sm text-base leading-relaxed text-white/60">
                  Search less. Ask better questions. Keep the source close to the decision.
                </p>
              </div>
            </Reveal>
            <Reveal delay={160} className="h-full">
              <div className="landing-feature-mini landing-feature-mini--accent h-full">
                <div className="flex items-center justify-between">
                  <span className="landing-feature-mini__icon"><BarChart3 size={18} strokeWidth={1.6} /></span>
                  <span className="eyebrow">Signal, not theater</span>
                </div>
                <h3 className="mt-12 max-w-sm font-display text-2xl font-medium leading-tight tracking-[-0.04em]">
                  Progress you can explain in one sentence.
                </h3>
                <div className="mt-7 flex items-end gap-1.5" aria-hidden>
                  {[24, 42, 35, 61, 52, 76, 68].map((height, index) => (
                    <span key={index} className="landing-bar" style={{ height: `${height}%` }} />
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section id="questions" className="border-y border-line bg-white">
        <div className="landing-section mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32 lg:px-10">
          <div className="grid gap-12 lg:grid-cols-[0.7fr_1.3fr] lg:gap-24">
            <Reveal>
              <p className="panel-title">Questions</p>
              <h2 className="landing-section-title mt-5 max-w-sm font-display text-4xl font-medium leading-[0.95] tracking-[-0.06em] sm:text-6xl">
                The short version.
              </h2>
              <p className="mt-6 max-w-sm text-base leading-relaxed text-mute">
                A clear workspace should be easy to explain before anyone signs in.
              </p>
            </Reveal>
            <Reveal delay={100}>
              <div className="landing-faq-list">
                {faqItems.map((item) => (
                  <details key={item.question} className="landing-faq">
                    <summary>
                      <span>{item.question}</span>
                      <span className="landing-faq__plus" aria-hidden>+</span>
                    </summary>
                    <p>{item.answer}</p>
                  </details>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="landing-cta-section border-y border-line bg-accent">
        <div className="landing-section mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
          <Reveal>
            <div className="grid items-end gap-10 lg:grid-cols-[1fr_auto]">
              <div>
                <p className="panel-title">A better default</p>
                <h2 className="landing-section-title mt-5 max-w-3xl font-display text-5xl font-medium leading-[0.9] tracking-[-0.08em] sm:text-7xl">
                  Make the work easier to see.
                </h2>
              </div>
              <div className="max-w-xs lg:pb-1">
                <p className="text-base leading-relaxed text-ink/70">
                  Bring your team into one clear, connected workspace and let the structure do more of the remembering.
                </p>
                <MagneticButton onClick={() => navigate('/login')} className="btn-ink landing-cta mt-6 px-5 py-3">
                  Get started
                </MagneticButton>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <SiteFooter />
    </main>
  )
}

function SiteNav() {
  return (
    <header className="landing-nav fixed inset-x-0 top-0 z-50 px-4 sm:px-6">
      <div className="landing-nav__inner mx-auto mt-4 flex h-[4.25rem] max-w-7xl items-center justify-between rounded-full border border-line/80 bg-paper/85 px-4 shadow-panel backdrop-blur-xl sm:px-6">
        <Link to="/" className="flex items-center" aria-label="Nexus home">
          <img src="/logo-wordmark.png" alt="Nexus" className="h-6 w-auto" />
        </Link>
        <nav className="hidden items-center gap-8 text-sm text-ink/65 md:flex" aria-label="Main navigation">
          <a href="#system" className="landing-nav__link">The system</a>
          <a href="#rhythm" className="landing-nav__link">How it works</a>
          <a href="#workspace" className="landing-nav__link">Workspace</a>
        </nav>
        <div className="flex items-center gap-2">
          <Link to="/login" className="hidden px-3 py-2 text-sm font-medium text-ink/65 transition-colors hover:text-ink sm:block">
            Log in
          </Link>
          <Link to="/login" className="landing-nav__cta px-4 py-2.5 text-sm font-medium">
            Get started
          </Link>
        </div>
      </div>
    </header>
  )
}

function WorkspacePreview() {
  return (
    <div className="landing-workspace-wrap">
      <div className="landing-workspace-shadow" aria-hidden />
      <div className="landing-workspace">
        <div className="landing-workspace__chrome">
          <span className="landing-window-dot" />
          <span className="landing-window-dot" />
          <span className="landing-window-dot" />
          <span className="ml-3 text-[11px] text-mute">nexus / workspace</span>
          <span className="ml-auto landing-window-pill">Preview</span>
        </div>
        <div className="grid min-h-[25rem] grid-cols-1 sm:min-h-[30rem] sm:grid-cols-[12rem_1fr]">
          <aside className="landing-workspace__sidebar hidden sm:block">
            <div className="flex items-center gap-2 border-b border-line/70 px-4 py-5">
              <span className="landing-mark">N</span>
              <span className="font-display text-sm font-medium tracking-[-0.04em]">nexus</span>
            </div>
            <div className="grid gap-1 p-3">
              {['Overview', 'My work', 'Projects', 'Sprints', 'Wiki', 'Nexus AI'].map((item, index) => (
                <span key={item} className={`landing-workspace__nav ${index === 0 ? 'is-active' : ''}`}>
                  <span className="landing-nav-dot" />
                  {item}
                </span>
              ))}
            </div>
            <div className="mt-auto p-3">
              <div className="landing-workspace__sidebar-note">
                <span className="eyebrow">Workspace health</span>
                <strong>Clear</strong>
                <span className="text-xs text-mute">No blockers detected</span>
              </div>
            </div>
          </aside>
          <div className="landing-workspace__main p-4 sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="eyebrow">Overview / Monday</span>
                <h3 className="mt-2 font-display text-2xl font-medium leading-none tracking-[-0.055em] sm:text-4xl">Good morning, team.</h3>
              </div>
              <span className="landing-avatar">D</span>
            </div>
            <div className="mt-7 grid gap-3 sm:grid-cols-3">
              {[
                ['Active sprint', 'Sprint 08', '62% on track'],
                ['Open work', '18 items', '4 need attention'],
                ['Team pulse', 'Steady', 'Updated 2m ago'],
              ].map(([label, value, meta], index) => (
                <div key={label} className={`landing-workspace-stat ${index === 0 ? 'landing-workspace-stat--accent' : ''}`}>
                  <span className="eyebrow">{label}</span>
                  <strong>{value}</strong>
                  <small>{meta}</small>
                </div>
              ))}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-[1.15fr_0.85fr]">
              <div className="landing-workspace-panel">
                <div className="flex items-center justify-between gap-2">
                  <span className="eyebrow">Today&apos;s focus</span>
                  <span className="landing-panel-action">View all</span>
                </div>
                <div className="mt-5 grid gap-2.5">
                  {[
                    ['Finalize onboarding flow', 'In progress'],
                    ['Review API handoff', 'In review'],
                    ['Update the release brief', 'Queued'],
                  ].map(([title, status]) => (
                    <div key={title} className="landing-workspace-task">
                      <span className="landing-task-check"><Check size={11} strokeWidth={2} /></span>
                      <span className="min-w-0 flex-1 truncate text-xs font-medium">{title}</span>
                      <span className="hidden text-[10px] text-mute sm:block">{status}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="landing-workspace-panel landing-workspace-panel--dark">
                <div className="flex items-center justify-between gap-2">
                  <span className="eyebrow text-white/55">Sprint health</span>
                  <Activity size={14} strokeWidth={1.5} className="text-white/55" />
                </div>
                <strong className="mt-8 block font-display text-3xl font-medium tracking-[-0.06em]">On track</strong>
                <div className="mt-6 h-1.5 rounded-full bg-white/15"><span className="block h-full w-[62%] rounded-full bg-accent" /></div>
                <div className="mt-3 flex justify-between text-[10px] text-white/55"><span>8 pts complete</span><span>13 remaining</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function SiteFooter() {
  return (
    <footer className="border-t border-line bg-paper">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-10">
        <div className="flex flex-col justify-between gap-10 sm:flex-row sm:items-start">
          <div className="max-w-xs">
            <img src="/logo-wordmark.png" alt="Nexus" className="h-6 w-auto" />
            <p className="mt-4 text-base leading-relaxed text-mute">
              One intelligent workspace for planning, building, documenting and shipping software.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-14 gap-y-8 text-sm">
            <div>
              <p className="eyebrow">Explore</p>
              <div className="mt-4 grid gap-3 text-ink/70">
                <a href="#system" className="landing-footer-link">The system</a>
                <a href="#rhythm" className="landing-footer-link">How it works</a>
                <a href="#workspace" className="landing-footer-link">Workspace</a>
                <a href="#questions" className="landing-footer-link">Questions</a>
              </div>
            </div>
            <div>
              <p className="eyebrow">Account</p>
              <div className="mt-4 grid gap-3 text-ink/70">
                <Link to="/login" className="landing-footer-link">Sign in</Link>
                <Link to="/privacy" className="landing-footer-link">Privacy</Link>
                <Link to="/terms" className="landing-footer-link">Terms</Link>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-14 flex flex-col gap-3 border-t border-line pt-6 text-xs text-mute sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} Nexus. All rights reserved.</span>
          <span>Made for teams who care about the work.</span>
        </div>
      </div>
    </footer>
  )
}
