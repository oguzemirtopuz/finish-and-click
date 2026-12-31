import { useState } from 'react'

interface Props {
  value: number | null
  onChange: (v: number | null) => void
}

export function BudgetCell({ value, onChange }: Props) {
  const [editing, setEditing] = useState(false)
  const [raw, setRaw] = useState(value?.toString() ?? '')

  function commit() {
    setEditing(false)
    const n = parseFloat(raw.replace(/[^0-9.-]/g, ''))
    onChange(isNaN(n) ? null : n)
  }

  const display = value != null
    ? new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(value)
    : '—'

  if (editing) {
    return (
      <input
        autoFocus
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
        maxLength={15}
        className="w-full text-xs text-right tabular-nums outline-none border-b border-[#D97706] bg-transparent px-1 py-0.5 text-[#EDEDEA]"
        placeholder="0"
      />
    )
  }

  return (
    <span
      onDoubleClick={() => { setRaw(value?.toString() ?? ''); setEditing(true) }}
      className="text-xs text-[#A6A69E] hover:text-[#EDEDEA] cursor-default px-1 font-medium tabular-nums transition-colors"
    >
      {display}
    </span>
  )
}
