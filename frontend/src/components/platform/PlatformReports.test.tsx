import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../../lib/api'
import PlatformReports, { CompanyStatistics, fetchAccountRoleHistory, fetchCompanyStatistics } from './PlatformReports'

vi.mock('../../lib/api', () => ({ api: { get: vi.fn() }, apiErrorMessage: (_: unknown, msg: string) => msg }))
vi.mock('chart.js', async importOriginal => {
  const real = await importOriginal<typeof import('chart.js')>()
  return { ...real, Chart: class { static register() {} destroy() {} } }
})
const get = vi.mocked(api.get)
afterEach(() => vi.clearAllMocks())

it('shares the company export contract and presents the chart values as labeled tables', async () => {
  const stats = {
    companyId: 7, roleBreakdown: [{ role: 'ADMIN', count: 3 }],
    activityHeatmap: [{ period: '2026-12-04', count: 6 }],
    accountGrowth: [{ period: '2026-12', count: 2 }], suspensionHistory: [],
  }
  get.mockResolvedValue({ data: stats })
  await expect(fetchCompanyStatistics(7)).resolves.toEqual(stats)
  render(<CompanyStatistics companyId={7} />)
  await screen.findByText('No suspensions or recoveries recorded.')
  fireEvent.click(screen.getByText('View data for audit activity over 30 days'))
  const table = screen.getByRole('table', { name: 'Audit activity over 30 days' })
  expect(within(table).getByRole('rowheader', { name: '2026-12-04' })).toBeInTheDocument()
  expect(within(table).getByRole('cell', { name: '6' })).toBeInTheDocument()
  expect(get).toHaveBeenCalledWith('/admin/companies/7/statistics', expect.anything())
  get.mockResolvedValue({ data: [] })
  await expect(fetchAccountRoleHistory(9)).resolves.toEqual([])
  expect(get).toHaveBeenLastCalledWith('/admin/accounts/9/role-history', expect.anything())
})

it('paginates, resets to page one on filtering, and exports the full applied query', async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:test' }
    static revokeObjectURL() {}
  })
  try {
    get.mockImplementation(async (url, config) => {
      if (url === '/admin/statistics') return { data: { companyGrowth: [], roleBreakdown: [], suspensionRecovery: [] } }
      if (url.endsWith('/export')) return { data: new Blob(['[]']) }
      const params = (config as { params?: { page?: number } } | undefined)?.params
      return { data: { items: [], total: 45, page: params?.page, size: 20 } }
    })
    render(<PlatformReports companies={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Audit logs' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }))
    await screen.findByText(/Page 2 of 3/)
    fireEvent.change(screen.getByLabelText('Search audit logs'), { target: { value: 'north' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }))
    await screen.findByText(/Page 1 of 3/)
    expect(get).toHaveBeenCalledWith('/admin/audit-logs', expect.objectContaining({
      params: expect.objectContaining({ q: 'north', page: 0 }),
    }))
    fireEvent.click(screen.getByRole('button', { name: 'Export JSON' }))
    await waitFor(() => expect(click).toHaveBeenCalled())
    const exportCall = get.mock.calls.find(([url]) => url.endsWith('/export'))
    expect(exportCall?.[1]?.params).toMatchObject({ format: 'json', q: 'north' })
    expect(exportCall?.[1]?.params).not.toHaveProperty('page')
  } finally {
    click.mockRestore()
    vi.unstubAllGlobals()
  }
})
