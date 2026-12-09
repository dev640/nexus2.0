import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { api, apiListAdminAccounts } from '../../lib/api'
import PlatformBulk from './PlatformBulk'

vi.mock('../../lib/api', () => ({
  api: { post: vi.fn() },
  apiListAdminAccounts: vi.fn(),
  apiErrorMessage: () => 'Request failed',
}))

const companies = [2, 1].map(id => ({
  id, name: `Sample ${id}`, employeeCount: 1, createdAt: '', status: 'ACTIVE' as const,
}))

beforeEach(() => { vi.resetAllMocks() })

it('reviews the exact deletion targets and requires fresh confirmation after cancellation', async () => {
  const onChange = vi.fn()
  render(<PlatformBulk companies={companies} onChange={onChange} />)
  fireEvent.change(screen.getByLabelText('Bulk action'), { target: { value: 'delete' } })
  for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
  fireEvent.click(screen.getByText('Review deletion'))
  expect(screen.getByRole('button', { name: 'Permanently delete' })).toBeDisabled()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'DELETE Sample 1, Sample 2' } })
  fireEvent.click(screen.getByText('Cancel'))
  expect(api.post).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Review deletion'))
  expect(screen.getByRole('textbox')).toHaveValue('')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'DELETE Sample 1, Sample 2' } })
  fireEvent.click(screen.getByText('Permanently delete'))
  await waitFor(() => expect(onChange).toHaveBeenCalledOnce())
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/bulk/companies/delete', {
    companyIds: [1, 2], confirmation: 'DELETE Sample 1, Sample 2',
  })
})

it('submits workspace accounts with their company IDs and omits platform operators', async () => {
  const account = { id: 8, name: 'Sample member', companyId: 2, companyName: 'Sample 2',
    email: 'sample@example.test', role: 'MEMBER' as const, mustChangePassword: false,
    employeeCode: 'NX-0001', companyStatus: 'ACTIVE' as const }
  vi.mocked(apiListAdminAccounts).mockResolvedValue([account,
    { ...account, id: 9, name: 'Operator', role: 'SUPER_ADMIN', companyId: null }])
  const onChange = vi.fn()
  render(<PlatformBulk companies={companies} onChange={onChange} />)
  fireEvent.change(screen.getByLabelText('Bulk action'), { target: { value: 'roles' } })
  fireEvent.click(await screen.findByRole('checkbox', { name: /Sample member/ }))
  expect(screen.queryByText('Operator')).toBeNull()
  fireEvent.change(screen.getByLabelText('New role'), { target: { value: 'MANAGER' } })
  fireEvent.click(screen.getByRole('button', { name: 'Change account roles' }))
  await waitFor(() => expect(onChange).toHaveBeenCalledOnce())
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/bulk/accounts/roles', {
    changes: [{ accountId: 8, companyId: 2, role: 'MANAGER' }],
  })
})
