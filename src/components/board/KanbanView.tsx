import { useState } from 'react'
import {
  DndContext, DragOverlay, PointerSensor, TouchSensor, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useBoardStore } from '../../lib/store'
import {
  getEffectiveTaskStatus,
  isSharedWorkspace,
  updateTaskStatusForContext,
} from '../../lib/taskStatus'
import { STATUS_CONFIG } from '../cells/StatusCell'
import { KanbanCard } from './KanbanCard'
import type { Task } from '../../types/db'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'

type StatusKey = keyof typeof STATUS_CONFIG
const COLUMNS: StatusKey[] = ['todo', 'in_progress', 'test', 'done', 'stuck', 'waiting']

export function KanbanView() {
  const { tasks, workspaces, activeWorkspaceId, currentUserId, taskUserStatuses } = useBoardStore()
  const [activeTask, setActiveTask] = useState<Task | null>(null)
  const shared = isSharedWorkspace(workspaces, activeWorkspaceId)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } })
  )

  // Only root tasks (parent_id = null)
  const rootTasks = tasks.filter((t) => t.parent_id === null)

  function tasksByStatus(status: string) {
    return rootTasks.filter(
      (t) => getEffectiveTaskStatus(t, shared, currentUserId, taskUserStatuses) === status
    )
  }

  function onDragStart(e: DragStartEvent) {
    setActiveTask(tasks.find((t) => t.id === e.active.id) ?? null)
  }

  async function onDragEnd(e: DragEndEvent) {
    setActiveTask(null)
    const { active, over } = e
    if (!over || active.id === over.id) return

    const task = tasks.find((t) => t.id === active.id)
    if (!task) return

    const currentStatus = getEffectiveTaskStatus(task, shared, currentUserId, taskUserStatuses)

    // over.id is a column id (status name) or another card id
    const overTask = tasks.find((t) => t.id === over.id)
    const newStatus = COLUMNS.includes(over.id as StatusKey)
      ? (over.id as StatusKey)
      : overTask
        ? (getEffectiveTaskStatus(overTask, shared, currentUserId, taskUserStatuses) as StatusKey)
        : undefined

    if (!newStatus || newStatus === currentStatus) return

    const subtasks = tasks.filter((t) => t.parent_id === task.id)
    try {
      await updateTaskStatusForContext(task, newStatus, subtasks)
    } catch (err: any) {
      toast.error('Durum güncellenemedi: ' + (err?.message || 'Bilinmeyen hata'))
    }
  }

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div className="flex gap-4 p-4 md:p-6 h-full overflow-x-auto items-start snap-x snap-mandatory custom-scrollbar">
        {COLUMNS.map((col) => {
          const cfg = STATUS_CONFIG[col]
          const colTasks = tasksByStatus(col)

          return (
            <SortableContext
              key={col}
              id={col}
              items={colTasks.map((t) => t.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="flex flex-col w-[85vw] md:w-64 flex-shrink-0 snap-center md:snap-align-none">
                {/* Column header */}
                <div className="flex items-center gap-2 mb-3 px-1">
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: cfg.bg }} />
                  <span className="text-[13px] font-bold text-gray-200">{cfg.label}</span>
                  <span
                    className="text-[11px] font-bold px-1.5 py-0.5 rounded-full text-white ml-auto"
                    style={{ background: cfg.bg + 'cc' }}
                  >
                    {colTasks.length}
                  </span>
                </div>

                {/* Drag-drop area */}
                <div
                  id={col}
                  className="flex flex-col gap-2 min-h-[80px] p-2 rounded-xl bg-[#20263c] border-2 border-dashed border-transparent transition-colors"
                  style={{ '--drop-color': cfg.bg } as React.CSSProperties}
                >
                  {colTasks.map((task) => (
                    <KanbanCard key={task.id} task={task} />
                  ))}

                  {colTasks.length === 0 && (
                    <div className="flex items-center justify-center h-16 text-xs text-gray-400 italic">
                      No tasks
                    </div>
                  )}
                </div>

                {/* + Add */}
                <button className="flex items-center gap-1.5 mt-2 px-2 py-1.5 text-xs text-gray-500 hover:text-white hover:bg-[#20263c] rounded-lg transition-colors w-full">
                  <Plus size={12} />
                  Add task
                </button>
              </div>
            </SortableContext>
          )
        })}
      </div>

      <DragOverlay>
        {activeTask && (
          <div className="rotate-2 opacity-90">
            <KanbanCard task={activeTask} overlay />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
