import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Calendar, Star, Trash2, Users } from 'lucide-react'
import { useBoardStore } from '../../lib/store'
import {
  getEffectiveTaskProgress,
  getEffectiveTaskStatus,
  getTaskCompletionSummary,
  isSharedWorkspace,
} from '../../lib/taskStatus'
import { cn } from '../../lib/utils'
import type { Task, Profile } from '../../types/db'
import { STATUS_CONFIG } from '../cells/StatusCell'
import { deleteTask } from '../../lib/supabase'
import { format, parseISO } from 'date-fns'
import { enUS } from 'date-fns/locale'

function fmt(d: string | null) {
  if (!d) return null
  try { return format(parseISO(d), 'd MMM', { locale: enUS }) } catch { return null }
}

interface Props {
  task: Task
  overlay?: boolean
}

export function KanbanCard({ task, overlay }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })
  const { workspaces, activeWorkspaceId, currentUserId, taskUserStatuses, members, tasks } = useBoardStore()
  const shared = isSharedWorkspace(workspaces, activeWorkspaceId)
  const subtasks = tasks.filter((t) => t.parent_id === task.id)
  const effectiveStatus = getEffectiveTaskStatus(task, shared, currentUserId, taskUserStatuses)
  const effectiveProgress = getEffectiveTaskProgress(task, subtasks, shared, currentUserId, taskUserStatuses)
  const completionSummary = shared ? getTaskCompletionSummary(task.id, members, taskUserStatuses) : null

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  const statusCfg = STATUS_CONFIG[effectiveStatus as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.todo
  const start = fmt(task.start_date)
  const end   = fmt(task.end_date)

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'bg-[#1C1C1A] rounded border border-[#2B2B27] p-3 cursor-grab active:cursor-grabbing select-none group/card',
        'hover:border-[#3E3E38] transition-colors',
        isDragging && 'opacity-30',
        overlay && 'shadow-[0_12px_28px_rgba(0,0,0,0.5)] border-[#D97706]'
      )}
    >
      <div
        className="h-[3px] mb-2.5 -mx-3 -mt-3 rounded-t"
        style={{ background: statusCfg.bg }}
      />

      <div className="flex items-start justify-between gap-2 mb-2">
        <p
          className="text-[13px] font-medium text-[#EDEDEA] leading-snug flex-1"
          {...attributes}
          {...listeners}
        >
          {task.title}
        </p>
        <button
          onClick={(e) => {
            e.stopPropagation()
            if (window.confirm('Are you sure you want to delete this task?')) {
              deleteTask(task.id)
            }
          }}
          className="text-[#8A8A82] hover:text-[#F2A6A0] transition-colors shrink-0 p-1 opacity-0 group-hover/card:opacity-100 cursor-pointer"
          aria-label="Delete task"
        >
          <Trash2 size={12} />
        </button>
      </div>

      <div className="flex items-center gap-2.5 flex-wrap">
        {(start || end) && (
          <div className="flex items-center gap-1 text-[11px] text-[#A6A69E] tabular-nums">
            <Calendar size={10} className="text-[#8A8A82]" />
            <span>{start}{end && start ? ` – ${end}` : end}</span>
          </div>
        )}

        {effectiveProgress > 0 && (
          <div className="flex items-center gap-1.5">
            <div className="w-12 h-1 bg-[#2B2B27] rounded-[1px] overflow-hidden">
              <div
                className="h-full"
                style={{
                  width: `${effectiveProgress}%`,
                  background: effectiveProgress === 100 ? '#2D8A68' : '#D97706',
                }}
              />
            </div>
            <span className="text-[10.5px] text-[#A6A69E] tabular-nums">{effectiveProgress}%</span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#242420]">
        {(() => {
          const profile = useBoardStore.getState().members.find((m: Profile) => m.id === task.assigned_to)
          if (!profile) return (
            <div className="w-5 h-5 rounded-[3px] bg-[#141413] border border-dashed border-[#4A4A43] flex items-center justify-center text-[10px] text-[#8A8A82]">
              ?
            </div>
          )
          const displayName = profile.full_name || profile.email
          const color = (name: string) => {
            const COLORS = ['#4573A8', '#2D8A68', '#B8453B', '#C27816', '#7A6A9B', '#57574F']
            let h = 0
            for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h)
            return COLORS[Math.abs(h) % COLORS.length]
          }
          return (
            <div
              className="w-5 h-5 rounded-[3px] flex items-center justify-center text-white text-[10px] font-semibold"
              style={{ background: color(profile.email) }}
              title={displayName}
            >
              {displayName[0].toUpperCase()}
            </div>
          )
        })()}

        {completionSummary && completionSummary.totalCount > 0 && (
          <div
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[#141413] border border-[#2B2B27] text-[10px] text-[#A6A69E] font-medium tabular-nums"
            title={`Tamamlayanlar: ${
              completionSummary.completedMembers.length > 0
                ? completionSummary.completedMembers.map((m) => m.member.full_name || m.member.email).join(', ')
                : 'Henüz yok'
            }`}
          >
            <Users size={10} className="text-[#4EB88F]" />
            <span>{completionSummary.completedCount}/{completionSummary.totalCount}</span>
          </div>
        )}

        {task.rating != null && task.rating > 0 && (
          <div className="flex items-center gap-0.5">
            {Array.from({ length: task.rating }).map((_, i) => (
              <Star key={i} size={9} className="text-[#D97706] fill-[#D97706]" />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
