import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { tr } from 'date-fns/locale'
import { Calendar, Check } from 'lucide-react'

interface Props {
  startDate: string | null
  endDate: string | null
  onChange: (start: string | null, end: string | null) => void
}

function fmt(d: string | null) {
  if (!d) return ''
  try { return format(parseISO(d), 'd MMM', { locale: tr }) } catch { return d }
}

export function TimelineCell({ startDate, endDate, onChange }: Props) {
  const [editing, setEditing] = useState(false)
  const [localStart, setLocalStart] = useState(startDate ?? '')
  const [localEnd, setLocalEnd] = useState(endDate ?? '')

  if (!editing) {
    const label = startDate && endDate
      ? `${fmt(startDate)} – ${fmt(endDate)}`
      : startDate ? fmt(startDate)
      : endDate ? fmt(endDate)
      : '—'

    return (
      <button
        onClick={() => {
          setLocalStart(startDate ?? '')
          setLocalEnd(endDate ?? '')
          setEditing(true)
        }}
        className="flex items-center justify-center gap-1.5 text-xs text-[#A6A69E] hover:text-[#EDEDEA] transition-colors w-full px-1 tabular-nums cursor-pointer"
      >
        <Calendar size={12} className="shrink-0 text-[#8A8A82]" />
        <span className="truncate">{label}</span>
      </button>
    )
  }

  return (
    <div className="flex items-center gap-1">
      <input
        type="date"
        value={localStart}
        onChange={(e) => setLocalStart(e.target.value)}
        className="text-[11px] bg-[#1C1C1A] border border-[#2B2B27] focus:border-[#D97706] text-[#EDEDEA] rounded px-1 py-0.5 w-[96px] outline-none"
      />
      <span className="text-[#8A8A82] text-xs">–</span>
      <input
        type="date"
        value={localEnd}
        onChange={(e) => setLocalEnd(e.target.value)}
        className="text-[11px] bg-[#1C1C1A] border border-[#2B2B27] focus:border-[#D97706] text-[#EDEDEA] rounded px-1 py-0.5 w-[96px] outline-none"
      />
      <button
        onClick={() => { onChange(localStart || null, localEnd || null); setEditing(false) }}
        aria-label="Save dates"
        className="flex items-center justify-center w-6 h-6 bg-[#D97706] text-[#141413] rounded hover:bg-[#C26A05] cursor-pointer"
      >
        <Check size={12} strokeWidth={2.6} />
      </button>
    </div>
  )
}
