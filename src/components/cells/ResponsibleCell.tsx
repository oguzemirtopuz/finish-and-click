import { useState, useEffect } from 'react'
import { Check, Plus } from 'lucide-react'
import { DropdownPortal } from '../ui/DropdownPortal'
import { useBoardStore } from '../../lib/store'
import { toast } from 'sonner'

const COLORS = ['#4573A8', '#2D8A68', '#B8453B', '#C27816', '#7A6A9B', '#57574F']

function color(name: string) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h)
  return COLORS[Math.abs(h) % COLORS.length]
}

interface Props {
  value: string | null // UUID
  onChange: (v: string | null) => void
}

export function ResponsibleCell({ value, onChange }: Props) {
  const { members, activeWorkspaceId } = useBoardStore()
  const [search, setSearch] = useState('')
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null)

  useEffect(() => {
    import('../../lib/supabase').then(({ supabase }) => {
      supabase.auth.getUser().then(({ data }) => {
        if (data.user) {
          setCurrentUserId(data.user.id)
          setCurrentUserEmail(data.user.email || null)
        }
      })
    })
  }, [])

  const availableMembers = [...members]

  if (currentUserId && currentUserEmail && !availableMembers.some(m => m.id === currentUserId)) {
    availableMembers.push({ id: currentUserId, email: currentUserEmail, full_name: null })
  }

  const filtered = availableMembers.filter((m) =>
    (m.full_name?.toLowerCase().includes(search.toLowerCase())) ||
    (m.email.toLowerCase().includes(search.toLowerCase()))
  )

  const selectedProfile = members.find(m => m.id === value) || availableMembers.find(m => m.id === value)
  const getDisplayName = (m: { full_name?: string | null; email: string }) => m.full_name || m.email

  const [addingCustom, setAddingCustom] = useState(false)
  const [customName, setCustomName] = useState('')
  const [savingCustom, setSavingCustom] = useState(false)

  async function handleAddCustom() {
    if (!customName.trim() || !activeWorkspaceId) return
    setSavingCustom(true)
    try {
      const { insertWorkspaceContact } = await import('../../lib/supabase')
      const newMember = await insertWorkspaceContact(activeWorkspaceId, customName.trim())

      const { setMembers, members: existing } = useBoardStore.getState()
      setMembers([...existing, newMember])

      onChange(newMember.id)
      setAddingCustom(false)
      setCustomName('')
      setSearch('')
      toast.success(`"${newMember.full_name ?? newMember.email}" added as assignee`)
    } catch (err: any) {
      console.error('Custom member error:', err)
      if (err?.code === '23503') {
        toast.error('Database constraint: please check the workspace_contacts table and its FK constraint.')
      } else if (err?.code === '42P01') {
        toast.error('The workspace_contacts table does not exist yet. Run the SQL migration in Supabase.')
      } else {
        toast.error('Error adding assignee: ' + (err?.message ?? 'Unknown error'))
      }
    } finally {
      setSavingCustom(false)
    }
  }

  const trigger = selectedProfile ? (
    <div className="flex items-center justify-center w-full gap-1.5 cursor-pointer group/av px-2">
      <div
        className="w-5 h-5 rounded-[3px] flex items-center justify-center text-white text-[10px] font-semibold shrink-0"
        style={{ background: color(selectedProfile.email) }}
      >
        {getDisplayName(selectedProfile)[0].toUpperCase()}
      </div>
      <span className="text-xs text-[#A6A69E] group-hover/av:text-[#EDEDEA] transition-colors truncate max-w-[84px]">
        {getDisplayName(selectedProfile)}
      </span>
    </div>
  ) : value ? (
    <div className="flex items-center justify-center w-full gap-1.5 cursor-pointer px-2">
      <div className="w-5 h-5 rounded-[3px] flex items-center justify-center text-[#EDEDEA] text-[10px] font-semibold bg-[#3A3A35] shrink-0">
        ?
      </div>
      <span className="text-xs text-[#A6A69E] truncate max-w-[84px]">Unknown</span>
    </div>
  ) : (
    <div className="flex items-center justify-center w-full cursor-pointer px-2">
      <div className="w-5 h-5 rounded-[3px] flex items-center justify-center text-[#8A8A82] bg-[#1C1C1A] border border-dashed border-[#4A4A43] hover:text-[#EDEDEA] hover:border-[#6E6E68] transition-colors">
        <Plus size={11} />
      </div>
    </div>
  )

  return (
    <DropdownPortal trigger={trigger} width={224}>
      <div className="px-2.5 pt-1.5 pb-1.5 border-b border-[#242420]">
        <input
          autoFocus
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or email..."
          className="w-full text-xs bg-[#1C1C1A] border border-[#2B2B27] text-[#EDEDEA] rounded px-2 py-1.5 outline-none focus:border-[#D97706] placeholder:text-[#6E6E68]"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
      {value && !addingCustom && (
        <button
          onMouseDown={(e) => { e.preventDefault(); onChange(null) }}
          className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#F2A6A0] hover:bg-[#B8453B]/15 transition-colors border-b border-[#242420] cursor-pointer"
        >
          Remove assignee
        </button>
      )}

      <div className="max-h-[200px] overflow-y-auto p-1">
        {!addingCustom && filtered.map((m) => (
          <button
            key={m.id}
            onMouseDown={(e) => { e.preventDefault(); onChange(m.id) }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs hover:bg-[#232320] rounded transition-colors text-left cursor-pointer"
          >
            <div
              className="w-5 h-5 rounded-[3px] flex items-center justify-center text-white text-[10px] font-semibold shrink-0"
              style={{ background: color(m.email) }}
            >
              {getDisplayName(m)[0].toUpperCase()}
            </div>
            <div className="flex flex-col truncate flex-1">
              <span className={m.id === value ? 'font-semibold text-[#EDEDEA] truncate' : 'text-[#A6A69E] truncate'}>
                {getDisplayName(m)}
              </span>
              {m.full_name && (
                <span className="text-[10px] text-[#8A8A82] truncate">{m.email}</span>
              )}
            </div>
            {m.id === value && <Check size={12} className="text-[#D97706] shrink-0" />}
          </button>
        ))}

        {addingCustom ? (
          <div className="p-2 space-y-2 bg-[#1C1C1A] rounded">
            <input
              autoFocus
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Enter name (e.g. Oguz)"
              className="w-full text-xs bg-[#141413] border border-[#2B2B27] focus:border-[#D97706] text-[#EDEDEA] rounded px-2 py-1.5 outline-none"
              onKeyDown={(e) => e.key === 'Enter' && handleAddCustom()}
            />
            <div className="flex gap-1.5">
              <button
                onMouseDown={(e) => { e.preventDefault(); handleAddCustom() }}
                disabled={savingCustom}
                className="flex-1 bg-[#D97706] hover:bg-[#C26A05] disabled:opacity-60 text-[#141413] font-semibold text-[11px] py-1 rounded cursor-pointer"
              >
                {savingCustom ? '...' : 'Add'}
              </button>
              <button
                onMouseDown={(e) => { e.preventDefault(); setAddingCustom(false) }}
                className="flex-1 bg-[#232320] hover:bg-[#2E2E2A] text-[#EDEDEA] text-[11px] py-1 rounded cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onMouseDown={(e) => { e.preventDefault(); setAddingCustom(true) }}
            className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-[#D97706] hover:bg-[#232320] rounded transition-colors border-t border-[#242420] mt-1 font-medium cursor-pointer"
          >
            <Plus size={13} />
            <span>Add Assignee</span>
          </button>
        )}

        {filtered.length === 0 && !addingCustom && (
          <div className="px-3 py-3 text-xs text-[#8A8A82] text-center">
            No users found
          </div>
        )}
      </div>
    </DropdownPortal>
  )
}
