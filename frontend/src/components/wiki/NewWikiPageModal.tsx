import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { useAppStore } from '../../store/useAppStore'

export function NewWikiPageModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (page: { id: string; title: string }) => void
}) {
  const projects = useAppStore((s) => s.projects)
  const addWikiPage = useAppStore((s) => s.addWikiPage)

  const [title, setTitle] = useState('')
  const [projectId, setProjectId] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setError('')
    const page = await addWikiPage({ title: title.trim(), content: '', projectId: projectId || undefined })
    if (!page) {
      setError('Could not create the page. Please try again.')
      return
    }
    setTitle('')
    setProjectId('')
    onCreated({ id: page.id, title: page.title })
  }

  return (
    <Modal open={open} onClose={onClose} title="New Page">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-mute">
            Title
          </label>
          <input
            autoFocus
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="field"
            placeholder="Deployment Runbook"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-mute">
            Project
          </label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="field"
          >
            <option value="">General</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-2 flex justify-end gap-2">
          {error && <p className="mr-auto text-xs text-red-600">{error}</p>}
          <button
            type="button"
            onClick={onClose}
            className="btn-quiet px-4 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-ink"
          >
            Create Page
          </button>
        </div>
      </form>
    </Modal>
  )
}
