import React, { useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  supabase,
  fetchTaskComments,
  insertTaskComment,
  uploadCommentAttachment,
  deleteTaskComment,
  deleteAllTaskComments,
  isSupportedCommentAttachment,
  isPdfAttachmentUrl,
  getAttachmentFileName,
  downloadCommentAttachment,
  MAX_COMMENT_ATTACHMENT_SIZE,
} from '../../lib/supabase'
import type { Task, TaskComment } from '../../types/db'
import { MessageSquare, Paperclip, Send, CornerDownRight, X, Loader2, Trash2, ArchiveRestore, FileText, Download, ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '../../lib/utils'
import { useBoardStore } from '../../lib/store'

interface Props {
  task: Task
  onClearLegacyNotes: () => void
}

export function TaskComments({ task, onClearLegacyNotes }: Props) {
  const taskId = task.id
  const { setCommentCount } = useBoardStore()
  const [comments, setComments] = useState<TaskComment[]>([])
  const [loading, setLoading] = useState(true)
  const [content, setContent] = useState('')
  const [replyTo, setReplyTo] = useState<TaskComment | null>(null)
  const [uploading, setUploading] = useState(false)
  const [downloadingUrl, setDownloadingUrl] = useState<string | null>(null)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  
  const fileInputRef = useRef<HTMLInputElement>(null)
  const contentInputRef = useRef<HTMLTextAreaElement>(null)

  // Close lightbox with ESC key
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setLightboxUrl(null) }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  // Notify the store of the comment count (for icon coloring)
  useEffect(() => {
    setCommentCount(taskId, comments.length)
  }, [comments.length, taskId])

  useEffect(() => {
    let mounted = true
    const load = async () => {
      setLoading(true)
      const data = await fetchTaskComments(taskId)
      if (mounted) {
        setComments(data)
        setLoading(false)
      }
    }
    load()

    // Realtime subscription for new comments
    const channel = supabase.channel(`comments-${taskId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'task_comments', filter: `task_id=eq.${taskId}` },
        async (payload) => {
          if (payload.eventType === 'INSERT') {
            const newComment = payload.new as TaskComment
            const { data: profileData } = await supabase
              .from('profiles')
              .select('email')
              .eq('id', newComment.user_id)
              .single()
            
            const withProfile = { ...newComment, user_email: profileData?.email }
            setComments(prev => [...prev, withProfile])
          } else if (payload.eventType === 'DELETE') {
            setComments(prev => prev.filter(c => c.id !== payload.old.id))
          }
        }
      )
      .subscribe()

    return () => {
      mounted = false
      supabase.removeChannel(channel)
    }
  }, [taskId])

  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id || null))
  }, [])

  const handleDelete = async (commentId: string) => {
    if (!window.confirm('Are you sure you want to delete this comment?')) return
    try {
      await deleteTaskComment(commentId)
    } catch (err: any) {
      toast.error('Failed to delete comment: ' + err.message)
    }
  }

  const handleClearAll = async () => {
    if (!window.confirm('Are you sure you want to permanently delete all comments and notes?')) return
    try {
      await deleteAllTaskComments(taskId)
      if (task.notes) {
        onClearLegacyNotes()
      }
      toast.success('All notes cleared.')
    } catch (err: any) {
      toast.error('Clear operation failed: ' + err.message)
    }
  }

  const convertLegacyToComment = async () => {
    if (!task.notes) return
    try {
      await insertTaskComment({
        task_id: taskId,
        user_id: currentUserId,
        parent_id: null,
        content: task.notes,
        image_url: null
      })
      onClearLegacyNotes()
      toast.success('Legacy note converted to a comment.')
    } catch (err: any) {
      toast.error('Conversion failed: ' + err.message)
    }
  }

  const handleSend = async (imageUrl?: string) => {
    if (!content.trim() && !imageUrl) return
    
    try {
      const { data: { user } } = await supabase.auth.getUser()
      
      await insertTaskComment({
        task_id: taskId,
        user_id: user?.id || null,
        parent_id: replyTo?.id || null,
        content: content.trim(),
        image_url: imageUrl || null
      })
      
      setContent('')
      setReplyTo(null)
    } catch (err: any) {
      toast.error('Failed to send comment: ' + err.message)
    }
  }

  // Seçilen, bırakılan veya yapıştırılan görsel/PDF dosyasını doğrular ve yükler
  const uploadAttachmentFile = async (file: File) => {
    if (!isSupportedCommentAttachment(file)) {
      toast.error('Only image files and PDF documents are supported.')
      return
    }

    if (file.size > MAX_COMMENT_ATTACHMENT_SIZE) {
      toast.error('File size must be less than 10 MB.')
      return
    }

    try {
      setUploading(true)
      const url = await uploadCommentAttachment(file)
      await handleSend(url)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error'
      toast.error('Failed to upload file: ' + message)
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // Dosyayı PC ve mobilde güvenli şekilde indirir
  const handleDownload = async (url: string) => {
    const fileName = getAttachmentFileName(url)
    try {
      setDownloadingUrl(url)
      await downloadCommentAttachment(url, fileName)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error'
      toast.error('Failed to download file: ' + message)
    } finally {
      setDownloadingUrl(null)
    }
  }

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    await uploadAttachmentFile(file)
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    await uploadAttachmentFile(file)
  }

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData.items

    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.kind === 'file' && (item.type.startsWith('image/') || item.type === 'application/pdf')) {
        const file = item.getAsFile()
        if (!file) continue
        await uploadAttachmentFile(file)
      }
    }
  }

  const rootComments = comments.filter(c => !c.parent_id)
  const getReplies = (parentId: string) => comments.filter(c => c.parent_id === parentId)

  const renderComment = (comment: TaskComment, isReply = false) => {
    const replies = getReplies(comment.id)
    const initials = comment.user_email ? comment.user_email.substring(0, 2).toUpperCase() : 'U'
    
    return (
      <div key={comment.id} className={cn('flex flex-col gap-2 relative group', isReply && 'ml-8 mt-2')}>
        <div className="flex gap-2.5 relative">
          <div className="w-7 h-7 rounded-[3px] bg-[#2F2F2A] shrink-0 flex items-center justify-center text-[11px] text-[#EDEDEA] font-semibold">
            {initials}
          </div>
          <div className="flex-1 bg-[#1C1C1A] p-3 rounded border border-[#2B2B27] relative">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-[#EDEDEA] truncate">
                {comment.user_email?.split('@')[0] || 'User'}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] text-[#8A8A82] tabular-nums">
                  {new Date(comment.created_at).toLocaleTimeString('tr-TR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })}
                </span>
                {currentUserId === comment.user_id && (
                  <button
                    type="button"
                    onClick={() => handleDelete(comment.id)}
                    className="p-0.5 text-[#8A8A82] hover:text-[#F2A6A0] opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                    title="Delete Comment"
                    aria-label="Delete comment"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>

            {comment.content && (
              <p className="text-[13px] text-[#EDEDEA] whitespace-pre-wrap leading-relaxed">
                {comment.content}
              </p>
            )}

            {comment.image_url && (
              isPdfAttachmentUrl(comment.image_url) ? (
                <div className="mt-2 flex items-center justify-between gap-2.5 bg-[#141413] border border-[#2B2B27] rounded px-3 py-2.5 max-w-full">
                  <a
                    href={comment.image_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 min-w-0 flex-1 group/pdf"
                    title="Open PDF in new tab"
                  >
                    <div className="w-8 h-8 rounded bg-[#D97706]/15 border border-[#D97706]/30 flex items-center justify-center shrink-0 text-[#D97706]">
                      <FileText size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#EDEDEA] truncate group-hover/pdf:text-[#D97706] transition-colors">
                        {getAttachmentFileName(comment.image_url)}
                      </p>
                      <p className="text-[10px] text-[#8A8A82]">PDF Document</p>
                    </div>
                  </a>
                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={comment.image_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-[#A6A69E] hover:text-[#EDEDEA] hover:bg-[#232320] rounded transition-colors"
                      title="Open PDF"
                      aria-label="Open PDF"
                    >
                      <ExternalLink size={14} />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDownload(comment.image_url!)}
                      disabled={downloadingUrl === comment.image_url}
                      className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#EDEDEA] bg-[#232320] border border-[#2B2B27] hover:border-[#D97706] rounded transition-colors disabled:opacity-50 cursor-pointer"
                      title="Download PDF"
                      aria-label="Download PDF"
                    >
                      {downloadingUrl === comment.image_url ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Download size={13} />
                      )}
                      <span className="hidden sm:inline">Download</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 rounded overflow-hidden border border-[#2B2B27] inline-block relative group/img">
                  <img
                    src={comment.image_url}
                    alt="Added image"
                    className="max-w-full max-h-[200px] object-cover cursor-zoom-in hover:opacity-90 transition-opacity"
                    onClick={() => setLightboxUrl(comment.image_url!)}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDownload(comment.image_url!)
                    }}
                    disabled={downloadingUrl === comment.image_url}
                    className="absolute bottom-1.5 right-1.5 p-1.5 bg-[#141413]/85 text-[#EDEDEA] border border-[#2B2B27] hover:border-[#D97706] rounded transition-opacity opacity-90 sm:opacity-0 sm:group-hover/img:opacity-100 cursor-pointer disabled:opacity-50"
                    title="Download image"
                    aria-label="Download image"
                  >
                    {downloadingUrl === comment.image_url ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Download size={13} />
                    )}
                  </button>
                </div>
              )
            )}

            {!isReply && (
              <button
                onClick={() => {
                  setReplyTo(comment)
                  contentInputRef.current?.focus()
                }}
                className="mt-2 flex items-center gap-1 text-[11px] font-medium text-[#A6A69E] hover:text-[#D97706] transition-colors cursor-pointer"
              >
                <CornerDownRight size={12} />
                Reply
              </button>
            )}
          </div>
        </div>

        {replies.length > 0 && (
          <div className="flex flex-col gap-2">
            {replies.map(reply => renderComment(reply, true))}
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {/* Lightbox */}
      {lightboxUrl && createPortal(
        <div
          className="fixed inset-0 flex items-center justify-center bg-black/92"
          style={{ zIndex: 99999 }}
          onClick={() => setLightboxUrl(null)}
        >
          <div className="absolute top-5 right-5 flex items-center gap-2">
            <button
              type="button"
              className="text-[#EDEDEA] bg-[#1C1C1A] border border-[#2B2B27] hover:border-[#D97706] rounded p-2 transition-colors cursor-pointer disabled:opacity-50"
              onClick={(e) => {
                e.stopPropagation()
                handleDownload(lightboxUrl)
              }}
              disabled={downloadingUrl === lightboxUrl}
              title="Download"
              aria-label="Download attachment"
            >
              {downloadingUrl === lightboxUrl ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
            </button>
            <button
              className="text-[#EDEDEA] bg-[#1C1C1A] border border-[#2B2B27] hover:bg-[#232320] rounded p-2 transition-colors cursor-pointer"
              onClick={() => setLightboxUrl(null)}
              title="Close (ESC)"
            >
              <X size={20} />
            </button>
          </div>
          <img
            src={lightboxUrl}
            alt="Full-size image"
            className="max-w-[95vw] max-h-[95vh] object-contain rounded"
            onClick={(e) => e.stopPropagation()}
          />
        </div>,
        document.body
      )}

      <div className="flex flex-col h-full gap-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#EDEDEA] text-sm font-semibold">
            <MessageSquare size={15} className="text-[#D97706]" />
            <span>Comments & Notes</span>
          </div>
          <button
            onClick={handleClearAll}
            className="text-[11px] flex items-center gap-1 text-[#A6A69E] hover:text-[#F2A6A0] transition-colors bg-[#1C1C1A] border border-[#2B2B27] px-2 py-1 rounded cursor-pointer"
          >
            <Trash2 size={11} />
            Clear All
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-[260px]">
          {task.notes && (
            <div className="flex gap-2.5">
              <div className="w-7 h-7 rounded-[3px] bg-[#D97706]/15 shrink-0 flex items-center justify-center text-[10px] text-[#D97706] font-semibold border border-[#D97706]/30">
                NT
              </div>
              <div className="flex-1 bg-[#1C1C1A] p-3 rounded border border-[#D97706]/30">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-[#D97706] flex items-center gap-1">
                    <ArchiveRestore size={12} />
                    Task Description (Old Note)
                  </span>
                </div>
                <p className="text-[13px] text-[#EDEDEA] whitespace-pre-wrap leading-relaxed">
                  {task.notes}
                </p>
                <button
                  onClick={convertLegacyToComment}
                  className="mt-2.5 text-[11px] font-medium text-[#EDEDEA] bg-[#232320] border border-[#2B2B27] hover:border-[#D97706] px-2.5 py-1 rounded transition-colors cursor-pointer"
                >
                  Convert to Comment
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center h-28 text-[#A6A69E] text-xs">
              <Loader2 className="animate-spin mr-2" size={16} /> Loading...
            </div>
          ) : rootComments.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-28 text-[#8A8A82] text-xs">
              <MessageSquare size={20} className="mb-1.5 opacity-60" />
              No comments yet
            </div>
          ) : (
            rootComments.map(c => renderComment(c))
          )}
        </div>

        <div
          className="mt-auto bg-[#1C1C1A] rounded border border-[#2B2B27] p-3 transition-colors focus-within:border-[#D97706]"
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
        >
          {replyTo && (
            <div className="flex items-center justify-between bg-[#141413] border border-[#242420] px-2.5 py-1.5 rounded mb-2">
              <span className="text-xs text-[#A6A69E] flex items-center gap-1">
                <CornerDownRight size={12} />
                Replying to <span className="text-[#EDEDEA] font-medium">{replyTo.user_email?.split('@')[0]}</span>
              </span>
              <button onClick={() => setReplyTo(null)} className="text-[#8A8A82] hover:text-[#EDEDEA] cursor-pointer">
                <X size={13} />
              </button>
            </div>
          )}

          <textarea
            ref={contentInputRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
            onPaste={handlePaste}
            placeholder="Type your comment, drag or paste an image/PDF..."
            className="w-full bg-transparent text-[13px] text-[#EDEDEA] placeholder:text-[#8A8A82] outline-none resize-none min-h-[60px]"
          />

          <div className="flex items-center justify-between pt-2 border-t border-[#242420] mt-2">
            <div className="flex items-center gap-2">
              <input
                type="file"
                accept="image/*,application/pdf,.pdf"
                className="hidden"
                ref={fileInputRef}
                onChange={handleFileSelect}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="p-1.5 text-[#A6A69E] hover:text-[#EDEDEA] hover:bg-[#232320] rounded transition-colors disabled:opacity-50 cursor-pointer"
                title="Add Image or PDF (max 10 MB)"
                aria-label="Add image or PDF"
              >
                {uploading ? <Loader2 size={15} className="animate-spin" /> : <Paperclip size={15} />}
              </button>
              <span className="text-[11px] text-[#8A8A82] hidden sm:inline-block">Image or PDF (max 10 MB)</span>
            </div>

            <button
              onClick={() => handleSend()}
              disabled={(!content.trim() && !uploading) || uploading}
              className="bg-[#D97706] hover:bg-[#C26A05] disabled:bg-[#232320] disabled:text-[#6E6E68] text-[#141413] p-1.5 rounded transition-colors cursor-pointer"
              aria-label="Send comment"
            >
              <Send size={15} />
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
