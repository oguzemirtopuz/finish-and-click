import { useState } from 'react'
import { X, Send } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { toast } from 'sonner'

interface Props {
  workspaceId: string
  onClose: () => void
}

export function InviteModal({ workspaceId, onClose }: Props) {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)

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
      setTimeout(() => onClose(), 1500)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not invite.'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/65 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-[#181816] border border-[#2B2B27] rounded-md shadow-[0_16px_40px_rgba(0,0,0,0.5)] w-full max-w-md overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#2B2B27] flex items-center justify-between">
          <h2 className="font-heading font-semibold text-[#EDEDEA] text-[15px]">Invite to Workspace</h2>
          <button
            onClick={onClose}
            aria-label="Close invite modal"
            className="p-1 rounded text-[#A6A69E] hover:text-[#EDEDEA] hover:bg-[#232320] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleInvite} className="p-5 flex flex-col gap-4">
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

          <div className="flex justify-end gap-2 mt-2 pt-3 border-t border-[#242420]">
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
      </div>
    </div>
  )
}
