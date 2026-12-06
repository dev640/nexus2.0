import { useEffect, useState } from 'react'
import { memberById } from '../lib/mockData'
import { canManageWorkspace } from '../lib/roles'
import { useDeepLink } from '../hooks/useDeepLink'
import { toProjectId } from '../store/ids'
import { useAppStore } from '../store/useAppStore'
import { NewProjectModal } from '../components/project/NewProjectModal'
import { EditProjectModal } from '../components/project/EditProjectModal'
import { NewTaskModal } from '../components/task/NewTaskModal'
import { UserAvatar } from '../components/user/UserAvatar'

const healthColor: Record<string, string> = {
  ON_TRACK: 'text-success',
  AT_RISK: 'text-warning',
  OFF_TRACK: 'text-danger',
}

const healthLabel: Record<string, string> = {
  ON_TRACK: 'On Track',
  AT_RISK: 'At Risk',
  OFF_TRACK: 'Off Track',
}

/** How long a project stays outlined after an alert brings you to it. */
const HIGHLIGHT_MS = 2500

export function Projects() {
  const projects = useAppStore((s) => s.projects)
  const teams = useAppStore((s) => s.teams)
  const members = useAppStore((s) => s.members)
  // VIEWER is read-only: the backend rejects project and task writes with 403,
  // so the page shows no controls that would fail.
  const canWrite = useAppStore((s) => s.currentUser?.role !== 'VIEWER')
  // Creating a project is admin-or-manager work, so a MEMBER or DEVELOPER sees
  // the same inert label a VIEWER does.
  const canManage = useAppStore((s) => canManageWorkspace(s.currentUser?.role))
  const [modalOpen, setModalOpen] = useState(false)
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null)
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [taskProjectId, setTaskProjectId] = useState<string | undefined>(undefined)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const loadWorkspace = useAppStore((s) => s.loadWorkspace)

  // An alert about a project arrives as ?project=<id>; the list scrolls to that
  // card and outlines it, since a project has no modal of its own. A project
  // created after this viewer loaded the workspace is fetched, not ignored.
  useDeepLink(
    ['project'],
    (query) => {
      const target = projects.find((p) => p.id === toProjectId(Number(query.get('project'))))
      if (!target) return 'gone'
      setHighlightId(target.id)
      document.getElementById(`project-${target.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return 'open'
    },
    { refresh: loadWorkspace },
  )

  useEffect(() => {
    if (!highlightId) return
    const timer = window.setTimeout(() => setHighlightId(null), HIGHLIGHT_MS)
    return () => window.clearTimeout(timer)
  }, [highlightId])

  function openNewTask(projectId: string) {
    setTaskProjectId(projectId)
    setTaskModalOpen(true)
  }

  return (
    <div className="page">
      <div className="mb-1 flex items-center justify-between">
        <div className="eyebrow">
          Workspace
        </div>
        {canManage ? (
          <button
            onClick={() => setModalOpen(true)}
            className="btn-ink"
          >
            + New Project
          </button>
        ) : (
          <span
            className="rounded-md bg-mute px-4 py-2 text-sm font-medium text-mute"
            title="Only admins and managers can create projects"
          >
            + New Project
          </span>
        )}
      </div>
      <h1 className="page-title text-[2.35rem] sm:text-5xl lg:text-[3.5rem]">Projects</h1>

      {projects.length === 0 ? (
        <section className="panel empty-state mt-8 max-w-2xl p-8 sm:p-10">
          <div className="panel-title panel-title-accent">Workspace</div>
          <h2 className="mt-4 font-display text-3xl tracking-tight sm:text-4xl">
            Your project space is ready.
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-mute">
            Start with one clear outcome, then connect the people, sprints and tasks that move it
            forward.
          </p>
          {canManage && (
            <button onClick={() => setModalOpen(true)} className="btn-ink mt-6">
              Create your first project
            </button>
          )}
        </section>
      ) : (
        <div className="mt-8 flex flex-col gap-6">
          {projects.map((project, i) => {
          const team = teams.find((t) => t.projectIds.includes(project.id))
          const teamMembers = team ? team.memberIds.map((id) => memberById(members, id)).filter(Boolean) : []

          return (
          <div
            key={project.id}
            id={`project-${project.id}`}
            className={`panel p-4 transition-shadow sm:p-6 lg:p-8 ${
              highlightId === project.id ? 'ring-2 ring-accent' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="panel-title">
                Project {String(i + 1).padStart(2, '0')}
              </div>
              {canWrite ? (
                <div className="flex shrink-0 gap-2">
                  <button
                    onClick={() => setEditingProjectId(project.id)}
                    className="btn-quiet"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => openNewTask(project.id)}
                    className="btn-quiet"
                  >
                    + Add Task
                  </button>
                </div>
              ) : (
                <span className="shrink-0 rounded-md border border-line px-3 py-1.5 text-xs font-medium text-mute">+ Add Task</span>
              )}
            </div>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{project.name}</h2>
            <p className="mt-2 max-w-xl text-sm text-mute">
              {project.description || 'No description yet.'}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-6 border-t border-line pt-6 text-sm sm:grid-cols-3 lg:grid-cols-5 lg:gap-8">
              <div>
                <div className="mb-1 text-xs uppercase tracking-wide text-mute">Progress</div>
                <div className="text-lg font-medium">{project.progress}%</div>
              </div>
              <div>
                <div className="mb-1 text-xs uppercase tracking-wide text-mute">Sprint</div>
                <div className="text-lg font-medium">
                  {project.sprintNumber ? `Sprint ${project.sprintNumber}` : '—'}
                </div>
              </div>
              <div>
                <div className="mb-1 text-xs uppercase tracking-wide text-mute">Members</div>
                <div className="text-lg font-medium">{project.memberCount}</div>
              </div>
              <div>
                <div className="mb-1 text-xs uppercase tracking-wide text-mute">Health</div>
                <div className={`text-lg font-medium ${healthColor[project.health]}`}>
                  {healthLabel[project.health]}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="mb-1 text-xs uppercase tracking-wide text-mute">Team</div>
                {team ? (
                  <>
                    <div className="text-sm font-medium">{team.name}</div>
                    <div className="mt-1 flex -space-x-3">
                      {teamMembers.map((m) =>
                        m ? (
                          <UserAvatar
                            key={m.id}
                            memberId={m.id}
                            name={m.name}
                            initials={m.initials}
                            size="stack"
                            className="border-2 border-white text-xs"
                          />
                        ) : null,
                      )}
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-mute">Unassigned</div>
                )}
              </div>
            </div>
          </div>
          )
          })}
        </div>
      )}

      <NewProjectModal open={modalOpen} onClose={() => setModalOpen(false)} />
      <EditProjectModal
        key={editingProjectId}
        projectId={editingProjectId}
        onClose={() => setEditingProjectId(null)}
      />
      <NewTaskModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        defaultProjectId={taskProjectId}
      />
    </div>
  )
}
