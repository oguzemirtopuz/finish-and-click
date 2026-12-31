import { CheckCircle2, Users, Check } from 'lucide-react'
import { DropdownPortal } from '../ui/DropdownPortal'
import type { TaskCompletionSummary } from '../../lib/taskStatus'

type StatusKey = 'todo' | 'in_progress' | 'test' | 'done' | 'stuck' | 'waiting'

export const STATUS_CONFIG: Record<StatusKey, { label: string; bg: string }> = {
  todo:        { label: 'To Do',       bg: '#3A3A35' },
  in_progress: { label: 'In Progress', bg: '#C27816' },
  test:        { label: 'Test',        bg: '#4573A8' },
  done:        { label: 'Done',        bg: '#2D8A68' },
  stuck:       { label: 'Stuck',       bg: '#B8453B' },
  waiting:     { label: 'Waiting',     bg: '#7A6A9B' },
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
      className="relative flex items-center justify-center text-[11.5px] w-full h-7 rounded-[3px] font-semibold select-none cursor-pointer hover:brightness-110 transition-all px-2 gap-1.5 tabular-nums"
      style={{
        background: cfg.bg,
        color: key === 'todo' ? '#DCDCD4' : '#FFFFFF',
      }}
    >
      <span className="truncate">{cfg.label}</span>
      {showSummary && completionSummary && (
        <span
          className={`inline-flex items-center px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold leading-none shrink-0 ${
            completionSummary.completedCount === completionSummary.totalCount
              ? 'bg-white/20 text-white'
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
      width={showSummary ? 252 : 176}
      wrapperClassName="w-full h-full flex items-center justify-center cursor-pointer"
    >
      <div className="px-2.5 pb-1 pt-1.5 border-b border-[#242420] mb-1">
        <p className="text-[11px] font-semibold text-[#8A8A82]">
          {showSummary ? 'Your Status' : 'Select Status'}
        </p>
      </div>
      <div className="px-1">
        {ORDER.map((s) => {
          const c = STATUS_CONFIG[s]
          const active = s === key
          return (
            <button
              key={s}
              onMouseDown={(e) => { e.preventDefault(); onChange(s) }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-[12.5px] hover:bg-[#232320] transition-colors rounded cursor-pointer"
            >
              <span
                className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                style={{ background: c.bg }}
              />
              <span className={`flex-1 text-left font-medium ${active ? 'text-[#EDEDEA]' : 'text-[#A6A69E]'}`}>
                {c.label}
              </span>
              {active && <Check size={13} className="text-[#D97706]" />}
            </button>
          )
        })}
      </div>

      {showSummary && completionSummary && (
        <div className="mt-1.5 pt-2 border-t border-[#242420] px-2.5 pb-2 max-h-56 overflow-y-auto">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#8A8A82] mb-1.5">
            <span className="flex items-center gap-1">
              <Users size={11} />
              Group Status
            </span>
            <span className="text-[#A6A69E] tabular-nums">
              {completionSummary.completedCount}/{completionSummary.totalCount}
            </span>
          </div>

          {completionSummary.completedMembers.length > 0 && (
            <div className="mb-1.5 space-y-1">
              {completionSummary.completedMembers.map(({ member }) => (
                <div
                  key={member.id}
                  className="flex items-center gap-2 px-2 py-1 rounded bg-[#2D8A68]/15 text-[11.5px]"
                >
                  <CheckCircle2 size={12} className="text-[#4EB88F] shrink-0" />
                  <span className="text-[#EDEDEA] truncate flex-1 font-medium">
                    {getMemberLabel(member.full_name, member.email)}
                  </span>
                  <span className="text-[10px] text-[#4EB88F] shrink-0">Done</span>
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
                    className="flex items-center gap-2 px-2 py-1 rounded bg-[#1C1C1A] text-[11.5px]"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: mCfg.bg }}
                    />
                    <span className="text-[#A6A69E] truncate flex-1">
                      {getMemberLabel(member.full_name, member.email)}
                    </span>
                    <span className="text-[10px] text-[#8A8A82] shrink-0">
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
