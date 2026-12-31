interface Props {
  value: number // 0–100
}

export function ProgressCell({ value }: Props) {
  const pct = Math.max(0, Math.min(100, Math.round(value)))

  const color =
    pct === 100 ? '#2D8A68'
    : pct >= 60  ? '#D97706'
    : pct > 0    ? '#4573A8'
    :              '#3A3A35'

  return (
    <div className="flex items-center gap-2 w-full px-1">
      <div className="flex-1 h-1.5 bg-[#232320] rounded-[2px] overflow-hidden">
        <div
          className="h-full rounded-[2px] transition-all duration-300"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
      <span
        className="text-[11px] font-medium w-8 text-right shrink-0 tabular-nums"
        style={{ color: pct > 0 ? '#EDEDEA' : '#8A8A82' }}
      >
        {pct}%
      </span>
    </div>
  )
}
