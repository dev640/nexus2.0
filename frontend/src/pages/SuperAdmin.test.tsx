import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import {
  apiCreateCompany,
  apiListAdminAccounts,
  apiListAdminCompanies,
  apiResumeCompany,
  apiRenameCompany,
  apiSuspendCompany,
} from '../lib/api'
import { useAppStore } from '../store/useAppStore'
import { fetchAccountDirectory, fetchCompanyDirectory, fetchDirectorySummary } from '../lib/platformDirectory'
import { fetchCompanyStatistics } from '../lib/platformReports'

vi.mock('../lib/platformReports', async original => ({
  ...await original<typeof import('../lib/platformReports')>(),
  fetchCompanyStatistics: vi.fn().mockResolvedValue({}),
}))

vi.mock('../lib/platformDirectory', () => ({
  fetchAccountDirectory: vi.fn(),
  fetchCompanyDirectory: vi.fn(),
  fetchDirectorySummary: vi.fn(),
}))

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>()
  return {
    ...actual,
    apiCreateCompany: vi.fn(),
    apiListAdminAccounts: vi.fn(),
    apiListAdminCompanies: vi.fn(),
    apiResumeCompany: vi.fn(),
    apiPlatformAccountCount: vi.fn().mockResolvedValue(2),
    apiRenameCompany: vi.fn().mockResolvedValue(undefined),
    apiSuspendCompany: vi.fn(),
  }
})

vi.mock('../components/platform/PlatformInvitations', async (original) => ({
  ...await original<typeof import('../components/platform/PlatformInvitations')>(),
  getPendingInvitationCount: vi.fn().mockResolvedValue(0),
}))

const companies = [{
  id: 4,
  name: 'North Company',
  status: 'ACTIVE' as const,
  employeeCount: 1,
  createdAt: '2026-01-02T00:00:00',
}]

const accounts = [{
  id: 8,
  name: 'Ada Lovelace',
  email: 'ada@north.test',
  role: 'ADMIN' as const,
  employeeCode: 'NX-0001',
  mustChangePassword: false,
  companyId: 4,
  companyName: 'North Company',
  companyStatus: 'ACTIVE' as const,
}]

function renderApp(path = '/platform-admin') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('SUPER_ADMIN operator surface', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  beforeEach(() => {
    vi.mocked(fetchCompanyDirectory).mockReset().mockImplementation(async (query = {}) => {
      const items = companies.filter(c => c.name.toLowerCase().includes((query.q ?? '').trim().toLowerCase()))
      return { items, total: items.length, page: query.page ?? 0, size: query.size ?? 20 }
    })
    vi.mocked(fetchAccountDirectory).mockReset().mockResolvedValue({ items: accounts, total: 1, page: 0, size: 20 })
    vi.mocked(fetchDirectorySummary).mockReset().mockResolvedValue({
      totalCompanies: 31, activeCompanies: 29, suspendedCompanies: 2,
      recentCompanies: 7, totalAccounts: 83, pendingInvites: 5,
    })
    vi.mocked(apiListAdminCompanies).mockResolvedValue(companies)
    vi.mocked(apiListAdminAccounts).mockResolvedValue(accounts)
    vi.mocked(apiSuspendCompany).mockResolvedValue(undefined)
    vi.mocked(apiResumeCompany).mockResolvedValue(undefined)
    vi.mocked(apiCreateCompany).mockResolvedValue({
      companyId: 5,
      companyName: 'South Company',
      adminId: 9,
      adminName: 'Grace Hopper',
      adminEmail: 'grace@south.test',
      role: 'ADMIN',
      generatedPassword: 'one-time-secret',
    })
    useAppStore.setState({
      isAuthenticated: true,
      isBootstrapped: true,
      userRole: 'SUPER_ADMIN',
      currentUser: {
        id: 1,
        name: 'Operator',
        email: 'operator@nexus.test',
        role: 'SUPER_ADMIN',
      },
    })
  })

  it('redirects the operator to the isolated console from tenant routes', async () => {
    renderApp('/board')

    // The console is a lazy chunk reached through a redirect, so under a loaded
    // worker the single-second default can elapse before it paints.
    expect(await screen.findByRole('heading', { name: 'Platform administration' }, { timeout: 10_000 })).toBeTruthy()
    expect(await screen.findByText('North Company')).toBeTruthy()
  })

  it('filters cross-company accounts and confirms suspension', async () => {
    renderApp()
    await screen.findByText('North Company')

    fireEvent.click(screen.getByRole('button', { name: 'Accounts' }))
    expect(await screen.findByText('Ada Lovelace')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: '4' } })
    await waitFor(() => expect(fetchAccountDirectory).toHaveBeenLastCalledWith(
      expect.objectContaining({ companyId: 4, page: 0 }), expect.any(AbortSignal)))

    fireEvent.click(screen.getByRole('button', { name: 'Companies' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Suspend' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(apiSuspendCompany).toHaveBeenCalledWith(4))
  })

  it('creates a company and shows its initial password only until dismissed', async () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'New company' }))

    fireEvent.change(screen.getByLabelText('Company name'), { target: { value: 'South Company' } })
    fireEvent.change(screen.getByLabelText('First admin name'), { target: { value: 'Grace Hopper' } })
    fireEvent.change(screen.getByLabelText('First admin email'), { target: { value: 'grace@south.test' } })
    fireEvent.change(screen.getByLabelText('Contact person'), { target: { value: 'Grace Hopper' } })
    fireEvent.change(screen.getByLabelText('Contact email'), { target: { value: 'ops@south.test' } })
    fireEvent.change(screen.getByLabelText('Contact phone'), { target: { value: '12345' } })
    fireEvent.change(screen.getByLabelText('Country'), { target: { value: 'India' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create company' }))

    expect(await screen.findByText('one-time-secret')).toBeTruthy()
    expect(apiCreateCompany).toHaveBeenCalledWith({
      name: 'South Company',
      adminName: 'Grace Hopper',
      adminEmail: 'grace@south.test',
      contactPerson: 'Grace Hopper',
      contactEmail: 'ops@south.test',
      contactPhone: '12345',
      country: 'India',
    })
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss initial password' }))
    expect(screen.queryByText('one-time-secret')).toBeNull()
  })

  it('does not expose the operator console to a tenant ADMIN', async () => {
    useAppStore.setState({ userRole: 'ADMIN' })
    renderApp()

    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Platform administration' })).toBeNull())
  })

  it('keeps directory searches across views and edits a company from its details', async () => {
    renderApp()
    await screen.findByText('North Company')
    fireEvent.change(screen.getByLabelText('Search companies'), {target: {value: ' south '}})
    expect(await screen.findByText('No companies found.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Accounts'}))
    await screen.findByText('Ada Lovelace')
    fireEvent.change(screen.getByLabelText('Search accounts'), {target: {value: 'ADA@NORTH'}})
    fireEvent.click(await screen.findByRole('button', {name: 'Ada Lovelace'}))
    expect(within(screen.getByRole('dialog')).getByText('Password change required')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Close'}))
    fireEvent.click(screen.getByRole('button', {name: 'Companies'}))
    expect(await screen.findByText('No companies found.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Search companies'), {target: {value: 'NORTH'}})
    fireEvent.click(await screen.findByRole('button', {name: 'North Company'}))
    fireEvent.change(screen.getByLabelText('Company name'), {target: {value: 'North Studio'}})
    fireEvent.click(screen.getByRole('button', {name: 'Save name'}))
    await waitFor(() => expect(apiRenameCompany).toHaveBeenCalledWith(4, 'North Studio'))
  })

  it('uses server totals and resets pagination when company search or sort changes', async () => {
    vi.mocked(fetchCompanyDirectory).mockImplementation(async (query = {}) => ({
      items: companies, total: 21, page: query.page ?? 0, size: 20,
    }))
    renderApp()
    await screen.findByText('North Company')
    expect(screen.getByText('83')).toBeTruthy()
    expect(screen.getByText('31')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('21–21 of 21')
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'employeeCount' } })
    await waitFor(() => expect(fetchCompanyDirectory).toHaveBeenLastCalledWith(
      expect.objectContaining({ sort: 'employeeCount', page: 0 }), expect.any(AbortSignal)))
    fireEvent.change(screen.getByLabelText('Direction'), { target: { value: 'desc' } })
    fireEvent.change(screen.getByLabelText('Search companies'), { target: { value: 'West' } })
    await waitFor(() => expect(fetchCompanyDirectory).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'West', sort: 'employeeCount', direction: 'desc', page: 0, size: 20 }), expect.any(AbortSignal)))
    expect(await screen.findByRole('button', { name: 'Export this page (CSV)' })).toBeEnabled()
    expect(screen.getByText('31')).toBeTruthy()
  })

  it('keeps companies outside the directory page available to account selectors', async () => {
    vi.mocked(apiListAdminCompanies).mockResolvedValue([...companies, { ...companies[0], id: 99, name: 'Other Company' }])
    vi.mocked(fetchAccountDirectory).mockImplementation(async (query = {}) => ({
      items: accounts, total: 21, page: query.page ?? 0, size: 20,
    }))
    renderApp('/platform-admin/accounts')
    await screen.findByText('Ada Lovelace')
    expect(await screen.findByRole('option', { name: 'Other Company' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('21–21 of 21')
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: '99' } })
    fireEvent.change(screen.getByLabelText('Search accounts'), { target: { value: 'Ada' } })
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'email' } })
    fireEvent.change(screen.getByLabelText('Direction'), { target: { value: 'desc' } })
    await waitFor(() => expect(fetchAccountDirectory).toHaveBeenLastCalledWith(
      expect.objectContaining({ companyId: 99, q: 'Ada', sort: 'email', direction: 'desc', page: 0 }), expect.any(AbortSignal)))
  })

  it('aborts obsolete searches and ignores late responses even when transport completes', async () => {
    let resolveOld!: (value: Awaited<ReturnType<typeof fetchCompanyDirectory>>) => void
    vi.mocked(fetchCompanyDirectory).mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve }))
    renderApp()
    await waitFor(() => expect(fetchCompanyDirectory).toHaveBeenCalled())
    const signal = vi.mocked(fetchCompanyDirectory).mock.calls[0][1]!
    expect(screen.getByRole('button', { name: 'Export this page (CSV)' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Search companies'), { target: { value: 'missing' } })
    await screen.findByText('No companies found.')
    expect(signal.aborted).toBe(true)
    await act(async () => resolveOld({ items: companies, total: 1, page: 0, size: 20 }))
    expect(screen.queryByText('North Company')).toBeNull()
    expect(screen.getByText('0 results')).toBeTruthy()
  })

  it('recovers an out-of-range page after refresh and reports summary failures', async () => {
    vi.mocked(fetchCompanyDirectory).mockImplementation(async (query = {}) => ({
      items: companies, total: 21, page: query.page ?? 0, size: 20,
    }))
    renderApp()
    await screen.findByText('North Company')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('21–21 of 21')
    vi.mocked(fetchCompanyDirectory).mockImplementation(async (query = {}) => ({
      items: query.page ? [] : companies, total: 1, page: query.page ?? 0, size: 20,
    }))
    vi.mocked(fetchDirectorySummary).mockRejectedValue(new Error('Summary unavailable'))
    fireEvent.click(screen.getByRole('button', { name: 'Refresh platform data' }))
    await screen.findByText('1–1 of 1')
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    expect(await screen.findByRole('alert')).toHaveTextContent('Summary unavailable')
    expect(screen.queryByText('83')).toBeNull()
  })

  it('exports only the loaded page', async () => {
    vi.mocked(fetchCompanyDirectory).mockResolvedValue({ items: companies, total: 31, page: 0, size: 20 })
    vi.mocked(fetchCompanyStatistics).mockClear()
    const createObjectURL = vi.fn().mockReturnValue('blob:directory-test')
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL
      static revokeObjectURL = vi.fn()
    })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderApp()
    await screen.findByText('North Company')
    fireEvent.click(screen.getByRole('button', { name: 'Export this page (JSON)' }))
    await waitFor(() => expect(click).toHaveBeenCalledOnce())
    expect(fetchCompanyStatistics).toHaveBeenCalledExactlyOnceWith(4)
    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(fetchCompanyDirectory).toHaveBeenCalledOnce()
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1100)) })
  })
})
