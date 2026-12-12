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
            "fixed inset-0 bg-black/20 backdrop-blur-[1px] z-40 transition-opacity duration-300",
            isClosing ? "opacity-0" : "opacity-100"
        )}
        onClick={handleClose}
      />

      {/* Panel — Mobilde tam ekran modal, masaüstünde sağdan kayan panel */}
      <div 
        className={cn(
          "fixed z-50 bg-[#1C1F2B] shadow-2xl transform transition-all duration-300 ease-out flex flex-col",
          // Mobil: tam ekran, alttan kayar
          "inset-0 rounded-t-2xl md:rounded-none",
          // Masaüstü: sağdan kayan panel
          "md:inset-auto md:right-0 md:top-0 md:h-screen md:w-[35%] md:min-w-[400px] md:max-w-[600px] md:border-l md:border-[#2D313E]",
          // Animasyon durumu
          (selectedTaskId && !isClosing) 
            ? "translate-y-0 md:translate-x-0" 
            : "translate-y-full md:translate-y-0 md:translate-x-full"
        )}
      >
        {/* Mobil sürükleme göstergesi */}
        <div className="md:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-[#3E4255]" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between p-4 md:p-6 border-b border-[#2D313E]">
          <div className="flex-1 mr-4">
            <div className="flex items-center gap-2 text-[#808191] text-xs font-semibold mb-2 uppercase tracking-wider">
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
                className="w-full text-xl md:text-2xl font-bold bg-[#252836] text-white border border-blue-500 rounded px-2 py-1 outline-none"
              />
            ) : (
              <h2 
                onClick={() => setEditingTitle(true)}
                className="text-xl md:text-2xl font-bold text-white cursor-text hover:bg-[#252836] rounded px-2 -ml-2 py-1 transition-colors"
              >
                {title || "Untitled Task"}
              </h2>
            )}
          </div>
          <button 
            onClick={handleClose}
            className="p-2 hover:bg-[#2D313E] rounded-full text-[#808191] hover:text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 md:space-y-8 custom-scrollbar">
          
          {/* Quick Info Grid */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-[#252836] p-4 rounded-xl border border-[#2D313E]">
                <div className="flex items-center gap-2 text-[#808191] text-xs mb-2">
                    <CheckCircle2 size={14} />
                    <span>Status</span>
                </div>
                <div className="text-sm font-medium text-white flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: STATUS_CONFIG[effectiveStatus]?.bg ?? '#c4c4c4' }}
                    />
                    {STATUS_CONFIG[effectiveStatus]?.label ?? 'To Do'}
                </div>
            </div>
            <div className="bg-[#252836] p-4 rounded-xl border border-[#2D313E]">
                <div className="flex items-center gap-2 text-[#808191] text-xs mb-2">
                    <User size={14} />
                    <span>Assignee</span>
                </div>
                <div className="text-sm font-medium text-white truncate">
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
            <div className="bg-[#252836] p-4 rounded-xl border border-[#2D313E] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-300">
                  <Users size={14} className="text-blue-400" />
                  <span>Grup Tamamlama Durumu</span>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#1A1D2B] text-emerald-400 border border-[#2D313E]">
                  {completionSummary.completedCount} / {completionSummary.totalCount} Tamamladı
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {completionSummary.completedMembers.map(({ member }) => (
                  <div
                    key={member.id}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs"
                  >
                    <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                    <span className="text-emerald-100 truncate flex-1 font-medium">
                      {member.full_name || member.email}
                    </span>
                    <span className="text-[10px] text-emerald-400 shrink-0">Tamamladı</span>
                  </div>
                ))}

                {completionSummary.pendingMembers.map(({ member, status }) => {
                  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.todo
                  return (
                    <div
                      key={member.id}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#1A1D2B] border border-[#2D313E] text-xs"
                    >
                      <Clock size={14} className="text-gray-400 shrink-0" />
                      <span className="text-gray-300 truncate flex-1">
                        {member.full_name || member.email}
                      </span>
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded text-white font-medium shrink-0"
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

          {/* Comments Section */}
          <div className="flex-1 min-h-[400px]">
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

          {/* Recent Activity */}
          <div className="pt-4 border-t border-[#2D313E]">
             <div className="flex items-center gap-2 text-[#808191] font-semibold mb-4">
                <MessageSquare size={18} />
                <span>Recent Activity</span>
             </div>
             <div className="space-y-4">
                {(() => {
                  // Baş harf hesaplama yardımcısı
                  const getInitials = (name: string) =>
                    name.split(' ').filter(Boolean).map(n => n[0]).join('').substring(0, 2).toUpperCase() || '?'

                  let creatorDisplay = 'Unknown'
                  let creatorInitials = '?'

                  // Workspace sahibi miyiz? (type alanı null olabilir, bu yüzden owner_id kontrolü de lazım)
                  const isWorkspaceOwner = Boolean(
                    resolvedUserId && activeWorkspace?.owner_id === resolvedUserId
                  )

                  // 1. Doğrudan veya async çözümlenmiş creator email'i (DB'den gelen kesin bilgi)
                  const effectiveCreatorEmail = task?.creator?.email || creatorEmail

                  if (effectiveCreatorEmail) {
                    // Email'i biliyoruz → benim mi kontrol et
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
                    // created_by ID var ama email henüz çözülemedi
                    if (resolvedUserId && task.created_by === resolvedUserId) {
                      creatorDisplay = 'You'
                      creatorInitials = getInitials(userEmail?.split('@')[0] || 'You')
                    } else {
                      // Henüz yükleniyor olabilir
                      creatorDisplay = '...'
                      creatorInitials = '?'
                    }
                  } else {
                    // created_by boş → eski görev, kesin bilgi yok
                    if (isPersonalWorkspace || isWorkspaceOwner) {
                      // Kişisel alan veya workspace sahibiysen → büyük ihtimalle sen
                      creatorDisplay = 'You'
                      creatorInitials = getInitials(userEmail?.split('@')[0] || 'You')
                    } else {
                      // Ortak alanda başka birinin workspace'i, kimin oluşturduğu bilinmiyor
                      creatorDisplay = 'Unknown'
                      creatorInitials = '?'
                    }
                  }

                  return (
                    <div className="flex gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#3E4255] flex items-center justify-center text-xs text-white font-medium shrink-0">
                          {creatorInitials}
                        </div>
                        <div>
                            <div className="text-xs text-gray-400">
                                <span className="text-blue-400 font-medium">{creatorDisplay}</span> created this task
                            </div>
                            <div className="text-[10px] text-gray-500">
                                {formatActivityTime(task?.created_at)}
                            </div>
                        </div>
                    </div>
                  )
                })()}
             </div>
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 bg-[#13151F] border-t border-[#2D313E] flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#808191] text-[10px]">
                <Calendar size={12} />
                <span>Created At: {task?.created_at ? new Date(task.created_at).toLocaleDateString('en-US') : '-'}</span>
            </div>
            <button 
                onClick={handleClose}
                className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors shadow-lg shadow-blue-500/10"
            >
                Close
            </button>
        </div>
      </div>
    </>
  )
}
