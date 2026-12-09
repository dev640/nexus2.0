import { useState } from 'react'
import { memberById } from '../lib/mockData'
import { canManageWorkspace } from '../lib/roles'
import { useAppStore } from '../store/useAppStore'
import { NewTaskModal } from '../components/task/NewTaskModal'
import { EditTaskModal } from '../components/task/EditTaskModal'
import { LabelChips } from '../components/task/LabelChips'
import { UserAvatar } from '../components/user/UserAvatar'

const priorityColor: Record<string, string> = {
  URGENT: 'text-danger',
  HIGH: 'text-warning',
  MEDIUM: 'text-info',
  LOW: 'text-mute',
}

export function Backlog() {
  const tasks = useAppStore((s) => s.tasks)
  const members = useAppStore((s) => s.members)
  const canWrite = useAppStore((s) => s.currentUser?.role !== 'VIEWER')
  // Creating tasks is manager-or-admin work on the API, so other roles see
  // no button rather than one that comes back 403.
  const canManage = useAppStore((s) => canManageWorkspace(s.currentUser?.role))
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  return (
    <div className="page backlog-page">
      <div className="mb-1 flex items-center justify-between">
        <div className="eyebrow">
          Delivery
        </div>
        {canManage ? (
          <button
            onClick={() => setModalOpen(true)}
            className="btn-ink"
          >
            + New Task
          </button>
        ) : (
          <span
            className="rounded-md bg-mute px-4 py-2 text-sm font-medium text-mute"
            title="Only admins and managers can create tasks"
          >
            + New Task
          </span>
        )}
      </div>
      <h1 className="page-title text-[2.35rem] sm:text-5xl lg:text-[3.5rem]">Backlog</h1>

      <div className="backlog-list mt-8 panel" aria-label="Backlog tasks">
        <div className="backlog-list__head text-xs font-semibold uppercase tracking-wide text-mute" aria-hidden="true">
          <span>ID</span>
          <span>Task</span>
          <span>Status</span>
          <span>Priority</span>
          <span>Points</span>
          <span>Assignee</span>
          <span className="text-right">Actions</span>
        </div>
        {tasks.map((t) => {
          const assignee = memberById(members, t.assigneeId)
          return (
            <div
              key={t.id}
              className="backlog-list__row text-sm"
            >
              <span className="backlog-list__id font-mono text-xs text-mute">
                <span className="backlog-list__meta-label">ID</span>
                {t.id}
              </span>
              <div className="backlog-list__task">
                {canWrite ? (
                  <button
                    onClick={() => setEditingId(t.id)}
                    className="backlog-list__title text-left hover:underline"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {t.title}
                      {t.aiGenerated && (
                        <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-ink">
                          AI
                        </span>
                      )}
                    </span>
                  </button>
                ) : (
                  <div className="backlog-list__title">
                    <span className="flex min-w-0 items-center gap-2">
                      {t.title}
                      {t.aiGenerated && (
                        <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-ink">
                          AI
                        </span>
                      )}
                    </span>
                  </div>
                )}
                {t.description && (
                  <span className="backlog-list__description text-xs text-mute">{t.description}</span>
                )}
                <LabelChips labels={t.labels} max={2} />
              </div>
              <span className="backlog-list__meta backlog-list__status text-xs text-mute">
                <span className="backlog-list__meta-label">Status</span>
                <span>
                  {t.status.replace('_', ' ')}
                  {t.blocked && (
                    <span className="ml-1.5 font-medium uppercase tracking-wide text-danger">
                      blocked
                    </span>
                  )}
                </span>
              </span>
              <span className={`backlog-list__meta backlog-list__priority text-xs font-medium ${priorityColor[t.priority]}`}>
                <span className="backlog-list__meta-label">Priority</span>
                {t.priority}
              </span>
              <span className="backlog-list__meta backlog-list__points text-xs text-mute">
                <span className="backlog-list__meta-label">Points</span>
                {t.storyPoints}
              </span>
              <span className="backlog-list__meta backlog-list__assignee flex items-center gap-2 text-xs text-mute">
                <span className="backlog-list__meta-label">Assignee</span>
                <span className="flex min-w-0 items-center gap-2">
                  {assignee && (
                    <UserAvatar
                      memberId={assignee.id}
                      name={assignee.name}
                      initials={assignee.initials}
                      size="xs"
                    />
                  )}
                  <span className="truncate">{assignee?.name ?? 'Unassigned'}</span>
                </span>
              </span>
              <span className="backlog-list__actions flex justify-end">
                {canWrite && (
                  <button
                    onClick={() => setEditingId(t.id)}
                    aria-label={`Edit ${t.title}`}
                    className="rounded-md border border-line px-2.5 py-1 text-xs font-medium hover:bg-white"
                  >
                    Edit
                  </button>
                )}
              </span>
            </div>
          )
        })}
      </div>

      <NewTaskModal open={modalOpen} onClose={() => setModalOpen(false)} />
      <EditTaskModal taskId={editingId} onClose={() => setEditingId(null)} />
    </div>
  )
}
