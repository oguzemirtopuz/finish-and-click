import { CheckCircle2, Users } from 'lucide-react'
import { DropdownPortal } from '../ui/DropdownPortal'
import type { TaskCompletionSummary } from '../../lib/taskStatus'

type StatusKey = 'todo' | 'in_progress' | 'test' | 'done' | 'stuck' | 'waiting'

export const STATUS_CONFIG: Record<StatusKey, { label: string; bg: string }> = {
  todo:        { label: 'To Do',    bg: '#c4c4c4' },
  in_progress: { label: 'In Progress',  bg: '#fdab3d' },
  test:        { label: 'Test',         bg: '#f39c12' },
  done:        { label: 'Done',   bg: '#00c875' },
  stuck:       { label: 'Stuck',      bg: '#df2f4a' },
  waiting:     { label: 'Waiting',     bg: '#a25ddc' },
}

const ORDER: StatusKey[] = ['todo', 'in_progress', 'test', 'done', 'stuck', 'waiting']

interface Props {
  value: string
  onChange: (val: string) => void
  completionSummary?: TaskCompletionSummary | null
}

function getMemberLabel(fullName: string | null, email: string) {
  if (fullName && fullName.trim()) return fullName.trim()
  return email.split('@')[0] || email
}

export function StatusCell({ value, onChange, completionSummary }: Props) {
  const key = (value as StatusKey) in STATUS_CONFIG ? (value as StatusKey) : 'todo'
  const cfg = STATUS_CONFIG[key]
  const showSummary = Boolean(completionSummary && completionSummary.totalCount > 0)

  const tooltipText = showSummary && completionSummary
    ? `Tamamlayanlar (${completionSummary.completedCount}/${completionSummary.totalCount}): ${
        completionSummary.completedMembers.length > 0
          ? completionSummary.completedMembers.map((m) => getMemberLabel(m.member.full_name, m.member.email)).join(', ')
          : 'Henüz yok'
      }`
    : undefined

  const trigger = (
    <div
      title={tooltipText}
      className="relative flex items-center justify-center text-[13px] w-full h-full text-white font-bold select-none cursor-pointer hover:brightness-110 transition-all border-l border-white/20 px-2 gap-1.5"
      style={{ background: cfg.bg }}
    >
      <span className="truncate">{cfg.label}</span>
      {showSummary && completionSummary && (
        <span
          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none shrink-0 ${
            completionSummary.completedCount === completionSummary.totalCount
              ? 'bg-white/25 text-white'
              : 'bg-black/25 text-white/95'
          }`}
        >
          {completionSummary.completedCount}/{completionSummary.totalCount}
        </span>
      )}
    </div>
  )

  return (
    <DropdownPortal
      trigger={trigger}
      width={showSummary ? 248 : 172}
      wrapperClassName="w-full h-full cursor-pointer"
    >
      <div className="px-2 pb-1 pt-2">
        <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-1">
          {showSummary ? 'Senin Durumun' : 'Select Status'}
        </p>
      </div>
      {ORDER.map((s) => {
        const c = STATUS_CONFIG[s]
        const active = s === key
        return (
          <button
            key={s}
            onMouseDown={(e) => { e.preventDefault(); onChange(s) }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-[#20263c] transition-colors rounded"
          >
            <span
              className="w-3 h-3 rounded-sm flex-shrink-0"
              style={{ background: c.bg }}
            />
            <span className={`flex-1 text-left font-medium ${active ? 'text-white' : 'text-gray-400'}`}>
              {c.label}
            </span>
            {active && <span className="text-blue-500 text-[10px]">✓</span>}
          </button>
        )
      })}

      {showSummary && completionSummary && (
        <div className="mt-2 pt-2 border-t border-[#2C334A] px-2.5 pb-2 max-h-56 overflow-y-auto custom-scrollbar">
          <div className="flex items-center justify-between text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1.5 px-0.5">
            <span className="flex items-center gap-1">
              <Users size={11} />
              Grup Durumu
            </span>
            <span className="text-gray-300">
              {completionSummary.completedCount}/{completionSummary.totalCount}
            </span>
          </div>

          {completionSummary.completedMembers.length > 0 && (
            <div className="mb-1.5 space-y-1">
              {completionSummary.completedMembers.map(({ member }) => (
                <div
                  key={member.id}
                  className="flex items-center gap-2 px-1.5 py-1 rounded bg-emerald-500/10 text-[11px]"
                >
                  <CheckCircle2 size={12} className="text-emerald-400 shrink-0" />
                  <span className="text-emerald-200 truncate flex-1 font-medium">
                    {getMemberLabel(member.full_name, member.email)}
                  </span>
                  <span className="text-[10px] text-emerald-400 shrink-0">Tamamladı</span>
                </div>
              ))}
            </div>
          )}

          {completionSummary.pendingMembers.length > 0 && (
            <div className="space-y-1">
              {completionSummary.pendingMembers.map(({ member, status }) => {
                const mCfg = STATUS_CONFIG[(status as StatusKey) in STATUS_CONFIG ? (status as StatusKey) : 'todo']
                return (
                  <div
                    key={member.id}
                    className="flex items-center gap-2 px-1.5 py-1 rounded bg-[#20263c]/70 text-[11px]"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: mCfg.bg }}
                    />
                    <span className="text-gray-300 truncate flex-1">
                      {getMemberLabel(member.full_name, member.email)}
                    </span>
                    <span className="text-[10px] text-gray-400 shrink-0">
                      {mCfg.label}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </DropdownPortal>
  )
}
