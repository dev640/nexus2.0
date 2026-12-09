import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../../lib/api'
import { AdminRequests, CompanyAdminTools, Reissue } from './AdminTools'

afterEach(() => vi.restoreAllMocks())

it('sends only edited profile fields and clears an optional field explicitly', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { city: 'Delhi', country: 'India' } })
  const patch = vi.spyOn(api, 'patch').mockResolvedValue({})
  render(<CompanyAdminTools id={4} changed={vi.fn()} />)
  fireEvent.change(await screen.findByLabelText('City'), { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save profile' }))
  await screen.findByText('Profile saved.')
  expect(patch).toHaveBeenCalledWith('/admin/companies/4', { city: '' })
})

it('shows reissued credentials only after confirmation and allows dismissal', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { email: 'admin@example.test', password: 'one-time-test-password' } })
  render(<Reissue companyId={4} id={8} />)
  fireEvent.click(screen.getByRole('button', { name: 'Reissue admin password' }))
  expect(post).not.toHaveBeenCalled()
  confirm.mockReturnValue(true)
  fireEvent.click(screen.getByRole('button', { name: 'Reissue admin password' }))
  await screen.findByText('one-time-test-password')
  expect(post).toHaveBeenCalledWith('/admin/companies/4/admins/8/reissue')
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss password' }))
  expect(screen.queryByText('one-time-test-password')).toBeNull()
})

it('retains reset requests after a failed resolve and removes them after success', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ data: [{ id: 2, email: 'admin@example.test', companyName: 'North', requestedAt: '2026-12-01T10:00:00Z' }] })
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const post = vi.spyOn(api, 'post').mockRejectedValueOnce(new Error('Offline')).mockResolvedValue({ data: { email: 'admin@example.test', password: 'one-time-reset' } })
  render(<AdminRequests />)
  fireEvent.click(await screen.findByRole('button', { name: 'Issue password' }))
  await screen.findByRole('alert')
  expect(screen.getByText('admin@example.test')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Issue password' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Issue password' })).toBeNull())
  expect(post).toHaveBeenLastCalledWith('/admin/admin-password-resets/2/resolve')
  expect(screen.getByText('one-time-reset')).toBeTruthy()
})
