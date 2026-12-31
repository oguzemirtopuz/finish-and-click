import { Check } from 'lucide-react'
import { DropdownPortal } from '../ui/DropdownPortal'

type PriorityKey = 'low' | 'medium' | 'high' | 'critical'

const PRIORITY_CONFIG: Record<PriorityKey, { label: string; bar: string; text: string }> = {
  low:      { label: 'Low',      bar: '#6E6E68', text: '#A6A69E' },
  medium:   { label: 'Medium',   bar: '#C27816', text: '#EDEDEA' },
  high:     { label: 'High',     bar: '#B8453B', text: '#EDEDEA' },
  critical: { label: 'Critical', bar: '#E05246', text: '#F2A6A0' },
}

const ORDER: PriorityKey[] = ['low', 'medium', 'high', 'critical']

interface Props {
  value: string | null
  onChange: (val: string) => void
}

export function PriorityCell({ value, onChange }: Props) {
  const key = (value as PriorityKey) in PRIORITY_CONFIG ? (value as PriorityKey) : 'medium'
  const cfg = PRIORITY_CONFIG[key]

  const trigger = (
    <div className="flex items-center justify-center gap-1.5 text-xs font-medium w-full h-7 px-2 rounded-[3px] cursor-pointer hover:bg-[#232320] transition-colors">
      <span className="w-[3px] h-3 rounded-[1px] shrink-0" style={{ background: cfg.bar }} />
      <span style={{ color: cfg.text }}>{cfg.label}</span>
    </div>
  )

  return (
    <DropdownPortal
      trigger={trigger}
      width={156}
      wrapperClassName="w-full h-full flex items-center justify-center cursor-pointer"
    >
      <div className="px-2.5 pb-1 pt-1.5 border-b border-[#242420] mb-1">
        <p className="text-[11px] font-semibold text-[#8A8A82]">Select Priority</p>
      </div>
      <div className="px-1">
        {ORDER.map((p) => {
          const c = PRIORITY_CONFIG[p]
          const active = p === key
          return (
            <button
              key={p}
              onMouseDown={(e) => { e.preventDefault(); onChange(p) }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-[12.5px] hover:bg-[#232320] transition-colors rounded cursor-pointer"
            >
              <span className="w-[3px] h-3 rounded-[1px] shrink-0" style={{ background: c.bar }} />
              <span className={`flex-1 text-left font-medium ${active ? 'text-[#EDEDEA]' : 'text-[#A6A69E]'}`}>
                {c.label}
              </span>
              {active && <Check size={13} className="text-[#D97706]" />}
            </button>
          )
        })}
      </div>
    </DropdownPortal>
  )
}
