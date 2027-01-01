import { useEffect, useState, useCallback } from 'react'
import { X, Send, UserMinus, Loader2, Shield } from 'lucide-react'
import {
  supabase,
  fetchWorkspaceMembersList,
  removeWorkspaceMember,
  type WorkspaceMemberInfo,
} from '../../lib/supabase'
import { toast } from 'sonner'

interface Props {
  workspaceId: string
  ownerId?: string | null
  onClose: () => void
}

export function InviteModal({ workspaceId, ownerId, onClose }: Props) {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [members, setMembers] = useState<WorkspaceMemberInfo[]>([])
  const [membersLoading, setMembersLoading] = useState(true)
  const [removingUserId, setRemovingUserId] = useState<string | null>(null)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)

  const isCurrentUserOwner = Boolean(currentUserId && ownerId && currentUserId === ownerId)

  const loadMembers = useCallback(async () => {
    setMembersLoading(true)
    try {
      const list = await fetchWorkspaceMembersList(workspaceId, ownerId)
      setMembers(list)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Members could not be loaded.'
      toast.error(msg)
    } finally {
      setMembersLoading(false)
    }
  }, [workspaceId, ownerId])

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setCurrentUserId(data.user?.id ?? null)
    })
    loadMembers()
  }, [loadMembers])

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)

    try {
      const { data, error } = await supabase.rpc('invite_user_by_email', {
        p_workspace_id: workspaceId,
        p_email: email
      })

      if (error) throw error

      // Kişisel çalışma alanı ise otomatik olarak ortak alana çevir
      const { data: wsData } = await supabase.from('workspaces').select('type').eq('id', workspaceId).single()
      if (wsData?.type === 'personal') {
        await supabase.from('workspaces').update({ type: 'shared' }).eq('id', workspaceId)
      }

      toast.success(data?.message || 'User invited')
      setEmail('')
      await loadMembers()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not invite.'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  async function handleRemoveMember(member: WorkspaceMemberInfo) {
    if (!isCurrentUserOwner || member.isOwner) return
    const label = member.fullName || member.email
    if (!window.confirm(`Are you sure you want to remove "${label}" from this workspace?`)) {
      return
    }

    setRemovingUserId(member.userId)
    try {
      const message = await removeWorkspaceMember(workspaceId, member.userId)
      setMembers((prev) => prev.filter((m) => m.userId !== member.userId))
      toast.success(message)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not remove member.'
      toast.error(msg)
    } finally {
      setRemovingUserId(null)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/65 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-[#181816] border border-[#2B2B27] rounded-md shadow-[0_16px_40px_rgba(0,0,0,0.5)] w-full max-w-md overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#2B2B27] flex items-center justify-between shrink-0">
          <h2 className="font-heading font-semibold text-[#EDEDEA] text-[15px]">Workspace Members & Invite</h2>
          <button
            onClick={onClose}
            aria-label="Close invite modal"
            className="p-1 rounded text-[#A6A69E] hover:text-[#EDEDEA] hover:bg-[#232320] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleInvite} className="p-5 flex flex-col gap-4 border-b border-[#242420] shrink-0">
          <div>
            <label htmlFor="invite-email" className="block text-xs font-medium text-[#A6A69E] mb-1.5">
              User Email Address
            </label>
            <input
              id="invite-email"
              type="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@email.com"
              className="w-full text-[13.5px] text-[#EDEDEA] outline-none bg-[#1C1C1A] border border-[#2B2B27] rounded px-3 py-2.5 focus:border-[#D97706] transition-colors placeholder:text-[#6E6E68]"
            />
            <p className="text-[11.5px] text-[#8A8A82] mt-2 leading-relaxed">
              If the user is registered, they will be added directly, otherwise the invitation is put on hold.
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-[13px] font-medium text-[#A6A69E] hover:text-[#EDEDEA] hover:bg-[#232320] rounded border border-[#2B2B27] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !email}
              className="flex items-center gap-2 px-4 py-2 text-[13px] font-semibold bg-[#D97706] text-[#141413] rounded hover:bg-[#C26A05] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Sending...' : <><Send size={13} /> Send Invite</>}
            </button>
          </div>
        </form>

        <div className="p-5 overflow-y-auto flex-1">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8A8A82]">
              Current Members ({members.length})
            </h3>
            {!isCurrentUserOwner && !membersLoading && (
              <span className="text-[11px] text-[#6E6E68]">Only owner can remove</span>
            )}
          </div>

          {membersLoading ? (
            <div className="flex items-center justify-center py-6 text-xs text-[#A6A69E]">
              <Loader2 size={14} className="animate-spin mr-2" />
              Loading members...
            </div>
          ) : members.length === 0 ? (
            <p className="text-xs text-[#8A8A82] py-4 text-center">No members found.</p>
          ) : (
            <ul className="space-y-2">
              {members.map((member) => {
                const displayName = member.fullName || member.email.split('@')[0]
                const initials = displayName.substring(0, 2).toUpperCase()
                const isRemoving = removingUserId === member.userId

                return (
                  <li
                    key={member.userId}
                    className="flex items-center justify-between gap-2.5 bg-[#1C1C1A] border border-[#2B2B27] rounded px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-7 h-7 rounded-[3px] bg-[#2F2F2A] shrink-0 flex items-center justify-center text-[11px] font-semibold text-[#EDEDEA]">
                        {initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[12.5px] font-medium text-[#EDEDEA] truncate">
                            {displayName}
                          </span>
                          {member.isOwner && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[#D97706] bg-[#D97706]/15 border border-[#D97706]/30 rounded shrink-0">
                              <Shield size={10} /> Owner
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#8A8A82] truncate">{member.email}</p>
                      </div>
                    </div>

                    {isCurrentUserOwner && !member.isOwner && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(member)}
                        disabled={isRemoving}
                        title="Remove member"
                        aria-label={`Remove ${displayName}`}
                        className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#F2A6A0] bg-[#B8453B]/10 border border-[#B8453B]/30 hover:bg-[#B8453B]/20 rounded transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
                      >
                        {isRemoving ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <UserMinus size={12} />
                        )}
                        <span className="hidden sm:inline">Remove</span>
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
