import { useState, useEffect } from 'react'
import { UserPlus, Plus, MoreHorizontal, LogOut, Pencil, Trash2, Menu } from 'lucide-react'
import { DropdownPortal } from '../ui/DropdownPortal'
import { InviteModal } from './InviteModal'
import { supabase, updateWorkspace, deleteWorkspace } from '../../lib/supabase'
import { useBoardStore } from '../../lib/store'

export function Navbar() {
  const { workspaces, activeWorkspaceId, setActiveWorkspace, setMobileSidebarOpen } = useBoardStore()
  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId)
  const [inviteModalOpen, setInviteModalOpen] = useState(false)
  const [userEmail, setUserEmail] = useState<string>('')

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email || 'Unknown')
    })
  }, [])

  async function handleSignOut() {
    await supabase.auth.signOut()
  }

  async function handleCreateWorkspace() {
    const name = window.prompt('Enter the name of the new workspace:')
    if (!name?.trim()) return
    const type = window.confirm('Should this be a shared workspace? (OK: Shared, Cancel: Personal)') ? 'shared' : 'personal'

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data, error } = await supabase
      .from('workspaces')
      .insert({ name: name.trim(), type, owner_id: user.id })
      .select()
      .single()

    if (error) { alert('Error: ' + error.message); return }
    if (data) {
      const newWs = data as any
      const store = useBoardStore.getState()
      store.setWorkspaces([...store.workspaces, newWs])
      setActiveWorkspace(newWs.id)
    }
  }

  async function handleRenameWorkspace() {
    if (!activeWorkspace) return
    const newName = window.prompt('Enter new name:', activeWorkspace.name)
    if (!newName?.trim() || newName === activeWorkspace.name) return
    try {
      await updateWorkspace(activeWorkspace.id, { name: newName.trim() })
      const store = useBoardStore.getState()
      store.setWorkspaces(store.workspaces.map(w => w.id === activeWorkspace.id ? { ...w, name: newName.trim() } : w))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error'
      alert('Error: ' + msg)
    }
  }

  async function handleDeleteWorkspace() {
    if (!activeWorkspace) return
    if (!window.confirm(`Are you sure you want to delete workspace "${activeWorkspace.name}"?`)) return
    try {
      await deleteWorkspace(activeWorkspace.id)
      const store = useBoardStore.getState()
      const remaining = store.workspaces.filter(w => w.id !== activeWorkspace.id)
      store.setWorkspaces(remaining)
      if (remaining.length > 0) setActiveWorkspace(remaining[0].id)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error'
      alert('Error: ' + msg)
    }
  }

  return (
    <header className="shrink-0 bg-[#141413] pt-3 pb-2 px-4 md:pt-4 md:pb-2 md:px-7">
      <div className="flex items-center justify-between gap-2 md:gap-4">
        <div className="flex items-center gap-2 md:gap-3 min-w-0">
          {/* Mobil menü butonu */}
          <button
            onClick={() => setMobileSidebarOpen(true)}
            className="md:hidden flex items-center justify-center w-9 h-9 shrink-0 rounded hover:bg-[#232320] text-[#A6A69E] hover:text-[#EDEDEA] cursor-pointer"
            aria-label="Menüyü aç"
          >
            <Menu size={20} />
          </button>

          {activeWorkspace ? (
            <>
              <div className="flex items-baseline gap-3 min-w-0">
                <h1 className="font-heading text-lg md:text-[22px] font-bold text-[#EDEDEA] leading-tight tracking-tight truncate min-w-0">
                  {activeWorkspace.name}
                </h1>
                <span className="hidden sm:inline text-xs text-[#8A8A82] shrink-0">
                  {activeWorkspace.type === 'shared' ? 'Shared workspace' : 'Personal workspace'}
                </span>
              </div>
              <DropdownPortal
                trigger={
                  <button
                    aria-label="Workspace options"
                    className="flex items-center justify-center w-7 h-7 shrink-0 rounded hover:bg-[#232320] text-[#A6A69E] hover:text-[#EDEDEA] cursor-pointer"
                  >
                    <MoreHorizontal size={16} />
                  </button>
                }
                width={160}
              >
                <div className="p-1">
                  <button
                    onClick={handleRenameWorkspace}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[12.5px] text-[#EDEDEA] hover:bg-[#232320] rounded cursor-pointer transition-colors"
                  >
                    <Pencil size={13} className="text-[#A6A69E]" /> Rename
                  </button>
                  <button
                    onClick={handleDeleteWorkspace}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[12.5px] text-[#F2A6A0] hover:bg-[#B8453B]/15 rounded cursor-pointer transition-colors"
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </DropdownPortal>
            </>
          ) : (
            <h1 className="font-heading text-lg md:text-[22px] font-bold text-[#EDEDEA] truncate min-w-0">
              New Custom Board
            </h1>
          )}
        </div>

        {/* Sağ aksiyonlar */}
        <div className="flex items-center gap-2 shrink-0">
          {activeWorkspace && (
            <button
              onClick={() => setInviteModalOpen(true)}
              className="flex items-center justify-center gap-1.5 w-9 h-9 md:w-auto md:h-8 md:px-3 text-[12.5px] font-semibold text-[#EDEDEA] bg-[#1C1C1A] border border-[#2B2B27] rounded cursor-pointer transition-colors hover:bg-[#232320]"
            >
              <UserPlus size={15} />
              <span className="hidden md:inline">Invite</span>
            </button>
          )}
          <button
            onClick={handleCreateWorkspace}
            className="flex items-center justify-center gap-1.5 w-9 h-9 md:w-auto md:h-8 md:px-3 text-[12.5px] font-semibold text-[#EDEDEA] bg-[#1C1C1A] border border-[#2B2B27] hover:bg-[#232320] rounded cursor-pointer transition-colors whitespace-nowrap"
          >
            <Plus size={15} />
            <span className="hidden md:inline">New Board</span>
          </button>

          <DropdownPortal
            trigger={
              <button
                aria-label="Account menu"
                className="shrink-0 w-9 h-9 md:w-8 md:h-8 rounded bg-[#2F2F2A] border border-[#3B3B35] flex items-center justify-center text-[#EDEDEA] text-xs font-semibold cursor-pointer hover:bg-[#3A3A34] transition-colors"
              >
                {userEmail.charAt(0).toUpperCase()}
              </button>
            }
            width={210}
          >
            <div className="p-1">
              <div className="px-2.5 py-2 border-b border-[#242420] mb-1">
                <div className="text-xs font-semibold text-[#EDEDEA]">My Account</div>
                <div className="text-[11.5px] text-[#A6A69E] truncate">{userEmail}</div>
              </div>
              <button
                onClick={handleSignOut}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[12.5px] text-[#F2A6A0] hover:bg-[#B8453B]/15 rounded cursor-pointer transition-colors"
              >
                <LogOut size={13} /> Log Out
              </button>
            </div>
          </DropdownPortal>
        </div>
      </div>

      {inviteModalOpen && activeWorkspace && (
        <InviteModal
          workspaceId={activeWorkspace.id}
          ownerId={activeWorkspace.owner_id}
          onClose={() => setInviteModalOpen(false)}
        />
      )}
    </header>
  )
}
