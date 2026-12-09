import { useCallback } from 'react'
import type { ApiAdminCompany } from '../../lib/api'
import { fetchCompanyStatistics, fetchPlatformStatistics } from '../../lib/platformReports'
import { ActivityHeatmap, GrowthChart, monthLabel, ReportChart, RoleChart } from './ReportCharts'
import { EventList, ReportEvents } from './ReportEvents'
import { ReportResult } from './ReportResult'

export { fetchCompanyStatistics, fetchAccountRoleHistory } from '../../lib/platformReports'
export type { CompanyStatisticsData, RoleHistoryEntry } from '../../lib/platformReports'

export function CompanyStatistics({ companyId }: { companyId: number }) {
  const load = useCallback((signal: AbortSignal) => fetchCompanyStatistics(companyId, signal), [companyId])
  return <section aria-label="Company statistics" className="space-y-3">
    <h3 className="text-lg font-semibold">Company statistics</h3>
    <ReportResult load={load} label="company statistics">{stats => <>
      <div className="grid gap-3 md:grid-cols-2">
        <RoleChart roles={stats.roleBreakdown} />
        <ActivityHeatmap points={stats.activityHeatmap} />
        <GrowthChart points={stats.accountGrowth} title="Current accounts by creation month" measure="Accounts created" />
      </div>
      <h4 className="font-semibold">Suspension history</h4>
      <EventList events={stats.suspensionHistory} empty="No suspensions or recoveries recorded." />
    </>}</ReportResult>
  </section>
}

export default function PlatformReports({ companies }: { companies: ApiAdminCompany[] }) {
  return <section aria-label="Platform reports" className="mt-5 space-y-5">
    <h2 className="text-xl font-semibold">Platform reports</h2>
    <ReportResult load={fetchPlatformStatistics} label="platform statistics">{stats =>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <GrowthChart title="Companies created in the last 12 months" points={stats.companyGrowth} measure="Companies created" />
        <RoleChart roles={stats.roleBreakdown} />
        <ReportChart type="bar" title="Suspensions and recoveries" dimension="Month"
          labels={stats.suspensionRecovery.map(p => monthLabel(p.period))}
          series={[{ name: 'Suspensions', values: stats.suspensionRecovery.map(p => p.suspended) },
            { name: 'Recoveries', values: stats.suspensionRecovery.map(p => p.reinstated) }]} />
      </div>
    }</ReportResult>
    <ReportEvents companies={companies} />
  </section>
}
