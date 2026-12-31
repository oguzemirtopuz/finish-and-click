import { useState, useMemo } from 'react'
import { useBoardStore } from '../../lib/store'
import { GroupRow } from './GroupRow'
import { KanbanView } from './KanbanView'
import { Toolbar } from './Toolbar'
import { ViewTabs } from './ViewTabs'
import { TaskDetailSidebar } from './TaskDetailSidebar'
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import {
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable'
import { updateTasksOrder, recalculateProgress } from '../../lib/supabase'
import { toast } from 'sonner'
import { LayoutList } from 'lucide-react'

export function BoardView() {
  const { groups, tasks, setTasks, viewMode, sortColumn, sortDirection } = useBoardStore()
  const [search, setSearch] = useState('')
  const [activeId, setActiveId] = useState<string | null>(null)

  // Dokunmatik cihazlarda kaydırma ile sürüklemeyi ayırt etmek için gecikme eklendi
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 250,
        tolerance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const filteredTasks = useMemo(() => {
    let result = [...tasks]
    
    // Search filter
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter((t) => t.title.toLowerCase().includes(q))
    }

    // Sort logic (only if not dragging, or we might want to disable sort during drag)
    if (sortColumn && !activeId) {
      result.sort((a, b) => {
        let valA: any = (a as any)[sortColumn]
        let valB: any = (b as any)[sortColumn]
        
        if (valA === valB) return 0
        if (valA === null || valA === undefined) return 1
        if (valB === null || valB === undefined) return -1
        
        const res = valA < valB ? -1 : 1
        return sortDirection === 'asc' ? res : -res
      })
    } else {
      // Default order by 'order' field
      result.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    }

    return result
  }, [tasks, search, sortColumn, sortDirection, activeId])

  function tasksForGroup(groupId: string) {
    return filteredTasks.filter((t) => t.group_id === groupId)
  }

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string)
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    setActiveId(null)

    if (!over) return

    const activeId = active.id as string
    const overId = over.id as string

    if (activeId === overId) return

    const activeTask = tasks.find(t => t.id === activeId)
    if (!activeTask) return

    // Find destination
    let overTask = tasks.find(t => t.id === overId)
    let overGroup = groups.find(g => g.id === overId)

    let newGroupId = activeTask.group_id
    let newParentId = activeTask.parent_id

    if (overGroup) {
      newGroupId = overGroup.id
      newParentId = null
    } else if (overTask) {
      newGroupId = overTask.group_id
      newParentId = overTask.parent_id
    }

    const oldTasks = [...tasks]
    
    // Simple reorder logic for now
    const itemsInSameContext = tasks.filter(t => 
      t.group_id === newGroupId && t.parent_id === newParentId
    ).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))

    let overIndex = itemsInSameContext.findIndex(t => t.id === overId)

    if (overIndex === -1 && overGroup) overIndex = itemsInSameContext.length

    // Update local state immediately for responsiveness
    const updatedTasks = tasks.map(t => {
      if (t.id === activeId) {
        return { ...t, group_id: newGroupId, parent_id: newParentId }
      }
      return t
    })

    // Re-calculate orders
    const finalItems = itemsInSameContext.filter(t => t.id !== activeId)
    if (overIndex !== -1) {
      finalItems.splice(overIndex, 0, { ...activeTask, group_id: newGroupId, parent_id: newParentId })
    } else {
      finalItems.push({ ...activeTask, group_id: newGroupId, parent_id: newParentId })
    }

    const tasksWithNewOrder = updatedTasks.map(t => {
      const idx = finalItems.findIndex(fi => fi.id === t.id)
      if (idx !== -1) {
        return { ...t, order: idx }
      }
      return t
    })

    setTasks(tasksWithNewOrder)

    try {
      const updates = finalItems.map((t, idx) => ({
        id: t.id,
        order: idx,
        group_id: newGroupId,
        parent_id: newParentId
      }))
      await updateTasksOrder(updates)
      
      // If moved to/from a parent, recalculate progress
      if (activeTask.parent_id) await recalculateProgress(activeTask.parent_id)
      if (newParentId) await recalculateProgress(newParentId)
      
    } catch (err: any) {
      setTasks(oldTasks)
      toast.error('Error updating order')
    }
  }

  const empty = groups.length === 0

  return (
    <div className="flex flex-col h-full bg-[#141413]">
      <ViewTabs />
      <Toolbar search={search} onSearch={setSearch} />

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex-1 overflow-auto">
          {empty ? (
            <div className="flex flex-col items-center justify-center h-64 text-[#8A8A82] px-4 text-center">
              <LayoutList size={32} className="mb-3 text-[#6E6E68]" strokeWidth={1.6} />
              <p className="text-[15px] font-semibold text-[#EDEDEA] mb-1">No groups yet</p>
              <p className="text-[13px] text-[#A6A69E]">Click "New Group" in the toolbar to add your first section.</p>
            </div>
          ) : viewMode === 'kanban' ? (
            <KanbanView />
          ) : (
            <div className="p-4 md:px-7 md:py-5 flex flex-col gap-6 w-fit min-w-full">
              {groups.map((group) => (
                <GroupRow
                  key={group.id}
                  group={group}
                  tasks={tasksForGroup(group.id)}
                  allTasks={filteredTasks}
                />
              ))}
            </div>
          )}
        </div>
        <DragOverlay>
          {activeId ? (
            <div className="bg-[#1C1C1A] px-3.5 py-2.5 rounded border border-[#D97706] shadow-[0_12px_28px_rgba(0,0,0,0.5)] text-[#EDEDEA] text-sm font-medium">
              {tasks.find(t => t.id === activeId)?.title}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      <TaskDetailSidebar />
    </div>
  )
}
