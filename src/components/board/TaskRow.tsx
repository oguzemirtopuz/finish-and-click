import { useState } from 'react'
import { ChevronRight, Pencil, Trash2, Plus, MessageSquare, ExternalLink, GripVertical } from 'lucide-react'
import type { Task } from '../../types/db'
import { supabase, updateTask, deleteTask, recalculateProgress, insertTask } from '../../lib/supabase'
import { toast } from 'sonner'
import { useBoardStore, type ColumnDef } from '../../lib/store'
import {
  getEffectiveTaskProgress,
  getEffectiveTaskStatus,
  getTaskCompletionSummary,
  isSharedWorkspace,
  updateTaskStatusForContext,
} from '../../lib/taskStatus'
import { StatusCell } from '../cells/StatusCell'
import { TimelineCell } from '../cells/TimelineCell'
import { RatingCell } from '../cells/RatingCell'
import { ProgressCell } from '../cells/ProgressCell'
import { PriorityCell } from '../cells/PriorityCell'
import { ResponsibleCell } from '../cells/ResponsibleCell'
import { BudgetCell } from '../cells/BudgetCell'
import { SubTaskRow } from './SubTaskRow'
import { STRIPE_W, CHECKBOX_W, GRIP_W } from './columns'
import { DropdownPortal } from '../ui/DropdownPortal'
import { cn } from '../../lib/utils'
import { useSortable, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useDroppable } from '@dnd-kit/core'

interface Props {
  task: Task
  subtasks: Task[]
  groupColor: string
  columns: ColumnDef[]
}

export function TaskRow({ task, subtasks, groupColor, columns }: Props) {
  const { upsertTask, setSelectedTaskId, commentCounts, workspaces, activeWorkspaceId, groups, tasks, setTasks, members, currentUserId, taskUserStatuses } = useBoardStore()
  const shared = isSharedWorkspace(workspaces, activeWorkspaceId)
  const effectiveStatus = getEffectiveTaskStatus(task, shared, currentUserId, taskUserStatuses)
  const effectiveProgress = getEffectiveTaskProgress(task, subtasks, shared, currentUserId, taskUserStatuses)
  const completionSummary = shared ? getTaskCompletionSummary(task.id, members, taskUserStatuses) : null
  const hasNote = !!(task.notes && task.notes.trim()) || (commentCounts[task.id] ?? 0) > 0
  const [expanded, setExpanded] = useState(false)
  const [title, setTitle] = useState(task.title)
  const [editingTitle, setEditingTitle] = useState(false)
  const [addingSubtask, setAddingSubtask] = useState(false)
  const [subTitle, setSubTitle] = useState('')
  const [isMoving, setIsMoving] = useState(false)

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: task.id })

  const { setNodeRef: setDroppableRef, isOver } = useDroppable({
    id: task.id
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  const otherWorkspaces = workspaces.filter(w => w.id !== activeWorkspaceId)
  const otherGroups = groups.filter(g => g.id !== task.group_id)

  async function handleMoveToGroup(targetGroupId: string) {
    if (!window.confirm('Are you sure you want to move the task to this group?')) return
    try {
      setIsMoving(true)
      const { moveTaskToGroup } = await import('../../lib/supabase')
      await moveTaskToGroup(task.id, targetGroupId)
      
      const updatedTasks = tasks.map(t => {
        if (t.id === task.id) return { ...t, group_id: targetGroupId, parent_id: null }
        if (t.parent_id === task.id) return { ...t, group_id: targetGroupId }
        return t
      })
      setTasks(updatedTasks)
      toast.success('Task moved')
    } catch (err: any) {
      toast.error('Error moving task: ' + err.message)
    } finally {
      setIsMoving(false)
    }
  }

  async function handleMoveToWorkspace(targetWsId: string) {
    const ws = workspaces.find(w => w.id === targetWsId)
    if (!window.confirm(`Are you sure you want to move the task to workspace "${ws?.name}"?`)) return
    try {
      setIsMoving(true)
      const { moveTaskToWorkspace } = await import('../../lib/supabase')
      await moveTaskToWorkspace(task.id, targetWsId)
      
      setTasks(tasks.filter(t => t.id !== task.id && t.parent_id !== task.id))
      toast.success('Task moved to another workspace')
    } catch (err: any) {
      toast.error('Error moving task: ' + err.message)
    } finally {
      setIsMoving(false)
    }
  }

  async function handleMoveToParent(parentId: string) {
    if (!window.confirm('Are you sure you want to move the task under this task?')) return
    try {
      setIsMoving(true)
      const { moveTaskToParent, recalculateProgress } = await import('../../lib/supabase')
      await moveTaskToParent(task.id, parentId)
      
      const parentTask = tasks.find(t => t.id === parentId)
      const updatedTasks = tasks.map(t => {
        if (t.id === task.id) return { ...t, parent_id: parentId, group_id: parentTask?.group_id ?? t.group_id }
        if (t.parent_id === task.id) return { ...t, group_id: parentTask?.group_id ?? t.group_id }
        return t
      })
      setTasks(updatedTasks)
      await recalculateProgress(parentId)
      toast.success('Task moved as subtask')
    } catch (err: any) {
      toast.error('Error moving task: ' + err.message)
    } finally {
      setIsMoving(false)
    }
  }

  async function update<K extends keyof Task>(field: K, value: Task[K]) {
    upsertTask({ ...task, [field]: value })
    await updateTask(task.id, { [field]: value } as Partial<Task>)
  }

  async function handleResponsible(value: string | null) {
    try {
      const store = useBoardStore.getState()
      const currentWs = store.workspaces.find(w => w.id === store.activeWorkspaceId)
      upsertTask({ ...task, assigned_to: value })
      await updateTask(task.id, { assigned_to: value })

      if (value === 'Shared') {
        if (!currentWs || currentWs.type !== 'personal') return
        const { ensureSharedWorkspace, moveTaskToWorkspace, supabase } = await import('../../lib/supabase')
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          toast.error("Please log in.")
          return
        }
        const targetName = `${currentWs.name} - Shared`
        const sharedWorkspaces = store.workspaces.filter(w => w.type === 'shared')
        let targetWs = sharedWorkspaces.find(w => w.name === targetName)
        if (!targetWs) {
          if (sharedWorkspaces.length > 0) {
            const useExisting = window.confirm(
              `"${targetName}" There is no shared workspace named.\n\n` +
              `Would you like to use one of the existing shared workspaces?\n\n` +
              `Or create a new "${targetName}" workspace for this task?`
            )
            if (useExisting) targetWs = sharedWorkspaces[0]
          } else {
            const createNew = window.confirm(
              `You are about to move the task to a shared workspace.\n\n` +
              `Create a new "${targetName}" shared workspace for this task?`
            )
            if (!createNew) {
              upsertTask({ ...task, assigned_to: null })
              await updateTask(task.id, { assigned_to: null })
              return
            }
          }
        }
        if (!targetWs) targetWs = await ensureSharedWorkspace(currentWs.id, user.id)
        if (!targetWs) throw new Error("Target workspace could not be determined.")
        await moveTaskToWorkspace(task.id, targetWs.id)
        store.setTasks(store.tasks.filter(t => t.id !== task.id))
        toast.success(`Task "${task.title}" successfully moved to workspace "${targetWs.name}".`)
      }
    } catch (err: any) {
      console.error("Migration error:", err)
      toast.error("An error occurred: " + err.message)
    }
  }


  async function handleStatus(status: string) {
    try {
      await updateTaskStatusForContext(task, status as Task['status'], subtasks)
    } catch (err: any) {
      toast.error('Durum güncellenemedi: ' + (err?.message || 'Bilinmeyen hata'))
    }
  }
  async function commitTitle() {
    setEditingTitle(false)
    if (title === task.title) return
    if (!title.trim()) { setTitle(task.title); return }
    upsertTask({ ...task, title })
    await updateTask(task.id, { title })
  }

  async function handleDelete() {
    if (!window.confirm('Are you sure you want to delete this task?')) return
    try {
      await deleteTask(task.id)
      toast.success('Task deleted')
    } catch (err: any) {
      toast.error('Error deleting task: ' + err.message)
    }
  }

  async function addSubtask() {
    const trimmed = subTitle.trim()
    setAddingSubtask(false)
    setSubTitle('')
    if (!trimmed) return
    const { data: { user } } = await supabase.auth.getUser()
    const newSub = await insertTask({
      group_id: task.group_id,
      parent_id: task.id,
      title: trimmed,
      status: 'todo',
      priority: 'medium',
      assigned_to: null,
      start_date: null,
      end_date: null,
      rating: null,
      numeric_value: null,
      progress: 0,
      order: subtasks.length,
      created_by: user?.id || null,
    })
    upsertTask(newSub)
    setExpanded(true)
    await recalculateProgress(task.id)
  }

  const hasSubtasks = subtasks.length > 0
  const visibleCols = columns.filter((c) => c.visible)

  function renderCell(col: ColumnDef) {
    switch (col.id) {
      case 'status':
        return (
          <div className="flex items-center justify-center w-full h-full">
            <StatusCell
              value={effectiveStatus}
              onChange={handleStatus}
              completionSummary={completionSummary}
            />
          </div>
        )
      case 'assignee':
        return (
          <div className="flex items-center justify-center w-full">
            <ResponsibleCell value={task.assigned_to} onChange={handleResponsible} />
          </div>
        )
      case 'timeline':
        return (
          <div className="flex items-center justify-center w-full">
            <TimelineCell
              startDate={task.start_date}
              endDate={task.end_date}
              onChange={(s, e) => { update('start_date', s); update('end_date', e) }}
            />
          </div>
        )
      case 'priority':
        return (
          <div className="flex items-center justify-center w-full h-full">
            <PriorityCell value={task.priority ?? 'medium'} onChange={(v) => update('priority', v as Task['priority'])} />
          </div>
        )
      case 'progress':
        return (
          <div className="flex items-center justify-center w-full">
            <ProgressCell value={effectiveProgress} />
          </div>
        )
      case 'rating':
        return (
          <div className="flex items-center justify-center w-full">
            <RatingCell value={task.rating} onChange={(v) => update('rating', v)} />
          </div>
        )
      case 'budget':
        return (
          <div className="flex items-center justify-center w-full">
            <BudgetCell value={task.numeric_value} onChange={(v) => update('numeric_value', v)} />
          </div>
        )
      case 'notes':
        return (
          <div className="flex items-center justify-center w-full">
            <button
              onClick={() => setSelectedTaskId(task.id)}
              className={cn(
                'p-1.5 rounded transition-colors cursor-pointer',
                hasNote
                  ? 'text-[#D97706] bg-[#D97706]/10 hover:bg-[#D97706]/20'
                  : 'text-[#8A8A82] hover:bg-[#232320] hover:text-[#EDEDEA]'
              )}
              title={hasNote ? 'View Note' : 'Add Note'}
            >
              <MessageSquare size={15} fill={hasNote ? 'currentColor' : 'none'} />
            </button>
          </div>
        )
      default:
        return <div className="w-full" />
    }
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      <div
        ref={setDroppableRef}
        className={cn(
          'flex items-stretch border-b border-[#242420] transition-colors group/row bg-[#1A1A18] relative h-11',
          'hover:bg-[#21211E]',
          expanded && 'bg-[#1E1E1B]',
          isOver && 'ring-1 ring-[#D97706] ring-inset bg-[#D97706]/10'
        )}
      >
        <div className={cn(
          'md:sticky md:left-0 md:z-10 flex items-stretch',
          'bg-[#1A1A18] group-hover/row:bg-[#21211E]',
          expanded && 'bg-[#1E1E1B]',
          isOver && 'bg-[#D97706]/10'
        )}>
          <div
            className="shrink-0 transition-opacity"
            style={{ width: STRIPE_W, background: groupColor, opacity: expanded ? 1 : 0 }}
          />

          <div
            {...listeners}
            style={{ width: GRIP_W }}
            className="flex items-center justify-center shrink-0 cursor-grab active:cursor-grabbing text-[#6E6E68] hover:text-[#D97706] transition-colors group-hover/row:opacity-100 opacity-30"
          >
            <GripVertical size={14} />
          </div>

          <div className="flex items-center justify-center shrink-0 border-r border-[#262622]" style={{ width: CHECKBOX_W }}>
            <input
              type="checkbox"
              className="accent-[#D97706] cursor-pointer opacity-0 group-hover/row:opacity-100 transition-opacity"
            />
          </div>

          <div
            className="flex items-center gap-2 shrink-0 px-3 min-w-0 overflow-hidden border-r border-[#262622]"
            style={{ width: visibleCols.find((c) => c.id === 'title')?.width ?? 300 }}
          >
            <button
              onClick={() => setExpanded((v) => !v)}
              className="p-0.5 rounded hover:bg-[#232320] shrink-0 transition-colors cursor-pointer"
              aria-label={expanded ? 'Collapse subtasks' : 'Expand subtasks'}
            >
              <ChevronRight size={13} className={cn('text-[#8A8A82] transition-transform', expanded && 'rotate-90 text-[#EDEDEA]')} />
            </button>

            {editingTitle ? (
              <input
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => e.key === 'Enter' && commitTitle()}
                maxLength={255}
                className="flex-1 outline-none text-[13px] bg-[#1C1C1A] text-[#EDEDEA] border border-[#D97706] rounded px-2 py-0.5"
              />
            ) : (
              <span
                onDoubleClick={() => setEditingTitle(true)}
                onClick={() => setSelectedTaskId(task.id)}
                className="flex-1 text-[13px] text-[#EDEDEA] truncate font-medium cursor-pointer hover:text-[#D97706] transition-colors"
              >
                {task.title}
              </span>
            )}

            <button
              onClick={() => setEditingTitle(true)}
              className="shrink-0 text-[#8A8A82] hover:text-[#EDEDEA] opacity-0 group-hover/row:opacity-100 transition-opacity cursor-pointer"
              aria-label="Edit title"
            >
              <Pencil size={11} />
            </button>

            {hasNote && (
              <button
                onClick={() => setSelectedTaskId(task.id)}
                className="shrink-0 text-[#D97706] hover:text-[#F59E0B] transition-colors cursor-pointer"
                title="Has Note/Comment"
              >
                <MessageSquare size={12} />
              </button>
            )}

            <button
              onClick={handleDelete}
              className="shrink-0 text-[#8A8A82] hover:text-[#F2A6A0] opacity-0 group-hover/row:opacity-100 transition-opacity cursor-pointer"
              title="Delete Task"
            >
              <Trash2 size={11} />
            </button>

            <DropdownPortal
              trigger={
                <button
                  disabled={isMoving}
                  className={cn(
                    'shrink-0 text-[#8A8A82] hover:text-[#EDEDEA] opacity-0 group-hover/row:opacity-100 transition-opacity cursor-pointer',
                    isMoving && 'animate-pulse'
                  )}
                  title="Move to Group/Workspace"
                >
                  <ExternalLink size={11} />
                </button>
              }
              width={220}
            >
              <div className="max-h-64 overflow-y-auto">
                <div className="px-3 py-1.5 border-b border-[#242420]">
                  <span className="text-[11px] font-semibold text-[#8A8A82]">Move to which group?</span>
                </div>
                <div className="p-1">
                  {otherGroups.length === 0 && otherWorkspaces.length === 0 && (
                    <div className="px-2.5 py-2 text-xs text-[#8A8A82]">No other target found.</div>
                  )}
                  {otherGroups.map(g => (
                    <button
                      key={g.id}
                      onMouseDown={(e) => { e.preventDefault(); handleMoveToGroup(g.id) }}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs text-[#EDEDEA] hover:bg-[#232320] rounded transition-colors text-left cursor-pointer"
                    >
                      <span className="truncate pr-2">↳ {g.name}</span>
                    </button>
                  ))}

                  <div className="px-2.5 py-1 mt-1 border-t border-[#242420]">
                    <span className="text-[11px] font-semibold text-[#8A8A82]">Under which task?</span>
                  </div>
                  {groups.map(g => {
                    const groupTasks = tasks.filter(t => t.group_id === g.id && !t.parent_id && t.id !== task.id)
                    if (groupTasks.length === 0) return null
                    return (
                      <div key={g.id}>
                        <div className="px-2.5 py-1 text-[10px] text-[#8A8A82] font-medium bg-[#141413]">{g.name}</div>
                        {groupTasks.map(gt => (
                          <button
                            key={gt.id}
                            onMouseDown={(e) => { e.preventDefault(); handleMoveToParent(gt.id) }}
                            className="w-full flex items-center justify-between px-3 py-1.5 text-[11.5px] text-[#EDEDEA] hover:bg-[#232320] rounded transition-colors text-left cursor-pointer"
                          >
                            <span className="truncate">→ {gt.title}</span>
                          </button>
                        ))}
                      </div>
                    )
                  })}

                  {otherWorkspaces.length > 0 && (
                    <>
                      <div className="px-2.5 py-1 mt-1 border-t border-[#242420]">
                        <span className="text-[11px] font-semibold text-[#8A8A82]">Other Workspaces</span>
                      </div>
                      {otherWorkspaces.map(ws => (
                        <button
                          key={ws.id}
                          onMouseDown={(e) => { e.preventDefault(); handleMoveToWorkspace(ws.id) }}
                          className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs text-[#EDEDEA] hover:bg-[#232320] rounded transition-colors text-left cursor-pointer"
                        >
                          <span className="truncate pr-2">{ws.name}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#232320] text-[#A6A69E] font-medium shrink-0">
                            {ws.type === 'personal' ? 'Personal' : 'Shared'}
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </DropdownPortal>

            {hasSubtasks && (
              <button
                onClick={() => setExpanded((v) => !v)}
                className="shrink-0 text-[10.5px] font-medium text-[#A6A69E] bg-[#232320] border border-[#2B2B27] px-1.5 py-0.5 rounded-[2px] leading-none tabular-nums cursor-pointer"
              >
                {subtasks.length}
              </button>
            )}
          </div>
        </div>

        {visibleCols.filter((c) => c.id !== 'title').map((col, idx, arr) => (
          <div
            key={col.id}
            style={{ width: col.width }}
            className={cn(
              'shrink-0 flex items-center justify-center px-1.5',
              idx < arr.length - 1 && 'border-r border-[#262622]'
            )}
          >
            <div className="w-full h-full flex items-center justify-center">
              {renderCell(col)}
            </div>
          </div>
        ))}

        <div style={{ width: STRIPE_W }} className="shrink-0 bg-transparent" />
      </div>

      {expanded && (
        <SortableContext items={subtasks.map(s => s.id)} strategy={verticalListSortingStrategy}>
          {subtasks.map((sub, i) => (
            <SubTaskRow key={sub.id} task={sub} isLast={i === subtasks.length - 1 && !addingSubtask} />
          ))}

          <div className="flex items-stretch border-b border-[#242420] bg-[#181816]">
            <div style={{ width: STRIPE_W, background: groupColor, opacity: 0.35 }} className="shrink-0" />
            <div className="relative shrink-0" style={{ width: CHECKBOX_W }}>
              <div className="absolute left-[50%] top-0 h-[50%] w-px bg-[#2B2B27]" />
              <div className="absolute left-[50%] top-[50%] h-px bg-[#2B2B27]" style={{ width: '50%' }} />
            </div>

            {addingSubtask ? (
              <div className="flex items-center gap-2 flex-1 pl-3 pr-4 py-2">
                <input
                  autoFocus
                  value={subTitle}
                  onChange={(e) => setSubTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addSubtask()
                    if (e.key === 'Escape') { setAddingSubtask(false); setSubTitle('') }
                  }}
                  onBlur={addSubtask}
                  maxLength={255}
                  placeholder="Subitem title..."
                  className="flex-1 text-xs outline-none border-b border-[#D97706] py-0.5 bg-transparent placeholder:text-[#8A8A82] text-[#EDEDEA]"
                />
              </div>
            ) : (
              <button
                onClick={() => setAddingSubtask(true)}
                className="flex items-center gap-1.5 pl-3 pr-4 py-2 text-xs text-[#8A8A82] hover:text-[#EDEDEA] hover:bg-[#1C1C1A] transition-colors w-full cursor-pointer"
              >
                <Plus size={12} />
                Add subitem
              </button>
            )}
          </div>
        </SortableContext>
      )}
    </div>
  )
}
