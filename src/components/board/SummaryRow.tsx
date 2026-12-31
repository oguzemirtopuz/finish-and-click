import type { Task } from '../../types/db'
import { useBoardStore, type ColumnDef } from '../../lib/store'
import {
  getEffectiveTaskProgress,
  getEffectiveTaskStatus,
  isSharedWorkspace,
} from '../../lib/taskStatus'
import { STRIPE_W, CHECKBOX_W, GRIP_W } from './columns'
import { STATUS_CONFIG } from '../cells/StatusCell'

interface Props {
  tasks: Task[]
  columns: ColumnDef[]
  groupColor: string
}

export function SummaryRow({ tasks, columns, groupColor }: Props) {
  const { workspaces, activeWorkspaceId, currentUserId, taskUserStatuses, tasks: allTasks } = useBoardStore()
  const shared = isSharedWorkspace(workspaces, activeWorkspaceId)
  const root = tasks.filter((t) => t.parent_id === null)
  if (root.length === 0) return null

  const totalBudget = root.reduce((s, t) => s + (t.numeric_value ?? 0), 0)
  const avgProgress = root.length
    ? Math.round(
        root.reduce((s, t) => {
          const subs = allTasks.filter((st) => st.parent_id === t.id)
          return s + getEffectiveTaskProgress(t, subs, shared, currentUserId, taskUserStatuses)
        }, 0) / root.length
      )
    : 0
  const avgRating = root.filter((t) => t.rating).length
    ? Math.round(root.reduce((s, t) => s + (t.rating ?? 0), 0) / root.filter((t) => t.rating).length * 10) / 10
    : null

  // Status distribution
  const statusMap: Record<string, number> = {}
  root.forEach((t) => {
    const st = getEffectiveTaskStatus(t, shared, currentUserId, taskUserStatuses)
    statusMap[st] = (statusMap[st] ?? 0) + 1
  })

  const visibleCols = columns.filter((c) => c.visible)

  return (
    <div
      className="flex items-stretch border-t border-b border-[#2B2B27] bg-[#171715] text-[11px] text-[#A6A69E] font-medium"
    >
      {/* Yapışkan sol kısım */}
      <div className="md:sticky md:left-0 md:z-10 flex items-stretch bg-[#171715]">
        <div style={{ width: STRIPE_W, background: `${groupColor}45` }} className="shrink-0 self-stretch" />
        <div style={{ width: GRIP_W }} className="shrink-0" />
        <div style={{ width: CHECKBOX_W }} className="shrink-0 border-r border-[#262622]" />

        {(() => {
          const titleCol = visibleCols.find((c) => c.id === 'title')
          if (!titleCol) return null
          return (
            <div
              className="shrink-0 px-3 py-2 flex items-center justify-start border-r border-[#262622]"
              style={{ width: titleCol.width }}
            >
              <span className="text-[#8A8A82] font-semibold tabular-nums">
                {root.length} items
              </span>
            </div>
          )
        })()}
      </div>

      {visibleCols.filter((c) => c.id !== 'title').map((col, idx, arr) => {
        let content: React.ReactNode = null

        if (col.id === 'status') {
          const total = root.length
          content = (
            <div className="flex h-2 w-full rounded-[2px] overflow-hidden bg-[#232320]">
              {Object.entries(statusMap).map(([s, cnt]) => {
                const cfg = STATUS_CONFIG[s as keyof typeof STATUS_CONFIG]
                const width = (cnt / total) * 100
                return cfg && cnt > 0 ? (
                  <div
                    key={s}
                    className="h-full relative group/stat"
                    style={{
                      width: `${width}%`,
                      background: cfg.bg,
                    }}
                    title={`${cfg.label}: ${cnt} (${Math.round(width)}%)`}
                  />
                ) : null
              })}
            </div>
          )
        } else if (col.id === 'progress') {
          content = (
            <div className="flex items-center justify-center gap-1.5 w-full tabular-nums">
              <div className="w-14 h-1.5 bg-[#232320] rounded-[2px] overflow-hidden">
                <div
                  className="h-full rounded-[2px] transition-all"
                  style={{
                    width: `${avgProgress}%`,
                    background: avgProgress === 100 ? '#2D8A68' : '#D97706',
                  }}
                />
              </div>
              <span className="text-[#EDEDEA]">{avgProgress}%</span>
            </div>
          )
        } else if (col.id === 'budget') {
          content = (
            <span className="font-semibold text-[#EDEDEA] w-full text-center tabular-nums">
              {totalBudget > 0
                ? new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(totalBudget)
                : '—'}
            </span>
          )
        } else if (col.id === 'rating') {
          content = (
            <span className="w-full text-center tabular-nums text-[#A6A69E]">
              {avgRating != null ? `${avgRating} / 5` : '—'}
            </span>
          )
        } else {
          content = <div className="w-full" />
        }

        return (
          <div
            key={col.id}
            className={`shrink-0 px-2 py-2 flex items-center justify-center${idx < arr.length - 1 ? ' border-r border-[#262622]' : ''}`}
            style={{ width: col.width }}
          >
            {content}
          </div>
        )
      })}

      {/* Sağ simetri çubuğu */}
      <div style={{ width: STRIPE_W }} className="shrink-0 bg-transparent" />
    </div>
  )
}
