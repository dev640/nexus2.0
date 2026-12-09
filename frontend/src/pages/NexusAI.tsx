import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUpRight, Check, Copy, Plus, RefreshCw, Sparkles, Trash2, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  apiAiKnowledgeStatus,
  apiAiReindex,
  apiDeleteAiConversation,
  apiGetAiConversation,
  apiGetAnalyticsOverview,
  apiErrorMessage,
  apiListAiConversations,
  streamAiAsk,
  streamAiRegenerate,
  type AiConversation,
  type AiKnowledgeStatus,
  type AiMessage,
  type AiSource,
  type AiStreamHandlers,
  type ApiAnalyticsOverview,
} from '../lib/api'
import { Markdown } from '../components/ai/Markdown'
import { parseId } from '../store/ids'
import { useAppStore } from '../store/useAppStore'

const sourceTypeLabel: Record<string, string> = {
  WIKI_PAGE: 'Wiki page',
  PROJECT: 'Project',
  TASK: 'Task',
  SPRINT: 'Sprint',
  WHITEBOARD_NOTE: 'Whiteboard note',
}

const suggestedPrompts = [
  'Summarize my project documents.',
  'What information do we have about Project Alpha?',
  'What changed recently?',
  'Which tasks are urgent right now?',
]

function sourceLabel(source: AiSource): string {
  return sourceTypeLabel[source.type] ?? source.type
}

function sourcePath(source: AiSource): string | null {
  switch (source.type) {
    case 'WIKI_PAGE': return `/wiki?page=${source.sourceId}`
    case 'PROJECT': return `/projects?project=${source.sourceId}`
    case 'TASK': return `/board?task=${source.sourceId}`
    case 'SPRINT': return `/sprints?sprint=${source.sourceId}`
    case 'WHITEBOARD_NOTE': return `/whiteboard?note=${source.sourceId}`
    default: return null
  }
}

function SourceList({ sources }: { sources: AiSource[] }) {
  return (
    <div className="border-t border-line/70 px-3 py-2">
      <div className="mb-1.5 text-[10px] font-medium uppercase tracking-widest text-mute">Sources</div>
      <ol className="flex flex-wrap gap-1.5">
        {sources.map((source, sourceIndex) => {
          const path = sourcePath(source)
          const label = `[${sourceIndex + 1}] ${sourceLabel(source)}: ${source.title}`
          return (
            <li key={`${source.type}-${source.sourceId}`}>
              {path ? (
                <Link
                  to={path}
                  className="nexus-ai-source"
                  title={source.updatedAt ? `Updated ${source.updatedAt}` : `Open ${source.title}`}
                  aria-label={`Open source ${sourceIndex + 1}: ${sourceLabel(source)}, ${source.title}`}
                >
                  <span className="truncate">{label}</span>
                  <ArrowUpRight size={11} aria-hidden="true" />
                </Link>
              ) : (
                <span className="nexus-ai-source" title={source.updatedAt ?? undefined}>{label}</span>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/**
 * Nexus AI: a RAG assistant over the workspace knowledge index. Questions
 * stream over SSE from the backend, which retrieves only permission-relevant
 * Nexus context and calls OpenAI entirely server-side.
 */
export function NexusAI() {
  const [status, setStatus] = useState<AiKnowledgeStatus | null>(null)
  const [conversations, setConversations] = useState<AiConversation[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<AiMessage[]>([])
  const [input, setInput] = useState('')
  const [projectScope, setProjectScope] = useState('')
  const [busy, setBusy] = useState(false)
  const [streamText, setStreamText] = useState<string | null>(null)
  const [streamSources, setStreamSources] = useState<AiSource[]>([])
  const [error, setError] = useState('')
  const [reindexing, setReindexing] = useState(false)
  const [reindexNote, setReindexNote] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [analytics, setAnalytics] = useState<ApiAnalyticsOverview | null>(null)
  const [showJumpToLatest, setShowJumpToLatest] = useState(false)

  // Index maintenance is a company-scoped admin action: the endpoint refuses
  // every other role, so the button is only offered where it can succeed.
  const currentUser = useAppStore((s) => s.currentUser)
  const isAdmin = currentUser?.role === 'ADMIN'
  const projects = useAppStore((s) => s.projects)

  const scrollRef = useRef<HTMLDivElement>(null)
  const shouldFollowLatestRef = useRef(true)
  const nextId = useRef(1)

  // ---------- loading ----------

  const refreshConversations = useCallback(() => {
    apiListAiConversations()
      .then(setConversations)
      .catch(() => {
        /* history is non-critical */
      })
  }, [])

  useEffect(() => {
    apiAiKnowledgeStatus()
      .then(setStatus)
      .catch((err) => setError(apiErrorMessage(err, 'Could not load AI status')))
    refreshConversations()
  }, [refreshConversations])

  useEffect(() => {
    let current = true
    apiGetAnalyticsOverview(projectScope ? parseId(projectScope) : undefined)
      .then((overview) => {
        if (current) setAnalytics(overview)
      })
      .catch(() => {
        /* keep the existing pulse while the scoped request is unavailable */
      })
    return () => {
      current = false
    }
  }, [projectScope])

  useEffect(() => {
    const transcript = scrollRef.current
    if (!transcript) return

    if (!shouldFollowLatestRef.current) {
      setShowJumpToLatest(true)
      return
    }

    transcript.scrollTop = transcript.scrollHeight
    setShowJumpToLatest(false)
  }, [messages, streamText, streamSources])

  function handleMessagesScroll() {
    const transcript = scrollRef.current
    if (!transcript) return

    const atLatest = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 72
    shouldFollowLatestRef.current = atLatest
    if (atLatest) setShowJumpToLatest(false)
  }

  function jumpToLatest() {
    const transcript = scrollRef.current
    if (!transcript) return

    shouldFollowLatestRef.current = true
    setShowJumpToLatest(false)
    transcript.scrollTo({ top: transcript.scrollHeight, behavior: 'smooth' })
  }

  // ---------- actions ----------

  async function openConversation(id: string) {
    if (busy) return
    setError('')
    try {
      const detail = await apiGetAiConversation(id)
      shouldFollowLatestRef.current = true
      setShowJumpToLatest(false)
      setActiveId(id)
      setMessages(detail.messages)
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not open that conversation'))
    }
  }

  /**
   * Rebuilds this company's knowledge index.
   *
   * Records created before indexing existed (or whose changes predate a
   * deployment) leave the index empty, and retrieval can then cite nothing. The
   * server reconciles every source record and re-embeds it, so this is the one
   * action that makes answers grounded in existing data.
   */
  async function rebuildIndex() {
    if (reindexing || busy) return
    setReindexing(true)
    setReindexNote('')
    setError('')
    try {
      const result = await apiAiReindex(true)
      setReindexNote(
        `Indexed ${result.reindexed} of ${result.sources} sources · ${result.vectors} vectors`,
      )
      setStatus(await apiAiKnowledgeStatus())
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not rebuild the knowledge index'))
    } finally {
      setReindexing(false)
    }
  }

  function newChat() {
    if (busy) return
    shouldFollowLatestRef.current = true
    setShowJumpToLatest(false)
    setActiveId(null)
    setMessages([])
    setError('')
    setStreamText(null)
    setStreamSources([])
  }

  async function deleteConversation(id: string) {    try {
      await apiDeleteAiConversation(id)
      if (activeId === id) newChat()
      refreshConversations()
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete the conversation'))
    }
  }

  function copyMessage(message: AiMessage) {
    void navigator.clipboard.writeText(message.content).then(() => {
      setCopiedId(message.id)
      window.setTimeout(() => setCopiedId(null), 1500)
    })
  }

  /** Shared streaming loop for a fresh question and for regeneration. */
  async function runStream(
    start: (handlers: AiStreamHandlers) => Promise<void>,
    priorMessages: AiMessage[],
  ) {
    setBusy(true)
    setError('')
    setStreamText(null)
    setStreamSources([])

    let sources: AiSource[] = []
    let acc = ''
    let committed = false
    let failed = false

    const finish = (mode: string, model: string) => {
      const assistant: AiMessage = {
        id: `local-${nextId.current++}`,
        role: 'ASSISTANT',
        content: acc,
        sources,
        mode,
        model: model || null,
        createdAt: new Date().toISOString(),
      }
      committed = true
      setMessages([...priorMessages, assistant])
      setStreamText(null)
    }

    const handlers: AiStreamHandlers = {
      onMeta: (meta) => {
        sources = meta.sources
        setStreamSources(meta.sources)
        if (!activeId) {
          setActiveId(meta.conversationId)
          refreshConversations()
        }
      },
      onDelta: (text) => {
        acc += text
        setStreamText(acc)
      },
      onDone: (done) => finish(done.mode, done.model),
      onError: (message) => {
        failed = true
        setError(message)
      },
    }

    try {
      await start(handlers)
    } catch (err) {
      failed = true
      setError(apiErrorMessage(err, 'The AI request failed. Please try again.'))
    } finally {
      setBusy(false)
      setStreamText(null)
      if (!committed && !failed && acc) {
        // Stream ended without a terminal event; keep what arrived.
        finish('openai', '')
      }
      refreshConversations()
    }
  }

  async function send(question: string) {
    const q = question.trim()
    if (!q || busy) return

    const userMessage: AiMessage = {
      id: `local-${nextId.current++}`,
      role: 'USER',
      content: q,
      sources: [],
      mode: null,
      model: null,
      createdAt: new Date().toISOString(),
    }
    const prior = [...messages, userMessage]
    setMessages(prior)
    setInput('')

    await runStream(
      (handlers) => streamAiAsk({
        question: q,
        conversationId: activeId,
        projectId: projectScope ? parseId(projectScope) : null,
      }, handlers),
      prior,
    )
  }

  async function regenerate() {
    if (busy || !activeId) return
    const last = messages[messages.length - 1]
    const prior = last?.role === 'ASSISTANT' ? messages.slice(0, -1) : messages
    if (prior.length === 0) return

    // The backend drops the stale assistant reply and re-answers the last question.
    setMessages(prior)
    await runStream(
      (handlers) => streamAiRegenerate(activeId, projectScope ? parseId(projectScope) : null, handlers),
      prior,
    )
  }

  // ---------- derived ----------

  const lastMessage = messages[messages.length - 1]
  const canRegenerate =
    !busy && Boolean(activeId) && lastMessage?.role === 'ASSISTANT' && messages.length > 0
  const risks = analytics?.risks ?? []
  const teamLoad = analytics?.teamLoad ?? []
  const latestSprint = analytics?.velocity.perSprint[analytics.velocity.perSprint.length - 1]
  const isLastIndex = messages.length - 1
  const scopedProject = projects.find((project) => project.id === projectScope)
  const prompts = scopedProject
    ? [
        `Summarize ${scopedProject.name} and its current status.`,
        `What are the highest-risk open tasks in ${scopedProject.name}?`,
        `What changed recently in ${scopedProject.name}?`,
        'Which project documents should I read first?',
      ]
    : suggestedPrompts

  return (
    <div className="page nexus-ai-page">
      <div className="nexus-ai-kicker mb-2 flex flex-wrap items-center gap-3 eyebrow">
        <span>Intelligence</span>
        {status && (
          <span
            className={`rounded-full border px-2 py-0.5 normal-case tracking-normal ${
              status.configured
                ? 'border-accent bg-accent/20 text-ink'
                : 'border-line bg-paper text-mute'
            }`}
          >
            {status.configured ? `AI · ${status.model}` : 'Context mode'}
          </span>
        )}
        {status && (
          <span className="normal-case tracking-normal text-mute">
            {status.indexedChunks} indexed chunks · {status.vectorsLoaded} vectors
          </span>
        )}
        {isAdmin && (
          <button
            type="button"
            onClick={() => void rebuildIndex()}
            disabled={reindexing || busy}
            title="Re-index this company's projects, tasks, sprints, wiki pages and notes"
            className="flex items-center gap-1 rounded-full border border-line px-2 py-0.5 normal-case tracking-normal text-mute hover:text-ink disabled:opacity-50"
          >
            <RefreshCw size={11} className={reindexing ? 'animate-spin' : undefined} />
            {reindexing ? 'Indexing…' : 'Rebuild index'}
          </button>
        )}
        {reindexNote && (
          <span className="normal-case tracking-normal text-mute">{reindexNote}</span>
        )}
      </div>
      <h1 className="page-title nexus-ai-title text-[2.35rem] sm:text-5xl lg:text-[3.5rem]">
        Nexus AI
      </h1>
      <p className="nexus-ai-lede mt-2 max-w-2xl text-sm text-mute">
        Ask anything about your workspace. Answers are grounded in your permission-filtered Nexus
        knowledge — every project, sprint, task, wiki page and note in your company — together with
        live totals, and generated server-side.
      </p>

      {error && (
        <div className="nexus-ai-error mt-4 flex items-start justify-between gap-3 rounded-2xl border border-danger/40 bg-danger/5 p-3 text-sm text-danger">
          <span>{error}</span>
          <button onClick={() => setError('')} aria-label="Dismiss error">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="nexus-ai-layout">
        {/* Conversations */}
        <div className="nexus-ai-history panel">
          <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
            <span className="panel-title flex items-center gap-2">
              Chats
              <span className="nexus-ai-history__count" aria-label={`${conversations.length} conversations`}>
                {conversations.length}
              </span>
            </span>
            <button
              onClick={newChat}
              disabled={busy}
              className="btn-quiet btn-sm"
            >
              <Plus size={12} /> New
            </button>
          </div>
          <div
            className="nexus-ai-history__list flex flex-col overflow-y-auto p-2"
            role="region"
            aria-label="Chat history"
            tabIndex={0}
          >
            {conversations.length === 0 && (
              <p className="px-1 py-2 text-xs text-mute">No conversations yet.</p>
            )}
            {conversations.map((conversation) => (
              <div key={conversation.id} className="group flex items-center gap-1">
                <button
                  onClick={() => void openConversation(conversation.id)}
                  className={`min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left text-xs ${
                    conversation.id === activeId
                      ? 'bg-ink text-white'
                      : 'text-ink hover:bg-paper'
                  }`}
                  title={conversation.title}
                >
                  {conversation.title}
                </button>
                <button
                  onClick={() => void deleteConversation(conversation.id)}
                  className="shrink-0 rounded-md p-1 text-mute opacity-0 transition hover:text-danger group-hover:opacity-100"
                  aria-label={`Delete ${conversation.title}`}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Chat */}
        <div className="nexus-ai-chat panel">
          <div className="nexus-ai-transcript">
            <div
              ref={scrollRef}
              onScroll={handleMessagesScroll}
              className={`nexus-ai-messages flex flex-col gap-3 overflow-y-auto ${
                messages.length === 0 && streamText === null ? 'nexus-ai-messages--empty' : ''
              }`}
            >
            {messages.length === 0 && !streamText && (
              <div className="nexus-ai-welcome mr-auto max-w-[85%] rounded-2xl border border-ink/10 bg-ink px-4 py-3 text-sm leading-relaxed text-white shadow-lift">
                <div className="mb-1 flex items-center gap-1.5 font-medium">
                  <Sparkles size={14} /> Ask your Nexus workspace anything
                </div>
                I retrieve only the most relevant, authorized Nexus content for each question —
                then answer with sources.
              </div>
            )}
            {status?.indexedChunks === 0 && messages.length === 0 && streamText === null && (
              <div className="nexus-ai-index-empty" role="status">
                <strong>No knowledge has been indexed yet.</strong>
                <span>{isAdmin
                  ? 'Rebuild the index above to prepare workspace records for grounded answers.'
                  : 'Ask a workspace admin to rebuild the AI index before asking about company records.'}</span>
              </div>
            )}

            {messages.map((message, index) =>
              message.role === 'USER' ? (
                <div
                  key={message.id}
                  className="max-w-[85%] self-end rounded-2xl bg-ink px-4 py-2.5 text-sm leading-relaxed text-white shadow-lift"
                >
                  {message.content}
                </div>
              ) : (
                <div
                  key={message.id}
                  className="mr-auto w-full max-w-[92%] overflow-hidden rounded-2xl border border-accent/50 bg-accent/10"
                >
                  <div className="px-4 py-3">
                    <Markdown>{message.content}</Markdown>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-line/70 px-3 py-2 text-[11px] text-mute">
                    <span>
                      {message.mode === 'openai' || message.mode === 'generated'
                        ? `Nexus AI · ${message.model ?? 'AI'}`
                        : message.mode === 'action'
                          ? 'Action completed'
                          : 'Context-only answer'}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => copyMessage(message)}
                        className="flex items-center gap-1 hover:text-ink"
                      >
                        {copiedId === message.id ? <Check size={12} /> : <Copy size={12} />}
                        {copiedId === message.id ? 'Copied' : 'Copy'}
                      </button>
                      {index === isLastIndex && canRegenerate && (
                        <button
                          onClick={() => void regenerate()}
                          className="flex items-center gap-1 hover:text-ink"
                        >
                          <RefreshCw size={12} /> Regenerate
                        </button>
                      )}
                    </div>
                  </div>
                  {message.sources.length > 0 && <SourceList sources={message.sources} />}
                </div>
              ),
            )}

            {streamText !== null && (
              <div className="mr-auto w-full max-w-[92%] overflow-hidden rounded-2xl border border-accent/50 bg-accent/10">
                <div className="px-4 py-3">
                  <Markdown>{streamText}</Markdown>
                </div>
                {streamSources.length > 0 && <SourceList sources={streamSources} />}
              </div>
            )}

            {busy && streamText === null && (
              <div className="mr-auto rounded-2xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm text-mute">
                Searching your Nexus knowledge…
              </div>
            )}
            </div>
            {showJumpToLatest && (
              <button
                type="button"
                className="nexus-ai-jump-latest"
                onClick={jumpToLatest}
                aria-label="Jump to the latest message"
              >
                <ArrowDown size={14} aria-hidden="true" />
                Latest message
              </button>
            )}
          </div>

          <div className="nexus-ai-composer border-t border-line p-4">
            <div className="nexus-ai-scope">
              <label htmlFor="nexus-ai-project-scope">Answer from</label>
              <select
                id="nexus-ai-project-scope"
                value={projectScope}
                onChange={(event) => setProjectScope(event.target.value)}
                disabled={busy}
              >
                <option value="">Entire workspace</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </select>
              <p>{scopedProject
                ? `Search, live figures, and the workspace pulse are limited to ${scopedProject.name}. Admin actions are disabled in project scope.`
                : 'Search permission-filtered sources and view live figures for the entire workspace.'}</p>
            </div>
            <div className="nexus-ai-prompts">
              {prompts.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => void send(prompt)}
                  disabled={busy}
                  className="nexus-ai-prompt border border-line bg-paper text-xs text-mute transition-colors hover:border-line-strong hover:bg-white disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void send(input)
              }}
              className="nexus-ai-form"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about projects, documents, tasks, what changed..."
                maxLength={2000}
                className="nexus-ai-input field"
              />
              <button
                type="submit"
                disabled={busy || input.trim().length === 0}
                className="shrink-0 btn-ink disabled:opacity-60"
              >
                {busy ? 'Working…' : 'Send'}
              </button>
            </form>
            {isAdmin && (
              <details className="nexus-ai-admin-help">
                <summary>Admin command examples</summary>
                <p className="mt-1">
                  “Create a project called Website Revamp”, “Create a sprint for it from Monday”,
                  “Add a task to it for Devendra”, “Create a wiki page …”, “Move task 12 to DONE”,
                  “Assign task 12 to Devendra”.
                </p>
              </details>
            )}
            <p className="nexus-ai-mode-note">
              {status?.configured
                ? `Answers are generated by ${status.model} using permission-filtered Nexus context retrieved for you.`
                : 'No OPENAI_API_KEY configured yet — answers summarize the retrieved Nexus context directly. Set it server-side to enable generated answers.'}
            </p>
          </div>
        </div>

        {/* Workspace pulse (the same side panels as the Home overview) */}
        <div className="nexus-ai-pulse">
          <div className="nexus-ai-pulse-card panel">
            <h2 className="mb-3 panel-title">
              Detected Risks
            </h2>
            {risks.length === 0 ? (
              <p className="text-sm text-mute">No risks detected.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {risks.slice(0, 5).map((risk) => (
                  <div key={risk.taskId} className="text-sm">
                    <div className="font-medium text-ink">{risk.title}</div>
                    <div className="text-xs text-mute">{risk.reason}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="nexus-ai-pulse-card nexus-ai-pulse-card--dark panel">
            <h2 className="mb-3 panel-title">
              Sprint Progress
            </h2>
            {!latestSprint ? (
              <p className="nexus-ai-sprint-meta text-sm">No sprint data yet.</p>
            ) : (
              <div className="text-sm">
                <div className="font-medium text-ink">Sprint {latestSprint.number}</div>
                <div className="nexus-ai-sprint-meta mt-1 text-xs">{latestSprint.goal}</div>
                <div className="mt-3 h-2 w-full rounded-full bg-line">
                  <div
                    className="h-2 rounded-full bg-info"
                    style={{
                      width: `${
                        latestSprint.committedPoints > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (latestSprint.donePoints / latestSprint.committedPoints) * 100,
                              ),
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="nexus-ai-sprint-meta mt-1 text-xs">
                  {latestSprint.donePoints} / {latestSprint.committedPoints} points
                </div>
              </div>
            )}
          </div>

          <div className="nexus-ai-pulse-card panel">
            <h2 className="mb-3 panel-title">
              Team Capacity
            </h2>
            {teamLoad.length === 0 ? (
              <p className="text-sm text-mute">No open assigned work.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {teamLoad.map((member) => (
                  <div key={member.userId} className="flex justify-between text-sm">
                    <span>{member.name}</span>
                    <span className="text-mute">
                      {member.openPoints} pts · {member.openTasks} open
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
