import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  Inbox,
  Plus,
  LayoutGrid,
  Hash,
  Briefcase,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import { useBoardStore } from '../../lib/store'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { toast } from 'sonner'

const DEFAULT_SIDEBAR_WIDTH = 220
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

    // Sürükleme sırasında metin seçimini ve imleç titremesini engelle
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
        background: '#282f4c',
        borderRight: '1px solid #3b4266',
        flexShrink: 0,
        position: 'relative',
        transition: isResizing ? 'none' : 'width 0.2s ease',
      }}
      className="flex flex-col h-full select-none"
    >
      {/* Logo */}
      <div
        style={{
          padding: collapsed ? '16px 8px' : '16px',
          borderBottom: '1px solid #3b4266',
          justifyContent: collapsed ? 'center' : 'space-between',
        }}
        className="flex items-center gap-2"
      >
        <div
          className="flex items-center gap-3 min-w-0"
          style={{ justifyContent: collapsed ? 'center' : 'flex-start' }}
        >
          <div
            onClick={collapsed ? toggleSidebarCollapsed : undefined}
            title={collapsed ? 'Menüyü genişlet' : undefined}
            style={{
              width: 32,
              height: 32,
              borderRadius: 6,
              flexShrink: 0,
              background: 'linear-gradient(135deg, #FF3D00, #FFEA00, #00E676, #00B0FF, #D500F9)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: collapsed ? 'pointer' : 'default',
            }}
          >
            <LayoutGrid size={18} color="white" />
          </div>
          {!collapsed && (
            <span
              style={{
                color: '#fff',
                fontWeight: 700,
                fontSize: 16,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              Finish and Click
            </span>
          )}
        </div>

        {/* Masaüstü daraltma butonu */}
        {!isMobile && !collapsed && (
          <button
            onClick={toggleSidebarCollapsed}
            title="Menüyü daralt"
            aria-label="Menüyü daralt"
            style={{
              background: 'none',
              border: 'none',
              color: '#a9abcd',
              cursor: 'pointer',
              padding: 4,
              borderRadius: 6,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              transition: 'all .15s',
            }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLElement).style.background = '#323956'
              ;(e.currentTarget as HTMLElement).style.color = '#fff'
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLElement).style.background = 'none'
              ;(e.currentTarget as HTMLElement).style.color = '#a9abcd'
            }}
          >
            <PanelLeftClose size={18} />
          </button>
        )}
      </div>

      {/* Nav */}
      <div style={{ padding: '12px 8px', flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
        {/* Daraltılmış modda belirgin genişletme butonu */}
        {!isMobile && collapsed && (
          <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'center' }}>
            <button
              onClick={toggleSidebarCollapsed}
              title="Menüyü genişlet"
              aria-label="Menüyü genişlet"
              style={{
                width: '100%',
                padding: '8px 0',
                color: '#a9abcd',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 6,
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                transition: 'all .2s',
              }}
              onMouseEnter={e => {
                (e.currentTarget as HTMLElement).style.background = '#323956'
                ;(e.currentTarget as HTMLElement).style.color = '#fff'
              }}
              onMouseLeave={e => {
                (e.currentTarget as HTMLElement).style.background = 'none'
                ;(e.currentTarget as HTMLElement).style.color = '#a9abcd'
              }}
            >
              <PanelLeftOpen size={18} />
            </button>
          </div>
        )}

        {/* Top nav items */}
        <div style={{ marginBottom: 8 }}>
          {[
            {
              icon: <Home size={18} />,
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
              icon: <Bell size={18} />,
              label: 'Notifications',
              onClick: () => {
                toast.info('All Caught Up!', {
                  description: 'Congratulations! You have no new unread notifications.',
                  duration: 4000,
                })
              },
            },
            {
              icon: <Inbox size={18} />,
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
              style={{
                padding: collapsed ? '8px 0' : '8px 12px',
                gap: collapsed ? 0 : 12,
                color: '#a9abcd',
                fontSize: 14,
                fontWeight: 500,
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: collapsed ? 'center' : 'flex-start',
                borderRadius: 6,
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                transition: 'all .2s',
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = '#323956'; (e.currentTarget as HTMLElement).style.color = '#fff' }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'none'; (e.currentTarget as HTMLElement).style.color = '#a9abcd' }}
            >
              <span style={{ color: '#a9abcd', flexShrink: 0 }}>{icon}</span>
              {!collapsed && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>}
            </button>
          ))}
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: '#3b4266', margin: '8px 0' }} />

        {/* Workspaces section */}
        <div style={{ marginTop: 8 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'space-between',
              padding: collapsed ? '0 0 8px' : '0 12px 8px',
              color: '#a9abcd',
              fontSize: 12,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            {!collapsed && <span>Workspaces</span>}
            <button
              onClick={handleCreateWorkspace}
              title="Yeni çalışma alanı oluştur"
              aria-label="Yeni çalışma alanı oluştur"
              style={{
                background: 'none',
                border: 'none',
                color: '#a9abcd',
                cursor: 'pointer',
                padding: 4,
                borderRadius: 4,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = '#fff'; (e.currentTarget as HTMLElement).style.background = '#323956' }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = '#a9abcd'; (e.currentTarget as HTMLElement).style.background = 'none' }}
            >
              <Plus size={15} />
            </button>
          </div>

          {/* Personal Workspaces */}
          {personalWorkspaces.map(ws => (
            <button
              key={ws.id}
              title={collapsed ? ws.name : undefined}
              onClick={() => { setActiveWorkspace(ws.id); setMobileSidebarOpen(false) }}
              className={cn('w-full text-left')}
              style={{
                padding: collapsed ? '8px 0' : '7px 12px',
                gap: collapsed ? 0 : 10,
                fontSize: 14,
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                justifyContent: collapsed ? 'center' : 'flex-start',
                borderRadius: 6,
                background: activeWorkspaceId === ws.id ? 'rgba(255,255,255,0.1)' : 'none',
                color: activeWorkspaceId === ws.id ? '#fff' : '#a9abcd',
                border: 'none',
                cursor: 'pointer',
                width: '100%',
                transition: 'all .2s',
              }}
              onMouseEnter={e => { if (activeWorkspaceId !== ws.id) { (e.currentTarget as HTMLElement).style.background = '#323956'; (e.currentTarget as HTMLElement).style.color = '#fff' } }}
              onMouseLeave={e => { if (activeWorkspaceId !== ws.id) { (e.currentTarget as HTMLElement).style.background = 'none'; (e.currentTarget as HTMLElement).style.color = '#a9abcd' } }}
            >
              <Hash size={16} style={{ flexShrink: 0, color: activeWorkspaceId === ws.id ? '#579bfc' : '#a9abcd' }} />
              {!collapsed && <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ws.name}</span>}
            </button>
          ))}

          {/* Shared Workspaces */}
          {sharedWorkspaces.map(ws => (
            <button
              key={ws.id}
              title={collapsed ? ws.name : undefined}
              onClick={() => { setActiveWorkspace(ws.id); setMobileSidebarOpen(false) }}
              className={cn('w-full text-left')}
              style={{
                padding: collapsed ? '8px 0' : '7px 12px',
                gap: collapsed ? 0 : 10,
                fontSize: 14,
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                justifyContent: collapsed ? 'center' : 'flex-start',
                borderRadius: 6,
                background: activeWorkspaceId === ws.id ? 'rgba(255,255,255,0.1)' : 'none',
                color: activeWorkspaceId === ws.id ? '#fff' : '#a9abcd',
                border: 'none',
                cursor: 'pointer',
                width: '100%',
                transition: 'all .2s',
              }}
              onMouseEnter={e => { if (activeWorkspaceId !== ws.id) { (e.currentTarget as HTMLElement).style.background = '#323956'; (e.currentTarget as HTMLElement).style.color = '#fff' } }}
              onMouseLeave={e => { if (activeWorkspaceId !== ws.id) { (e.currentTarget as HTMLElement).style.background = 'none'; (e.currentTarget as HTMLElement).style.color = '#a9abcd' } }}
            >
              <Briefcase size={16} style={{ flexShrink: 0, color: activeWorkspaceId === ws.id ? '#579bfc' : '#a9abcd' }} />
              {!collapsed && <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ws.name}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Sağ kenar sürükleyerek boyutlandırma tutamacı (yalnızca masaüstü ve açıkken) */}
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
              background: isResizing || isHandleHovered ? '#579bfc' : 'transparent',
              transition: 'background 0.15s ease',
            }}
          />
        </div>
      )}
    </aside>
  )
}
