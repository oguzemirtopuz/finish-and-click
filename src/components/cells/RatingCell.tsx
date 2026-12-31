import { Star } from 'lucide-react'

interface Props {
  value: number | null
  onChange: (val: number) => void
}

export function RatingCell({ value, onChange }: Props) {
  const current = value ?? 0
  return (
    <div className="flex items-center justify-center gap-0.5 w-full">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          onClick={() => onChange(n === current ? 0 : n)}
          aria-label={`Rate ${n} of 5`}
          className="cursor-pointer transition-colors"
        >
          <Star
            size={13}
            className={n <= current ? 'text-[#D97706] fill-[#D97706]' : 'text-[#3A3A35] hover:text-[#6E6E68]'}
          />
        </button>
      ))}
    </div>
  )
}
