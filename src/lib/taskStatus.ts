import type { Profile, Task, TaskStatus, TaskUserStatus, Workspace } from '../types/db'
import { useBoardStore } from './store'
import {
  markSubtasksDone,
  markSubtasksUserStatusDb,
  recalculateProgress,
  updateTask,
  upsertTaskUserStatusDb,
} from './supabase'

export interface MemberCompletionItem {
  member: Profile
  status: TaskStatus
  updatedAt: string | null
}

export interface TaskCompletionSummary {
  totalCount: number
  completedCount: number
  completedMembers: MemberCompletionItem[]
  pendingMembers: MemberCompletionItem[]
}

/** Aktif çalışma alanının ortak (shared) olup olmadığını döndürür */
export function isSharedWorkspace(
  workspaces: Workspace[],
  activeWorkspaceId: string | null
): boolean {
  if (!activeWorkspaceId) return false
  return workspaces.find((w) => w.id === activeWorkspaceId)?.type === 'shared'
}

/** Ortak çalışma alanında kullanıcının kendi durumunu, kişisel alanda görevin durumunu döndürür */
export function getEffectiveTaskStatus(
  task: Task,
  isShared: boolean,
  currentUserId: string | null,
  taskUserStatuses: TaskUserStatus[]
): TaskStatus {
  if (!isShared || !currentUserId) return task.status
  const userRow = taskUserStatuses.find(
    (s) => s.task_id === task.id && s.user_id === currentUserId
  )
  return userRow?.status ?? 'todo'
}

/** Ortak çalışma alanında kişinin kendi ilerlemesini, kişisel alanda görevin ilerlemesini döndürür */
export function getEffectiveTaskProgress(
  task: Task,
  subtasks: Task[],
  isShared: boolean,
  currentUserId: string | null,
  taskUserStatuses: TaskUserStatus[]
): number {
  if (!isShared || !currentUserId) return task.progress
  const effectiveStatus = getEffectiveTaskStatus(task, true, currentUserId, taskUserStatuses)
  if (effectiveStatus === 'done') return 100
  if (subtasks.length === 0) return 0
  const doneCount = subtasks.filter(
    (sub) => getEffectiveTaskStatus(sub, true, currentUserId, taskUserStatuses) === 'done'
  ).length
  return Math.round((doneCount / subtasks.length) * 100)
}

/** Gerçek çalışma alanı üyelerini (manuel kişiler hariç ve tekil) döndürür */
export function getUniqueWorkspaceUsers(members: Profile[]): Profile[] {
  const map = new Map<string, Profile>()
  for (const m of members) {
    if (!m.id) continue
    if (m.email?.endsWith('@manual.local')) continue
    if (!map.has(m.id)) {
      map.set(m.id, m)
    }
  }
  return Array.from(map.values())
}

/** Görev için kimin tamamlayıp kimin tamamlamadığını hesaplar */
export function getTaskCompletionSummary(
  taskId: string,
  members: Profile[],
  taskUserStatuses: TaskUserStatus[]
): TaskCompletionSummary {
  const uniqueMembers = getUniqueWorkspaceUsers(members)
  const statusByUser = new Map<string, TaskUserStatus>()

  for (const row of taskUserStatuses) {
    if (row.task_id === taskId) {
      statusByUser.set(row.user_id, row)
    }
  }

  const completedMembers: MemberCompletionItem[] = []
  const pendingMembers: MemberCompletionItem[] = []

  for (const member of uniqueMembers) {
    const row = statusByUser.get(member.id)
    const status: TaskStatus = row?.status ?? 'todo'
    const item: MemberCompletionItem = {
      member,
      status,
      updatedAt: row?.updated_at ?? null,
    }
    if (status === 'done') {
      completedMembers.push(item)
    } else {
      pendingMembers.push(item)
    }
  }

  return {
    totalCount: uniqueMembers.length,
    completedCount: completedMembers.length,
    completedMembers,
    pendingMembers,
  }
}

/** Kişisel veya ortak çalışma alanı bağlamına göre görev durumunu günceller */
export async function updateTaskStatusForContext(
  task: Task,
  newStatus: TaskStatus,
  subtasks: Task[] = []
): Promise<void> {
  const store = useBoardStore.getState()
  const shared = isSharedWorkspace(store.workspaces, store.activeWorkspaceId)

  if (shared && store.currentUserId) {
    const userId = store.currentUserId
    const now = new Date().toISOString()

    // Önce yerel store'u iyimser (optimistic) olarak güncelle
    store.upsertTaskUserStatus({
      id: `temp-${task.id}-${userId}`,
      task_id: task.id,
      user_id: userId,
      status: newStatus,
      updated_at: now,
    })

    const saved = await upsertTaskUserStatusDb(task.id, userId, newStatus)
    store.upsertTaskUserStatus(saved)

    if (newStatus === 'done' && subtasks.length > 0) {
      subtasks.forEach((sub) => {
        store.upsertTaskUserStatus({
          id: `temp-${sub.id}-${userId}`,
          task_id: sub.id,
          user_id: userId,
          status: 'done',
          updated_at: now,
        })
      })
      const savedSubs = await markSubtasksUserStatusDb(
        subtasks.map((s) => s.id),
        userId,
        'done'
      )
      savedSubs.forEach((s) => store.upsertTaskUserStatus(s))
    }
    return
  }

  // Kişisel çalışma alanı: mevcut davranış
  const isDone = newStatus === 'done'
  let newProgress = task.progress
  if (isDone) {
    newProgress = 100
  } else if (subtasks.length > 0) {
    const doneCount = subtasks.filter((s) => s.status === 'done').length
    newProgress = Math.round((doneCount / subtasks.length) * 100)
  } else {
    newProgress = 0
  }

  store.upsertTask({ ...task, status: newStatus, progress: newProgress })
  await updateTask(task.id, { status: newStatus, progress: newProgress })

  if (isDone && subtasks.length > 0) {
    subtasks.forEach((sub) => {
      store.upsertTask({ ...sub, status: 'done', progress: 100 })
    })
    await markSubtasksDone(task.id)
  }

  if (task.parent_id) {
    await recalculateProgress(task.parent_id)
  }
}
