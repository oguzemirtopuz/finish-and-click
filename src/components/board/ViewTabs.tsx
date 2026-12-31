import { LayoutList, Kanban, Calendar as CalendarIcon, Plus } from 'lucide-react'
import { useBoardStore, type ViewMode } from '../../lib/store'

const TABS: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
  { id: 'table',  label: 'Main Table', icon: <LayoutList size={14} /> },
  { id: 'kanban', label: 'Kanban',     icon: <Kanban size={14} /> },
  { id: 'kanban', label: 'Calendar',   icon: <CalendarIcon size={14} /> },
]

export function ViewTabs() {
  const { viewMode, setViewMode } = useBoardStore()

  return (
    <div className="flex items-center gap-4 border-b border-[#2B2B27] bg-[#141413] px-4 md:px-7 overflow-x-auto scrollbar-hide shrink-0">
      {TABS.map((tab, idx) => {
        const isActive =
          (viewMode === tab.id && (tab.id === 'table' ? idx === 0 : true)) ||
          (viewMode === 'kanban' && idx > 0)
        return (
          <button
            key={idx}
            onClick={() => setViewMode(tab.id)}
            className={`flex items-center gap-1.5 py-2.5 text-[12.5px] whitespace-nowrap transition-colors border-b-2 cursor-pointer ${
              isActive
                ? 'text-[#EDEDEA] border-[#D97706] font-semibold'
                : 'text-[#A6A69E] border-transparent font-medium hover:text-[#EDEDEA]'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        )
      })}
      <button
        onClick={() => setViewMode(viewMode === 'table' ? 'kanban' : 'table')}
        title="Görünüm değiştir"
        aria-label="Görünüm değiştir"
        className="flex items-center p-1.5 text-[#8A8A82] hover:text-[#EDEDEA] shrink-0 ml-auto md:ml-0 cursor-pointer rounded hover:bg-[#232320] transition-colors"
      >
        <Plus size={14} />
      </button>
    </div>
  )
}
