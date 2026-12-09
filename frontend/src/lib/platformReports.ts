import { api } from './api'

export interface CountPoint {
  period: string
  count: number
}

export interface RoleCount {
  role: string
  count: number
}

export interface ReportEvent {
  id: number
  createdAt: string
  action: string
  actorUserId: number | null
  actorEmail: string | null
  companyId: number | null
  companyName: string | null
  entityType: string | null
  entityId: string | null
}

export interface CompanyStatisticsData {
  companyId: number
  roleBreakdown: RoleCount[]
  activityHeatmap: CountPoint[]
  accountGrowth: CountPoint[]
  suspensionHistory: ReportEvent[]
}

export interface PlatformStatisticsData {
  companyGrowth: CountPoint[]
  roleBreakdown: RoleCount[]
  suspensionRecovery: { period: string; suspended: number; reinstated: number }[]
}

export interface RoleHistoryEntry {
  id: number
  createdAt: string
  actorEmail: string | null
  fromRole: string | null
  toRole: string | null
}

export interface AuditPage {
  items: ReportEvent[]
  total: number
  page: number
  size: number
}

export type ReportFilters = {
  companyId?: number
  action?: string
  user?: string
  q?: string
  from?: string
  to?: string
}

export async function fetchCompanyStatistics(companyId: number, signal?: AbortSignal): Promise<CompanyStatisticsData> {
  return (await api.get<CompanyStatisticsData>(`/admin/companies/${companyId}/statistics`, { signal })).data
}

export async function fetchAccountRoleHistory(accountId: number, signal?: AbortSignal): Promise<RoleHistoryEntry[]> {
  return (await api.get<RoleHistoryEntry[]>(`/admin/accounts/${accountId}/role-history`, { signal })).data
}

export async function fetchPlatformStatistics(signal?: AbortSignal) {
  return (await api.get<PlatformStatisticsData>('/admin/statistics', { signal })).data
}

export type EventFeed = 'activities' | 'audit-logs'

export async function fetchEvents(feed: EventFeed, filters: ReportFilters, page: number, signal?: AbortSignal) {
  return (await api.get<AuditPage>(`/admin/${feed}`, { params: { ...filters, page, size: 20 }, signal })).data
}

export async function downloadAudit(format: 'csv' | 'json', filters: ReportFilters) {
  const { data } = await api.get<Blob>('/admin/audit-logs/export', {
    params: { ...filters, format }, responseType: 'blob',
  })
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = `audit-logs.${format}`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
