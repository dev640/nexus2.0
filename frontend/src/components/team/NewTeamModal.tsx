import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { useAppStore } from '../../store/useAppStore'

export function NewTeamModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const addTeam = useAppStore((s) => s.addTeam)
  const [name, setName] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    addTeam(name.trim())
    setName('')
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="New Team">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-mute">
            Team name
          </label>
          <input
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field"
            placeholder="Platform Engineering"
          />
        </div>
        <div className="mt-2 flex justify-end gap-2">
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
            Create Team
          </button>
        </div>
      </form>
    </Modal>
  )
}
