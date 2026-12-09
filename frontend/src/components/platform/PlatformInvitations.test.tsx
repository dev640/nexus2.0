import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { api, type ApiAdminCompany } from '../../lib/api'
import PlatformInvitations, { getPendingInvitationCount } from './PlatformInvitations'

const company: ApiAdminCompany = {
  id: 12, name: 'North Company', status: 'ACTIVE', createdAt: '2026-01-02', employeeCount: 2,
}
const row = {
  id: 7, companyId: company.id, email: 'join@example.invalid', role: 'VIEWER', status: 'PENDING',
  invitedBy: 'operator', createdAt: '2026-01-02', expiresAt: '2026-01-04', acceptedAt: null,
}

beforeEach(() => {
  vi.spyOn(api, 'get').mockResolvedValue({ data: [] })
  vi.spyOn(api, 'post').mockResolvedValue({ data: row })
})
afterEach(() => vi.restoreAllMocks())

it('sends the selected company and role, then refreshes history and the dashboard', async () => {
  const changed = vi.fn()
  render(<PlatformInvitations companies={[company, { ...company, id: 13, status: 'SUSPENDED', name: 'Paused' }]} onChange={changed} />)
  await screen.findByText('No invitations on this page.')
  expect(screen.queryByRole('option', { name: 'Paused' })).toBeNull()
  expect(screen.queryByRole('option', { name: 'SUPER_ADMIN' })).toBeNull()
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: String(company.id) } })
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: row.email } })
  fireEvent.change(screen.getByLabelText('Role'), { target: { value: row.role } })
  vi.mocked(api.get).mockResolvedValue({ data: [row] })
  fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }))
  const revoke = await screen.findByRole('button', { name: 'Revoke invitation to join@example.invalid' })
  expect(api.post).toHaveBeenCalledWith('/admin/invitations', { companyId: 12, role: 'VIEWER', email: row.email })
  expect(changed).toHaveBeenCalledTimes(1)
  fireEvent.click(revoke)
  await waitFor(() => expect(changed).toHaveBeenCalledTimes(2))
  expect(api.post).toHaveBeenCalledWith('/admin/invitations/7/revoke')
})

it('reads the dashboard count independently of history pagination', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: 104 })
  expect(await getPendingInvitationCount()).toBe(104)
  expect(api.get).toHaveBeenCalledWith('/admin/invitations/pending-count')
})
