import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  Inbox,
  Plus,
  CheckSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Home,
} from 'lucide-react'
import { useBoardStore } from '../../lib/store'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { toast } from 'sonner'

const DEFAULT_SIDEBAR_WIDTH = 232
const COLLAPSED_SIDEBAR_WIDTH = 64
const MIN_SIDEBAR_WIDTH = 180
const MAX_SIDEBAR_WIDTH = 380

interface SidebarProps {
  isMobile?: boolean
}

export function Sidebar({ isMobile = false }: SidebarProps) {
  const {
    workspaces,
    activeWorkspaceId,
    setActiveWorkspace,
    setMobileSidebarOpen,
    isSidebarCollapsed,
    sidebarWidth,
    toggleSidebarCollapsed,
    setSidebarWidth,
  } = useBoardStore()

  // Mobilde her zaman geniş görünüm kullanılır
  const collapsed = !isMobile && isSidebarCollapsed
  const [isResizing, setIsResizing] = useState(false)
  const [isHandleHovered, setIsHandleHovered] = useState(false)
  const resizeStateRef = useRef<{ startX: number; startWidth: number } | null>(null)

  useEffect(() => {
    if (!isResizing) return

    const prevCursor = document.body.style.cursor
    const prevUserSelect = document.body.style.userSelect
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    function handleMouseMove(e: MouseEvent) {
      const state = resizeStateRef.current
      if (!state) return
      const nextWidth = Math.min(
        MAX_SIDEBAR_WIDTH,
        Math.max(MIN_SIDEBAR_WIDTH, state.startWidth + (e.clientX - state.startX))
      )
      setSidebarWidth(nextWidth)
    }

    function handleMouseUp() {
      resizeStateRef.current = null
      setIsResizing(false)
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.body.style.cursor = prevCursor
      document.body.style.userSelect = prevUserSelect
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isResizing, setSidebarWidth])

  function handleResizeStart(e: React.MouseEvent<HTMLDivElement>) {
    e.preventDefault()
    resizeStateRef.current = { startX: e.clientX, startWidth: sidebarWidth }
    setIsResizing(true)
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

  const uniqueWorkspaces = workspaces.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i)
  const personalWorkspaces = uniqueWorkspaces.filter(ws => ws.type === 'personal')
  const sharedWorkspaces = uniqueWorkspaces.filter(ws => ws.type === 'shared')

  const asideWidth = isMobile ? '100%' : collapsed ? COLLAPSED_SIDEBAR_WIDTH : sidebarWidth

  return (
    <aside
      style={{
        width: asideWidth,
        transition: isResizing ? 'none' : 'width 0.18s ease',
      }}
      className="relative flex flex-col h-full shrink-0 select-none bg-[#181816] border-r border-[#2B2B27]"
    >
      {/* Marka */}
      <div
        className={cn(
          'h-14 flex items-center border-b border-[#2B2B27] gap-2',
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        )}
      >
        <div
          className={cn('flex items-center gap-2.5 min-w-0', collapsed && 'justify-center')}
        >
          <button
            type="button"
            onClick={collapsed ? toggleSidebarCollapsed : undefined}
            title={collapsed ? 'Menüyü genişlet' : undefined}
            className={cn(
              'w-6 h-6 rounded bg-[#D97706] text-[#141413] flex items-center justify-center shrink-0',
              collapsed ? 'cursor-pointer' : 'cursor-default'
            )}
          >
            <CheckSquare size={14} strokeWidth={2.4} />
          </button>
          {!collapsed && (
            <span className="font-heading text-[#EDEDEA] font-bold text-sm tracking-tight truncate">
              Finish and Click
            </span>
          )}
        </div>

        {!isMobile && !collapsed && (
          <button
            onClick={toggleSidebarCollapsed}
            title="Menüyü daralt"
            aria-label="Menüyü daralt"
            className="w-7 h-7 rounded flex items-center justify-center text-[#A6A69E] hover:text-[#EDEDEA] hover:bg-[#232320] cursor-pointer transition-colors shrink-0"
          >
            <PanelLeftClose size={15} />
          </button>
        )}
      </div>

      {/* Gezinti */}
      <div className="px-2.5 py-3 flex-1 overflow-y-auto overflow-x-hidden">
        {!isMobile && collapsed && (
          <div className="mb-2 flex justify-center">
            <button
              onClick={toggleSidebarCollapsed}
              title="Menüyü genişlet"
              aria-label="Menüyü genişlet"
              className="w-full h-8 flex items-center justify-center rounded text-[#A6A69E] hover:text-[#EDEDEA] hover:bg-[#232320] cursor-pointer transition-colors"
            >
              <PanelLeftOpen size={15} />
            </button>
          </div>
        )}

        <div className="space-y-0.5 mb-4">
          {[
            {
              icon: <Home size={15} />,
              label: 'Main Workspace',
              onClick: () => {
                if (workspaces && workspaces.length > 0) {
                  setActiveWorkspace(workspaces[0].id)
                  toast.success('Workspace Switched', {
                    description: `Successfully loaded main workspace: ${workspaces[0].name}`,
                    duration: 3000,
                  })
                } else {
                  toast.error('No Workspace Found', {
                    description: 'Please create a workspace first.',
                  })
                }
              },
            },
            {
              icon: <Bell size={15} />,
              label: 'Notifications',
              onClick: () => {
                toast.info('All Caught Up!', {
                  description: 'Congratulations! You have no new unread notifications.',
                  duration: 4000,
                })
              },
            },
            {
              icon: <Inbox size={15} />,
              label: 'Inbox',
              onClick: () => {
                toast.info('Inbox Cleared', {
                  description: 'Your inbox is clean! All tasks and workflows are up to date.',
                  duration: 4000,
                })
              },
            },
          ].map(({ icon, label, onClick }) => (
            <button
              key={label}
              title={collapsed ? label : undefined}
              onClick={() => { onClick(); setMobileSidebarOpen(false) }}
              className={cn(
                'w-full h-8 rounded flex items-center text-[13px] font-medium text-[#A6A69E] hover:text-[#EDEDEA] hover:bg-[#232320] cursor-pointer transition-colors whitespace-nowrap',
                collapsed ? 'justify-center px-0' : 'gap-2.5 px-2'
              )}
            >
              <span className="shrink-0">{icon}</span>
              {!collapsed && <span className="truncate">{label}</span>}
            </button>
          ))}
        </div>

        {/* Çalışma Alanları */}
        <div>
          <div
            className={cn(
              'flex items-center mb-1.5 text-[11px] font-semibold text-[#8A8A82]',
              collapsed ? 'justify-center px-0' : 'justify-between px-2'
            )}
          >
            {!collapsed && <span>Workspaces</span>}
            <button
              onClick={handleCreateWorkspace}
              title="Yeni çalışma alanı oluştur"
              aria-label="Yeni çalışma alanı oluştur"
              className="w-5 h-5 rounded flex items-center justify-center text-[#A6A69E] hover:text-[#EDEDEA] hover:bg-[#232320] cursor-pointer transition-colors"
            >
              <Plus size={13} />
            </button>
          </div>

          <div className="space-y-0.5">
            {personalWorkspaces.map((ws) => {
              const active = activeWorkspaceId === ws.id
              return (
                <button
                  key={ws.id}
                  title={collapsed ? ws.name : undefined}
                  onClick={() => { setActiveWorkspace(ws.id); setMobileSidebarOpen(false) }}
                  className={cn(
                    'w-full h-8 rounded flex items-center text-[13px] cursor-pointer transition-colors text-left',
                    collapsed ? 'justify-center px-0' : 'gap-2.5 px-2',
                    active
                      ? 'bg-[#232320] text-[#EDEDEA] font-semibold shadow-[inset_2px_0_0_#D97706]'
                      : 'text-[#A6A69E] font-medium hover:bg-[#232320] hover:text-[#EDEDEA]'
                  )}
                >
                  <span
                    className="w-2 h-2 rounded-[2px] shrink-0"
                    style={{ background: active ? '#D97706' : '#57574F' }}
                  />
                  {!collapsed && <span className="flex-1 truncate">{ws.name}</span>}
                </button>
              )
            })}

            {sharedWorkspaces.map((ws) => {
              const active = activeWorkspaceId === ws.id
              return (
                <button
                  key={ws.id}
                  title={collapsed ? ws.name : undefined}
                  onClick={() => { setActiveWorkspace(ws.id); setMobileSidebarOpen(false) }}
                  className={cn(
                    'w-full h-8 rounded flex items-center text-[13px] cursor-pointer transition-colors text-left',
                    collapsed ? 'justify-center px-0' : 'gap-2.5 px-2',
                    active
                      ? 'bg-[#232320] text-[#EDEDEA] font-semibold shadow-[inset_2px_0_0_#D97706]'
                      : 'text-[#A6A69E] font-medium hover:bg-[#232320] hover:text-[#EDEDEA]'
                  )}
                >
                  <span
                    className="w-2 h-2 rounded-[2px] shrink-0"
                    style={{ background: active ? '#D97706' : '#4573A8' }}
                  />
                  {!collapsed && (
                    <>
                      <span className="flex-1 truncate">{ws.name}</span>
                      <span className="text-[10.5px] text-[#8A8A82] shrink-0">shared</span>
                    </>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Sağ kenar boyutlandırma tutamacı */}
      {!isMobile && !collapsed && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Kenar çubuğunu boyutlandır"
          title="Boyutlandırmak için sürükleyin, sıfırlamak için çift tıklayın"
          onMouseDown={handleResizeStart}
          onDoubleClick={() => setSidebarWidth(DEFAULT_SIDEBAR_WIDTH)}
          onMouseEnter={() => setIsHandleHovered(true)}
          onMouseLeave={() => setIsHandleHovered(false)}
          style={{
            position: 'absolute',
            top: 0,
            right: -3,
            bottom: 0,
            width: 6,
            cursor: 'col-resize',
            zIndex: 20,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: 2,
              height: '100%',
              background: isResizing || isHandleHovered ? '#D97706' : 'transparent',
              transition: 'background 0.15s ease',
            }}
          />
        </div>
      )}
    </aside>
  )
}
