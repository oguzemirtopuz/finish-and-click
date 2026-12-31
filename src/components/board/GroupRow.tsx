import { useState } from 'react'
import { ChevronDown, ChevronRight, Plus, Pencil, Trash2, ExternalLink } from 'lucide-react'
import type { Task, TaskGroup } from '../../types/db'
import { useBoardStore } from '../../lib/store'
import { supabase, insertTask, updateGroup, deleteGroup, moveGroupToWorkspace } from '../../lib/supabase'
import { DropdownPortal } from '../ui/DropdownPortal'
import { TaskRow } from './TaskRow'
import { SummaryRow } from './SummaryRow'
import { STRIPE_W, CHECKBOX_W, GRIP_W } from './columns'
import { cn } from '../../lib/utils'
import { toast } from 'sonner'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'

interface Props {
  group: TaskGroup
  tasks: Task[]
  allTasks: Task[]
}

export function GroupRow({ group, tasks, allTasks }: Props) {
  const [isEditingName, setIsEditingName] = useState(false)
  const [tempName, setTempName] = useState(group.name)
  const [isMoving, setIsMoving] = useState(false)
  const [adding, setAdding] = useState(false)
  const [newTitle, setNewTitle] = useState('')

  const { setNodeRef, isOver } = useDroppable({
    id: group.id,
  })

  const { workspaces, activeWorkspaceId, setActiveWorkspace, columns, collapsedGroups, toggleCollapse, updateColumnWidth } = useBoardStore()

  const collapsed = collapsedGroups.has(group.id)
  const otherWorkspaces = workspaces.filter(w => w.id !== activeWorkspaceId)

  const rootTasks = tasks.filter((t) => t.parent_id === null).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const visibleCols = columns.filter((c) => c.visible)

  // Resizer state
  const [resizingCol, setResizingCol] = useState<string | null>(null)

  function onResizeStart(e: React.MouseEvent, colId: string, currentWidth: number) {
    e.preventDefault()
    e.stopPropagation()
    setResizingCol(colId)

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - e.clientX
      const newWidth = Math.max(50, currentWidth + delta)
      updateColumnWidth(colId, newWidth)
    }

    const onMouseUp = () => {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
      setResizingCol(null)
    }

    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
  }

  function getSubtasks(parentId: string) {
    return allTasks.filter((t) => t.parent_id === parentId).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  }

  async function addTask() {
    if (!newTitle.trim()) { setAdding(false); return }
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const t = await insertTask({
        group_id: group.id, parent_id: null,
        title: newTitle.trim(),
        status: 'todo', priority: 'medium',
        assigned_to: null, start_date: null, end_date: null,
        rating: null, numeric_value: null, progress: 0,
        order: rootTasks.length,
        created_by: user?.id || null,
      })
      useBoardStore.getState().upsertTask(t)
      setNewTitle('')
      setAdding(false)
      toast.success('Task added')
    } catch (err: any) {
      toast.error(err.message || 'Error adding task')
    }
  }

  async function handleRename() {
    if (!tempName.trim() || tempName === group.name) {
      setIsEditingName(false)
      setTempName(group.name)
      return
    }
    await updateGroup(group.id, { name: tempName.trim() })
    setIsEditingName(false)
  }

  async function handleDelete() {
    if (!window.confirm(`Are you sure you want to delete group "${group.name}" and all its tasks?`)) return
    try {
      await deleteGroup(group.id)
      toast.success('Group deleted successfully')
    } catch (err: any) {
      toast.error('Error deleting group: ' + err.message)
    }
  }

  async function handleMove(targetId: string) {
    const target = workspaces.find(w => w.id === targetId)
    if (!target) return

    if (!window.confirm(`Are you sure you want to move group "${group.name}" to workspace "${target.name}"?`)) return

    try {
      setIsMoving(true)
      await moveGroupToWorkspace(group.id, targetId)

      const store = useBoardStore.getState()
      store.setGroups(store.groups.filter(g => g.id !== group.id))

      if (window.confirm(`Group moved! Do you want to go to workspace "${target.name}"?`)) {
        setActiveWorkspace(targetId)
      }
      toast.success('Group moved successfully')
    } catch (err: any) {
      console.error("Move group failed:", err)
      toast.error(err.message || "Error moving group.")
    } finally {
      setIsMoving(false)
    }
  }

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'mb-2 group/outer transition-colors rounded',
        isOver && 'bg-[#D97706]/10 ring-1 ring-[#D97706]/60'
      )}
    >
      {/* Grup başlığı */}
      <div className="flex items-center gap-2 mb-2 px-1 group overflow-hidden pb-2 border-b border-[#2B2B27]">
        <button
          onClick={() => toggleCollapse(group.id)}
          className="p-0.5 rounded hover:bg-[#232320] transition-colors shrink-0 cursor-pointer text-[#A6A69E] hover:text-[#EDEDEA]"
          aria-label={collapsed ? 'Expand group' : 'Collapse group'}
        >
          {collapsed
            ? <ChevronRight size={16} />
            : <ChevronDown size={16} />
          }
        </button>
        <div className="w-2 h-2 rounded-[2px] shrink-0" style={{ background: group.color }} />

        {isEditingName ? (
          <input
            autoFocus
            value={tempName}
            onChange={(e) => setTempName(e.target.value)}
            onBlur={handleRename}
            onKeyDown={(e) => e.key === 'Enter' && handleRename()}
            maxLength={255}
            className="font-heading font-bold text-[#EDEDEA] text-[15px] outline-none border-b border-[#D97706] bg-transparent px-1 min-w-0"
          />
        ) : (
          <div className="flex items-center gap-2 group/title min-w-0">
            <span
              onDoubleClick={() => setIsEditingName(true)}
              className="font-heading font-bold text-[#EDEDEA] text-[15px] hover:text-[#D97706] cursor-text block whitespace-nowrap transition-colors"
            >
              {group.name}
            </span>
            <button
              onClick={() => setIsEditingName(true)}
              className="opacity-0 group-hover/title:opacity-100 transition-opacity text-[#8A8A82] hover:text-[#EDEDEA] shrink-0 cursor-pointer"
              aria-label="Rename group"
            >
              <Pencil size={12} />
            </button>
          </div>
        )}

        <button
          onClick={handleDelete}
          className="ml-1 text-[#8A8A82] hover:text-[#F2A6A0] opacity-0 group-hover:opacity-100 transition-opacity shrink-0 cursor-pointer"
          title="Delete Group"
        >
          <Trash2 size={13} />
        </button>

        {/* Başka çalışma alanına taşı */}
        <DropdownPortal
          trigger={
            <button
              disabled={isMoving}
              className={cn(
                'ml-1 p-1 text-[#8A8A82] hover:text-[#EDEDEA] opacity-0 group-hover:opacity-100 transition-opacity rounded hover:bg-[#232320] shrink-0 cursor-pointer',
                isMoving && 'animate-pulse'
              )}
              title="Move to another workspace"
            >
              <ExternalLink size={13} />
            </button>
          }
          width={220}
        >
          <div className="px-3 py-1.5 border-b border-[#242420]">
            <span className="text-[11px] font-semibold text-[#8A8A82]">Move to which workspace?</span>
          </div>
          <div className="p-1">
            {otherWorkspaces.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-[#8A8A82]">No other workspaces found.</div>
            ) : (
              otherWorkspaces.map(ws => (
                <button
                  key={ws.id}
                  onMouseDown={(e) => { e.preventDefault(); handleMove(ws.id) }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs text-[#EDEDEA] hover:bg-[#232320] rounded transition-colors text-left cursor-pointer"
                >
                  <span className="truncate pr-2">{ws.name}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#232320] text-[#A6A69E] font-medium">
                    {ws.type === 'personal' ? 'Personal' : 'Shared'}
                  </span>
                </button>
              ))
            )}
          </div>
        </DropdownPortal>

        <span className="text-xs text-[#8A8A82] whitespace-nowrap shrink-0 ml-auto tabular-nums">
          {rootTasks.length} items
        </span>
      </div>

      {!collapsed && (
        <div className="w-fit inline-flex flex-col overflow-visible bg-[#1A1A18] border border-[#2B2B27] rounded">
          {/* Sütun başlıkları */}
          <div className="flex items-stretch text-[11px] font-medium text-[#A6A69E] border-b border-[#2B2B27] bg-[#21211E] rounded-t select-none sticky top-0 z-30">
            <div className="md:sticky md:left-0 md:z-10 flex items-stretch bg-[#21211E] rounded-tl">
              <div style={{ width: STRIPE_W }} className="shrink-0 self-stretch" />
              <div style={{ width: GRIP_W }} className="shrink-0" />
              <div style={{ width: CHECKBOX_W }} className="shrink-0 border-r border-[#262622]" />
              {visibleCols.find((c) => c.id === 'title') && (
                <div
                  style={{ width: visibleCols.find((c) => c.id === 'title')!.width }}
                  className="shrink-0 py-2 flex items-center gap-1 px-3 justify-start text-left relative border-r border-[#262622]"
                >
                  {visibleCols.find((c) => c.id === 'title')!.label}
                  <div
                    onMouseDown={(e) => onResizeStart(e, 'title', visibleCols.find((c) => c.id === 'title')!.width)}
                    className="absolute right-[-12px] top-0 w-[24px] h-full cursor-col-resize z-20 group/handle flex justify-center"
                  >
                    <div
                      className={cn(
                        'w-[2px] h-full transition-colors',
                        resizingCol === 'title' ? 'bg-[#D97706]' : 'bg-transparent group-hover/handle:bg-[#D97706]/60'
                      )}
                    />
                  </div>
                </div>
              )}
            </div>
            {visibleCols.filter((c) => c.id !== 'title').map((col, idx, arr) => (
              <div
                key={col.id}
                style={{ width: col.width }}
                className={cn(
                  'shrink-0 py-2 flex items-center gap-1 px-2 group/resizer relative',
                  idx < arr.length - 1 && 'border-r border-[#262622]',
                  col.id === 'title' ? 'justify-start text-left' : 'justify-center text-center'
                )}
              >
                {col.label}
                <div
                  onMouseDown={(e) => onResizeStart(e, col.id, col.width)}
                  className="absolute right-[-12px] top-0 w-[24px] h-full cursor-col-resize z-20 group/handle flex justify-center"
                >
                  <div
                    className={cn(
                      'w-[2px] h-full transition-colors',
                      resizingCol === col.id ? 'bg-[#D97706]' : 'bg-transparent group-hover/handle:bg-[#D97706]/60'
                    )}
                  />
                </div>
              </div>
            ))}
            <div style={{ width: STRIPE_W }} className="shrink-0 bg-transparent rounded-tr" />
          </div>

          <SortableContext items={rootTasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
            {rootTasks.length === 0 && (
              <div className="py-6 text-center text-xs text-[#8A8A82] border-b border-[#242420] bg-[#1A1A18]">
                No tasks in this group yet
              </div>
            )}
            {rootTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                subtasks={getSubtasks(task.id)}
                groupColor={group.color}
                columns={columns}
              />
            ))}
          </SortableContext>

          <SummaryRow tasks={tasks} columns={columns} groupColor={group.color} />

          {/* Yeni görev ekleme satırı */}
          <div className="bg-[#1A1A18] rounded-b flex items-stretch">
            <div className="md:sticky md:left-0 md:z-10 flex items-stretch bg-[#1A1A18] rounded-bl">
              <div style={{ width: STRIPE_W }} className="shrink-0 self-stretch" />
              <div style={{ width: GRIP_W }} className="shrink-0" />
              <div style={{ width: CHECKBOX_W }} className="shrink-0 border-r border-[#262622]" />
            </div>

            {adding ? (
              <div className="flex items-center gap-2 flex-1 px-3 py-2 bg-[#21211E] rounded-br">
                <input
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addTask()
                    if (e.key === 'Escape') { setAdding(false); setNewTitle('') }
                  }}
                  onBlur={addTask}
                  maxLength={255}
                  placeholder="Task name..."
                  className="flex-1 text-[13px] outline-none border-b border-[#D97706] py-0.5 bg-transparent placeholder:text-[#8A8A82] text-[#EDEDEA]"
                />
              </div>
            ) : (
              <button
                onClick={() => setAdding(true)}
                className="flex items-center gap-1.5 flex-1 px-3 py-2.5 text-[12.5px] text-[#8A8A82] hover:text-[#EDEDEA] hover:bg-[#21211E] transition-colors cursor-pointer rounded-br"
              >
                <Plus size={13} />
                Add item
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
