import { useEffect, useState } from 'react'
import { X, Calendar, MessageSquare, CheckCircle2, User, Hash, Users, Clock } from 'lucide-react'
import { useBoardStore } from '../../lib/store'
import { supabase, updateTask, fetchProfileEmail } from '../../lib/supabase'
import {
  getEffectiveTaskStatus,
  getTaskCompletionSummary,
  isSharedWorkspace,
} from '../../lib/taskStatus'
import { STATUS_CONFIG } from '../cells/StatusCell'
import { toast } from 'sonner'
import { cn } from '../../lib/utils'
import { TaskComments } from './TaskComments'

function formatActivityTime(isoString?: string | null): string {
  if (!isoString) return '-'
  const date = new Date(isoString)
  if (isNaN(date.getTime())) return '-'

  const now = new Date()
  const isToday = date.toDateString() === now.toDateString()
  
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  const isYesterday = date.toDateString() === yesterday.toDateString()

  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  if (isToday) {
    return `Today, ${timeStr}`
  }
  if (isYesterday) {
    return `Yesterday, ${timeStr}`
  }

  if (date.getFullYear() === now.getFullYear()) {
    const monthDay = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    return `${monthDay}, ${timeStr}`
  }

  const fullDate = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  return `${fullDate}, ${timeStr}`
}

export function TaskDetailSidebar() {
  const { selectedTaskId, setSelectedTaskId, tasks, upsertTask, members, workspaces, activeWorkspaceId, currentUserId, taskUserStatuses } = useBoardStore()
  const task = tasks.find(t => t.id === selectedTaskId)
  const activeWorkspace = workspaces.find(w => w.id === activeWorkspaceId)
  const isPersonalWorkspace = activeWorkspace?.type === 'personal'
  const shared = isSharedWorkspace(workspaces, activeWorkspaceId)
  const effectiveStatus = task ? getEffectiveTaskStatus(task, shared, currentUserId, taskUserStatuses) : 'todo'
  const completionSummary = task && shared ? getTaskCompletionSummary(task.id, members, taskUserStatuses) : null

  // Kullanıcı kimliğini güvenilir şekilde al (store + async fallback)
  const [resolvedUserId, setResolvedUserId] = useState<string | null>(currentUserId)
  const [userEmail, setUserEmail] = useState<string | null>(null)

  useEffect(() => {
    // Store'dan geldiyse hemen kullan
    if (currentUserId) {
      setResolvedUserId(currentUserId)
    }
    // Her durumda session'dan da kontrol et (güvenlik)
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setResolvedUserId(session.user.id)
        setUserEmail(session.user.email ?? null)
        console.log('[Creator Debug] resolvedUserId:', session.user.id, 'email:', session.user.email)
      }
    })
  }, [currentUserId])

  // Creator email'ini çöz (task.creator, members, users veya profiles tablosundan)
  const [creatorEmail, setCreatorEmail] = useState<string | null>(null)

  useEffect(() => {
    console.log('[Creator Debug] task.created_by:', task?.created_by, 'task.creator:', task?.creator, 'resolvedUserId:', resolvedUserId)

    // 1. Task üzerinde creator zaten joined geldiyse
    if (task?.creator?.email) {
      setCreatorEmail(task.creator.email)
      return
    }

    if (!task?.created_by) {
      setCreatorEmail(null)
      return
    }

    // 2. Members listesinde ara
    const memberProfile = members.find(m => m.id === task.created_by)
    if (memberProfile) {
      setCreatorEmail(memberProfile.email)
      return
    }

    // 3. fetchProfileEmail ile hem profiles hem users tablosundan çek
    fetchProfileEmail(task.created_by).then(email => {
      setCreatorEmail(email)
    })
  }, [task?.id, task?.created_by, (task as any)?.creator, members, resolvedUserId])
  
  const [title, setTitle] = useState('')
  const [isClosing, setIsClosing] = useState(false)

  useEffect(() => {
    if (task) {
      setTitle(task.title || '')
      setIsClosing(false)
    }
  }, [task?.id]) // Only reset when task ID changes

  useEffect(() => {
    if (task && !editingTitle) {
      setTitle(task.title || '')
    }
  }, [task?.title])

  const [editingTitle, setEditingTitle] = useState(false)

  if (!selectedTaskId && !isClosing) return null

  const handleClose = () => {
    setIsClosing(true)
    setTimeout(() => {
      setSelectedTaskId(null)
      setIsClosing(false)
    }, 300) // Match animation duration
  }



  const saveTitle = async () => {
    if (!task || !title.trim()) {
        setTitle(task?.title || '')
        setEditingTitle(false)
        return
    }
    if (title === task.title) {
        setEditingTitle(false)
        return
    }

    try {
      upsertTask({ ...task, title })
      await updateTask(task.id, { title })
      setEditingTitle(false)
    } catch (err: any) {
      toast.error("Error updating title")
    }
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          'fixed inset-0 bg-black/55 z-40 transition-opacity duration-200',
          isClosing ? 'opacity-0' : 'opacity-100'
        )}
        onClick={handleClose}
      />

      {/* Panel */}
      <div
        className={cn(
          'fixed z-50 bg-[#181816] shadow-[0_0_40px_rgba(0,0,0,0.55)] transform transition-all duration-200 ease-out flex flex-col',
          'inset-0 md:rounded-none',
          'md:inset-auto md:right-0 md:top-0 md:h-screen md:w-[36%] md:min-w-[400px] md:max-w-[580px] md:border-l md:border-[#2B2B27]',
          (selectedTaskId && !isClosing)
            ? 'translate-y-0 md:translate-x-0'
            : 'translate-y-full md:translate-y-0 md:translate-x-full'
        )}
      >
        <div className="md:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-[#3A3A35]" />
        </div>

        {/* Üst başlık */}
        <div className="flex items-start justify-between p-4 md:p-5 border-b border-[#2B2B27]">
          <div className="flex-1 mr-4">
            <div className="flex items-center gap-1.5 text-[#8A8A82] text-xs font-medium mb-1.5">
              <Hash size={12} />
              <span>Task Details</span>
            </div>
            {editingTitle ? (
              <input
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={saveTitle}
                onKeyDown={(e) => e.key === 'Enter' && saveTitle()}
                className="font-heading w-full text-lg md:text-xl font-bold bg-[#1C1C1A] text-[#EDEDEA] border border-[#D97706] rounded px-2 py-1 outline-none"
              />
            ) : (
              <h2
                onClick={() => setEditingTitle(true)}
                className="font-heading text-lg md:text-xl font-bold text-[#EDEDEA] cursor-text hover:bg-[#1C1C1A] rounded px-2 -ml-2 py-1 transition-colors"
              >
                {title || 'Untitled Task'}
              </h2>
            )}
          </div>
          <button
            onClick={handleClose}
            aria-label="Close task details"
            className="p-1.5 hover:bg-[#232320] rounded text-[#A6A69E] hover:text-[#EDEDEA] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* İçerik */}
        <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-6">
          {/* Durum & Sorumlu */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#1C1C1A] p-3 rounded border border-[#2B2B27]">
              <div className="flex items-center gap-1.5 text-[#8A8A82] text-xs mb-1.5">
                <CheckCircle2 size={13} />
                <span>Status</span>
              </div>
              <div className="text-[13px] font-medium text-[#EDEDEA] flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                  style={{ background: STATUS_CONFIG[effectiveStatus]?.bg ?? '#3A3A35' }}
                />
                {STATUS_CONFIG[effectiveStatus]?.label ?? 'To Do'}
              </div>
            </div>
            <div className="bg-[#1C1C1A] p-3 rounded border border-[#2B2B27]">
              <div className="flex items-center gap-1.5 text-[#8A8A82] text-xs mb-1.5">
                <User size={13} />
                <span>Assignee</span>
              </div>
              <div className="text-[13px] font-medium text-[#EDEDEA] truncate">
                {(() => {
                  const { members } = useBoardStore.getState()
                  const profile = members.find(m => m.id === task?.assigned_to)
                  return profile ? (profile.full_name || profile.email) : 'Unassigned'
                })()}
              </div>
            </div>
          </div>

          {/* Ortak Çalışma Alanı: Kişi Bazlı Tamamlama Durumu */}
          {shared && completionSummary && completionSummary.totalCount > 0 && (
            <div className="bg-[#1C1C1A] p-3.5 rounded border border-[#2B2B27] space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#EDEDEA]">
                  <Users size={13} className="text-[#D97706]" />
                  <span>Group Completion Status</span>
                </div>
                <span className="text-xs font-semibold text-[#4EB88F] tabular-nums">
                  {completionSummary.completedCount} / {completionSummary.totalCount}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {completionSummary.completedMembers.map(({ member }) => (
                  <div
                    key={member.id}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded bg-[#2D8A68]/15 border border-[#2D8A68]/30 text-xs"
                  >
                    <CheckCircle2 size={13} className="text-[#4EB88F] shrink-0" />
                    <span className="text-[#EDEDEA] truncate flex-1 font-medium">
                      {member.full_name || member.email}
                    </span>
                  </div>
                ))}

                {completionSummary.pendingMembers.map(({ member, status }) => {
                  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.todo
                  return (
                    <div
                      key={member.id}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded bg-[#141413] border border-[#242420] text-xs"
                    >
                      <Clock size={12} className="text-[#8A8A82] shrink-0" />
                      <span className="text-[#A6A69E] truncate flex-1">
                        {member.full_name || member.email}
                      </span>
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded-[2px] text-white font-medium shrink-0"
                        style={{ background: cfg.bg }}
                      >
                        {cfg.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Yorumlar */}
          <div className="flex-1 min-h-[360px]">
            {task && (
              <TaskComments
                task={task}
                onClearLegacyNotes={async () => {
                  upsertTask({ ...task, notes: null })
                  await updateTask(task.id, { notes: null })
                }}
              />
            )}
          </div>

          {/* Son Aktivite */}
          <div className="pt-4 border-t border-[#2B2B27]">
            <div className="flex items-center gap-2 text-[#A6A69E] text-xs font-semibold mb-3">
              <MessageSquare size={14} />
              <span>Recent Activity</span>
            </div>
            <div className="space-y-3">
              {(() => {
                const getInitials = (name: string) =>
                  name.split(' ').filter(Boolean).map(n => n[0]).join('').substring(0, 2).toUpperCase() || '?'

                let creatorDisplay = 'Unknown'
                let creatorInitials = '?'

                const isWorkspaceOwner = Boolean(
                  resolvedUserId && activeWorkspace?.owner_id === resolvedUserId
                )

                const effectiveCreatorEmail = task?.creator?.email || creatorEmail

                if (effectiveCreatorEmail) {
                  const isMe = Boolean(
                    userEmail && effectiveCreatorEmail.toLowerCase() === userEmail.toLowerCase()
                  )
                  if (isMe) {
                    creatorDisplay = 'You'
                    creatorInitials = getInitials(userEmail?.split('@')[0] || 'You')
                  } else {
                    creatorDisplay = effectiveCreatorEmail
                    creatorInitials = getInitials(effectiveCreatorEmail.split('@')[0])
                  }
                } else if (task?.created_by) {
                  if (resolvedUserId && task.created_by === resolvedUserId) {
                    creatorDisplay = 'You'
                    creatorInitials = getInitials(userEmail?.split('@')[0] || 'You')
                  } else {
                    creatorDisplay = '...'
                    creatorInitials = '?'
                  }
                } else {
                  if (isPersonalWorkspace || isWorkspaceOwner) {
                    creatorDisplay = 'You'
                    creatorInitials = getInitials(userEmail?.split('@')[0] || 'You')
                  } else {
                    creatorDisplay = 'Unknown'
                    creatorInitials = '?'
                  }
                }

                return (
                  <div className="flex gap-2.5 items-center">
                    <div className="w-7 h-7 rounded-[3px] bg-[#2F2F2A] flex items-center justify-center text-[11px] text-[#EDEDEA] font-semibold shrink-0">
                      {creatorInitials}
                    </div>
                    <div>
                      <div className="text-xs text-[#A6A69E]">
                        <span className="text-[#EDEDEA] font-medium">{creatorDisplay}</span> created this task
                      </div>
                      <div className="text-[11px] text-[#8A8A82]">
                        {formatActivityTime(task?.created_at)}
                      </div>
                    </div>
                  </div>
                )
              })()}
            </div>
          </div>
        </div>

        {/* Alt çubuk */}
        <div className="px-4 py-3 bg-[#141413] border-t border-[#2B2B27] flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[#8A8A82] text-[11px] tabular-nums">
            <Calendar size={12} />
            <span>Created: {task?.created_at ? new Date(task.created_at).toLocaleDateString('en-US') : '-'}</span>
          </div>
          <button
            onClick={handleClose}
            className="bg-[#1C1C1A] border border-[#2B2B27] hover:bg-[#232320] text-[#EDEDEA] text-xs font-semibold px-3.5 py-1.5 rounded transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </>
  )
}
