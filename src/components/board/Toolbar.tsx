import { useState } from 'react'
import { Search, Plus, SlidersHorizontal } from 'lucide-react'
import { useBoardStore } from '../../lib/store'
import { insertGroup } from '../../lib/supabase'
import { DropdownPortal } from '../ui/DropdownPortal'
import { ColumnManager } from './ColumnManager'
import { toast } from 'sonner'

const GROUP_COLORS = ['#D97706', '#2D8A68', '#4573A8', '#B8453B', '#7A6A9B', '#8A8A82']

interface Props {
  search: string
  onSearch: (v: string) => void
}

export function Toolbar({ search, onSearch }: Props) {
  const { activeWorkspaceId, setGroups, groups } = useBoardStore()
  const [adding, setAdding] = useState(false)
  const [groupName, setGroupName] = useState('')

  async function addGroup() {
    if (!groupName.trim() || !activeWorkspaceId) { setAdding(false); return }
    const color = GROUP_COLORS[groups.length % GROUP_COLORS.length]
    try {
      const g = await insertGroup({
        workspace_id: activeWorkspaceId,
        name: groupName.trim(),
        color,
        order: groups.length,
        collapsed: false,
      })
      setGroups([...groups, g])
      setGroupName('')
      setAdding(false)
      toast.success('Group created')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error creating group'
      toast.error(msg)
    }
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 md:px-7 py-2.5 gap-3 bg-[#141413] border-b border-[#242420] shrink-0">
      {/* Sol: Yeni Grup */}
      <div className="flex items-center gap-2">
        {adding ? (
          <input
            autoFocus
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addGroup()
              if (e.key === 'Escape') setAdding(false)
            }}
            onBlur={addGroup}
            placeholder="New Group..."
            className="text-xs bg-[#1C1C1A] text-[#EDEDEA] border border-[#D97706] rounded px-2.5 py-1.5 outline-none w-[160px] sm:w-[200px] placeholder:text-[#8A8A82]"
          />
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-semibold text-[#141413] bg-[#D97706] hover:bg-[#C26A05] rounded cursor-pointer transition-colors whitespace-nowrap"
          >
            <Plus size={14} strokeWidth={2.4} /> New Group
          </button>
        )}
      </div>

      {/* Sağ: Arama, Sıralama ve Sütun Yöneticisi */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex items-center flex-1 sm:flex-none">
          <Search size={13} className="absolute left-2.5 text-[#8A8A82] pointer-events-none" />
          <input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search tasks..."
            aria-label="Search tasks"
            className="h-7 bg-[#1C1C1A] border border-[#2B2B27] text-[#EDEDEA] pl-8 pr-2.5 rounded outline-none w-full sm:w-[190px] text-xs placeholder:text-[#8A8A82] focus:border-[#D97706] transition-colors"
          />
        </div>

        <DropdownPortal
          trigger={
            <button className="flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium text-[#A6A69E] bg-[#1C1C1A] border border-[#2B2B27] hover:text-[#EDEDEA] hover:bg-[#232320] rounded transition-colors cursor-pointer">
              <SlidersHorizontal size={12} />
              <span className="hidden sm:inline">Filter</span>
            </button>
          }
          width={210}
        >
          <div className="p-1">
            <div className="text-[11px] font-semibold text-[#8A8A82] mb-1 px-2.5 py-1 border-b border-[#242420]">
              Sort By
            </div>
            {[
              { label: 'Name (A-Z)', col: 'title', dir: 'asc' as const },
              { label: 'Status', col: 'status', dir: 'asc' as const },
              { label: 'Priority', col: 'priority', dir: 'asc' as const },
              { label: 'Creation Date', col: 'created_at', dir: 'desc' as const },
            ].map(({ label, col, dir }) => (
              <button
                key={label}
                onClick={() => useBoardStore.getState().setSorting(col, dir)}
                className="w-full text-left px-2.5 py-1.5 text-[12.5px] text-[#EDEDEA] hover:bg-[#232320] rounded cursor-pointer transition-colors"
              >
                {label}
              </button>
            ))}
            <div className="border-t border-[#242420] my-1" />
            <button
              onClick={() => useBoardStore.getState().setSorting(null, 'asc')}
              className="w-full text-left px-2.5 py-1.5 text-xs text-[#F2A6A0] hover:bg-[#B8453B]/15 rounded cursor-pointer transition-colors"
            >
              Reset Sorting
            </button>
          </div>
        </DropdownPortal>

        <ColumnManager />
      </div>
    </div>
  )
}
