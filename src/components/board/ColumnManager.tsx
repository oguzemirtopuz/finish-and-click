import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Columns3, Eye, EyeOff, Check } from 'lucide-react'
import { useBoardStore } from '../../lib/store'
import { cn } from '../../lib/utils'

export function ColumnManager() {
  const { columns, toggleColumn } = useBoardStore()
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  function toggle() {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      setPos({ top: r.bottom + 6, left: Math.min(r.left, window.innerWidth - 248) })
    }
    setOpen((v) => !v)
  }

  useEffect(() => {
    if (!open) return
    function h(e: MouseEvent) {
      if (
        !btnRef.current?.contains(e.target as Node) &&
        !menuRef.current?.contains(e.target as Node)
      ) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])

  const hideable = columns.filter((c) => !c.fixed)
  const visible = hideable.filter((c) => c.visible).length

  return (
    <>
      <button
        ref={btnRef}
        onClick={toggle}
        className={cn(
          'flex items-center gap-1.5 h-7 px-2.5 rounded border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
          open
            ? 'bg-[#232320] border-[#D97706] text-[#EDEDEA]'
            : 'bg-[#1C1C1A] border-[#2B2B27] text-[#A6A69E] hover:text-[#EDEDEA] hover:bg-[#232320]'
        )}
      >
        <Columns3 size={13} />
        <span>Columns</span>
        {visible < hideable.length && (
          <span className="bg-[#D97706]/20 text-[#F59E0B] text-[10px] font-semibold px-1.5 rounded-sm">
            {hideable.length - visible} hidden
          </span>
        )}
      </button>

      {open && createPortal(
        <div
          ref={menuRef}
          style={{ position: 'fixed', top: pos.top, left: pos.left, zIndex: 9999, width: 240 }}
          className="bg-[#181816] rounded border border-[#2B2B27] shadow-[0_12px_28px_rgba(0,0,0,0.5)] py-1.5 text-[#EDEDEA]"
        >
          <p className="text-[11px] font-semibold text-[#8A8A82] px-3.5 py-1.5 border-b border-[#242420] mb-1">
            Manage Columns
          </p>
          {columns.map((col) => (
            <div
              key={col.id}
              className={cn(
                'flex items-center gap-3 px-3.5 py-2 transition-colors',
                col.fixed ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#232320] cursor-pointer'
              )}
              onClick={() => !col.fixed && toggleColumn(col.id)}
            >
              <div
                className={cn(
                  'w-4 h-4 rounded-sm border flex items-center justify-center transition-colors shrink-0',
                  col.visible ? 'bg-[#D97706] border-[#D97706] text-[#141413]' : 'border-[#4A4A43]'
                )}
              >
                {col.visible && <Check size={11} strokeWidth={3} />}
              </div>
              <span className="text-[12.5px] text-[#EDEDEA] flex-1">{col.label}</span>
              {col.visible
                ? <Eye size={12} className="text-[#8A8A82]" />
                : <EyeOff size={12} className="text-[#6E6E68]" />
              }
            </div>
          ))}
        </div>,
        document.body
      )}
    </>
  )
}
