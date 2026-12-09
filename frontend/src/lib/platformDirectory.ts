import { api, type ApiAdminAccount, type ApiAdminCompany } from './api'

export interface DirectoryPage<T> {
  items: T[]
  total: number
  page: number
  size: number
}

interface DirectoryQuery<S extends string> {
  q?: string
  sort?: S
  direction?: 'asc' | 'desc'
  page?: number
  size?: number
}

export type CompanyDirectoryQuery = DirectoryQuery<
  'id' | 'name' | 'status' | 'employeeCount' | 'createdAt' | 'lastActiveAt'
>
export type AccountDirectoryQuery = DirectoryQuery<
  'id' | 'name' | 'email' | 'role' | 'companyName' | 'companyStatus' | 'lastLoginAt' | 'lastActiveAt'
> & { companyId?: number }

export interface DirectorySummary {
  totalCompanies: number
  activeCompanies: number
  suspendedCompanies: number
  recentCompanies: number
  totalAccounts: number
  pendingInvites: number
}

export async function fetchCompanyDirectory(params: CompanyDirectoryQuery = {}, signal?: AbortSignal) {
  return (await api.get<DirectoryPage<ApiAdminCompany>>('/admin/directory/companies', { params, signal })).data
}

export async function fetchAccountDirectory(params: AccountDirectoryQuery = {}, signal?: AbortSignal) {
  return (await api.get<DirectoryPage<ApiAdminAccount>>('/admin/directory/accounts', { params, signal })).data
}

export async function fetchDirectorySummary(signal?: AbortSignal) {
  return (await api.get<DirectorySummary>('/admin/directory/summary', { signal })).data
}
