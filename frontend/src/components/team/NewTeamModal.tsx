import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { useAppStore } from '../../store/useAppStore'

export function NewTeamModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const addTeam = useAppStore((s) => s.addTeam)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || saving) return
    setSaving(true)
    setError(null)
    try {
      const result = await addTeam(name.trim())
      if (!result.ok) {
        setError(result.error ?? 'Could not create the team. Try again.')
        return
      }
      setName('')
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="New Team">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label htmlFor="team-name" className="mb-1 block text-xs font-medium uppercase tracking-wide text-mute">
            Team name
          </label>
          <input
            id="team-name"
            autoFocus
            required
            minLength={2}
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field"
            placeholder="Platform Engineering"
          />
        </div>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="btn-quiet px-4 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || name.trim().length < 2}
            className="btn-ink"
          >
            {saving ? 'Creating…' : 'Create Team'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
