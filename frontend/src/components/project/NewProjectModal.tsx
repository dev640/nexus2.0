import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { useAppStore } from '../../store/useAppStore'

export function NewProjectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const addProject = useAppStore((s) => s.addProject)
  const assignProjectToTeam = useAppStore((s) => s.assignProjectToTeam)
  const teams = useAppStore((s) => s.teams)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [teamId, setTeamId] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setError('')
    const project = await addProject({ name: name.trim(), description: description.trim() })
    if (!project) {
      setError('Could not create the project. Is the backend running?')
      return
    }
    if (teamId) {
      assignProjectToTeam(teamId, project.id)
    }
    setName('')
    setDescription('')
    setTeamId('')
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="New Project">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-mute">
            Name
          </label>
          <input
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field"
            placeholder="AI Commerce Platform"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-mute">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="field"
            placeholder="What are you building?"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-mute">
            Team
          </label>
          <select
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="field"
          >
            <option value="">No team</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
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
            Create Project
          </button>
        </div>
      </form>
    </Modal>
  )
}
