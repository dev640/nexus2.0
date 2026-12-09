import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../../lib/api'
import PlatformSettings from './PlatformSettings'

const saved = { revision: 4, mode: 'OFF', startsAt: null, endsAt: null, message: 'Maintenance in progress' }

afterEach(() => vi.restoreAllMocks())

it('sends a UTC maintenance window with the loaded revision', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ data: saved })
  vi.spyOn(api, 'put').mockImplementation(async (_url, data) => ({ data: { ...data as object, revision: 5 } }))
  render(<PlatformSettings />)
  fireEvent.change(await screen.findByLabelText('Maintenance mode'), { target: { value: 'SCHEDULED' } })
  fireEvent.change(screen.getByLabelText('Start (UTC)'), { target: { value: '2030-01-01T10:00' } })
  fireEvent.change(screen.getByLabelText('End (UTC)'), { target: { value: '2030-01-01T11:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))
  await screen.findByText('Platform settings saved.')
  expect(api.put).toHaveBeenCalledWith('/admin/settings', {
    ...saved, mode: 'SCHEDULED', startsAt: '2030-01-01T10:00:00.000Z', endsAt: '2030-01-01T11:00:00.000Z',
  })
})

it('preserves an unsaved draft after a conflict and reloads the current revision', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: saved })
  const put = vi.spyOn(api, 'put').mockRejectedValue({ response: { status: 409, data: { message: 'Reload before saving.' } } })
  render(<PlatformSettings />)
  fireEvent.change(await screen.findByLabelText('Maintenance mode'), { target: { value: 'IMMEDIATE' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))
  await screen.findByRole('alert')
  expect((screen.getByLabelText('Maintenance mode') as HTMLSelectElement).value).toBe('IMMEDIATE')
  expect(put).toHaveBeenCalledTimes(1)
  get.mockResolvedValue({ data: { ...saved, revision: 8, message: 'Another operator updated this' } })
  fireEvent.click(screen.getByRole('button', { name: 'Reload saved settings' }))
  await waitFor(() => expect((screen.getByLabelText('Message shown for paused updates') as HTMLTextAreaElement).value)
    .toBe('Another operator updated this'))
  expect((screen.getByLabelText('Maintenance mode') as HTMLSelectElement).value).toBe('OFF')
})
