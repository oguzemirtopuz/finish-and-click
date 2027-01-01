import { createClient } from '@supabase/supabase-js'
import type { Workspace, TaskGroup, Task, ActivityLog, TaskComment, Profile, TaskStatus, TaskUserStatus } from '../types/db'

// ============================================================
// Supabase Client
// ============================================================
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// ============================================================
// Data Fetching Functions
// ============================================================

/** Fetch all workspaces */
export async function fetchWorkspaces(): Promise<Workspace[]> {
  const { data, error } = await supabase
    .from('workspaces')
    .select('*')
    .order('created_at', { ascending: true })
  if (error) throw error
  return data ?? []
}

/** Update a workspace */
export async function updateWorkspace(
  id: string,
  updates: Partial<Omit<Workspace, 'id' | 'created_at'>>
): Promise<void> {
  const { data, error } = await supabase
    .from('workspaces')
    .update(updates)
    .eq('id', id)
    .select()
  if (error) throw error
  // RLS politikası nedeniyle güncelleme sessizce başarısız olabilir
  if (!data || data.length === 0) {
    throw new Error('Workspace güncellenemedi. Yetkiniz olmayabilir.')
  }
}

/** Delete a workspace */
export async function deleteWorkspace(id: string): Promise<void> {
  const { error } = await supabase
    .from('workspaces')
    .delete()
    .eq('id', id)
  if (error) throw error
}

/** Insert a new workspace */
export async function insertWorkspace(name: string, owner_id: string): Promise<Workspace> {
  const { data, error } = await supabase
    .from('workspaces')
    .insert({ name, type: 'personal', owner_id })
    .select()
    .single()
  if (error) {
    throw error
  }
  return data as Workspace
}

/** Fetch all groups belonging to a workspace */
export async function fetchGroups(workspaceId: string): Promise<TaskGroup[]> {
  const { data, error } = await supabase
    .from('task_groups')
    .select('*')
    .eq('workspace_id', workspaceId)
    .order('order', { ascending: true })
  if (error) throw error
  return data ?? []
}

/** Delete a group */
export async function deleteGroup(id: string): Promise<void> {
  const { error } = await supabase
    .from('task_groups')
    .delete()
    .eq('id', id)
  if (error) throw error
}

/** Update a group */
export async function updateGroup(
  id: string,
  updates: Partial<Omit<TaskGroup, 'id' | 'created_at'>>
): Promise<void> {
  const { error } = await supabase
    .from('task_groups')
    .update(updates)
    .eq('id', id)
  if (error) throw error
}

/** Fetch all tasks belonging to a workspace (including subtasks) */
/** Fetch all tasks belonging to a workspace (including subtasks and creator info) */
export async function fetchTasks(workspaceId: string): Promise<Task[]> {
  const { data, error } = await supabase
    .from('tasks')
    .select(`
      *,
      task_groups!inner(workspace_id),
      creator:users!tasks_created_by_fkey(id, email, name)
    `)
    .eq('task_groups.workspace_id', workspaceId)
    .order('order', { ascending: true })

  if (error) {
    console.warn("fetchTasks with creator join failed, falling back:", error.message)
    const retry = await supabase
      .from('tasks')
      .select(`
        *,
        task_groups!inner(workspace_id)
      `)
      .eq('task_groups.workspace_id', workspaceId)
      .order('order', { ascending: true })
    if (retry.error) throw retry.error
    return (retry.data ?? []) as Task[]
  }

  return (data ?? []) as Task[]
}

/** Update a single task */
export async function updateTask(
  taskId: string,
  updates: Partial<Omit<Task, 'id' | 'created_at'>>
): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .update(updates)
    .eq('id', taskId)
  if (error) throw error
}

/** Delete a task */
export async function deleteTask(id: string): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .delete()
    .eq('id', id)
  if (error) throw error
}

/**
 * Kullanıcının public.users tablosundaki karşılık gelen id'sini bulur veya oluşturur.
 * tasks.created_by alanı users(id) foreign key'ine bağlıysa bu işlem FK hatasını önler.
 */
export async function getDbUserIdForTasks(authUserId: string, authUserEmail?: string | null): Promise<string> {
  try {
    // 1. public.users tablosunda auth_id, id veya email ile bu kullanıcı var mı kontrol et
    let orQuery = `auth_id.eq.${authUserId},id.eq.${authUserId}`
    if (authUserEmail) {
      orQuery += `,email.eq.${authUserEmail}`
    }
    const { data: existingUser } = await supabase
      .from('users')
      .select('id, auth_id')
      .or(orQuery)
      .maybeSingle()

    if (existingUser?.id) {
      if (!existingUser.auth_id || existingUser.auth_id !== authUserId) {
        await supabase.from('users').update({ auth_id: authUserId }).eq('id', existingUser.id)
      }
      return existingUser.id
    }

    // 2. Yoksa public.users tablosuna id = authUserId ile eklemeyi dene
    if (authUserEmail) {
      const { data: insertedUser, error: insErr } = await supabase
        .from('users')
        .insert({
          id: authUserId,
          auth_id: authUserId,
          email: authUserEmail,
          name: authUserEmail.split('@')[0]
        })
        .select('id')
        .maybeSingle()

      if (!insErr && insertedUser?.id) {
        return insertedUser.id
      }
    }
  } catch (err) {
    console.warn('getDbUserIdForTasks warning:', err)
  }

  // Varsayılan olarak doğrudan authUserId döndür
  return authUserId
}

/** Insert a new task */
export async function insertTask(
  task: Omit<Task, 'id' | 'created_at'>
): Promise<Task> {
  let finalCreatedBy = task.created_by
  if (finalCreatedBy) {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (user && user.id === finalCreatedBy) {
        finalCreatedBy = await getDbUserIdForTasks(user.id, user.email)
      }
    } catch (e) {
      console.warn('Error resolving db user id for insertTask:', e)
    }
  }

  const taskToInsert = { ...task, created_by: finalCreatedBy }

  const { data, error } = await supabase
    .from('tasks')
    .insert(taskToInsert)
    .select(`
      *,
      creator:users!tasks_created_by_fkey(id, email, name)
    `)
    .single()

  // Sütun henüz veritabanına eklenmemişse veya FK hatası olursa güvenli geri dönüş sağla
  if (error && (error.message?.includes('created_by') || error.code === '42703')) {
    console.warn('Task insert with created_by failed, falling back:', error.message)
    const { created_by, ...fallbackTask } = task
    const retry = await supabase
      .from('tasks')
      .insert(fallbackTask)
      .select(`
        *,
        creator:users!tasks_created_by_fkey(id, email, name)
      `)
      .single()
    if (retry.error) {
      // Creator join olmadan son deneme
      const lastRetry = await supabase
        .from('tasks')
        .insert(fallbackTask)
        .select()
        .single()
      if (lastRetry.error) throw lastRetry.error
      return lastRetry.data as Task
    }
    return retry.data as Task
  }

  if (error) throw error
  return data as Task
}

/** Insert a new group */
export async function insertGroup(
  group: Omit<TaskGroup, 'id' | 'created_at'>
): Promise<TaskGroup> {
  const { data, error } = await supabase
    .from('task_groups')
    .insert(group)
    .select()
    .single()
  if (error) {
    throw error
  }
  return data as TaskGroup
}

/** Insert an activity log entry */
export async function logActivity(
  entry: Omit<ActivityLog, 'id' | 'created_at'>
): Promise<void> {
  await supabase.from('activity_log').insert(entry)
}

/**
 * Finds or creates the corresponding Shared workspace for a Personal workspace.
 * Name template: "[Personal Workspace Name] - Shared"
 */
export async function ensureSharedWorkspace(personalWsId: string, userId: string): Promise<Workspace> {
  const { data: personalWs } = await supabase.from('workspaces').select('name').eq('id', personalWsId).single()
  const targetName = `${personalWs?.name || 'Personal'} - Shared`

  // Check if a workspace with this name and type already exists
  const { data: existing } = await supabase
    .from('workspaces')
    .select('*')
    .eq('name', targetName)
    .eq('type', 'shared')
    .maybeSingle()

  if (existing) return existing as Workspace

  // If not found, create a new one
  const { data: newWs, error } = await supabase
    .from('workspaces')
    .insert({ name: targetName, type: 'shared', owner_id: userId })
    .select()
    .single()

  if (error) throw error
  return newWs as Workspace
}

/** Moves a task (and its group if necessary) to another workspace */
export async function moveTaskToWorkspace(taskId: string, targetWsId: string): Promise<void> {
  // 1. Retrieve the current task details
  const { data: task, error: tErr } = await supabase
    .from('tasks')
    .select('*, task_groups(name)')
    .eq('id', taskId)
    .single()

  if (tErr || !task) throw tErr || new Error('Task not found')

  const groupName = (task.task_groups as any).name

  // 2. Check if a group with the same name exists in the target workspace
  let { data: targetGroup } = await supabase
    .from('task_groups')
    .select('id')
    .eq('workspace_id', targetWsId)
    .eq('name', groupName)
    .maybeSingle()

  // 3. If not, create a new group in the target workspace
  if (!targetGroup) {
    const { data: newGroup, error: gErr } = await supabase
      .from('task_groups')
      .insert({
        workspace_id: targetWsId,
        name: groupName,
        color: '#00c875',
        order: 0
      })
      .select()
      .single()
    if (gErr) throw gErr
    targetGroup = newGroup
  }

  // 4. Move the task and all its subtasks to the target group
  if (!targetGroup) throw new Error('Target group could not be created')

  // Main task (if it was a subtask, it becomes a root task)
  const { error: moveErr } = await supabase
    .from('tasks')
    .update({ group_id: targetGroup.id, parent_id: null })
    .eq('id', taskId)

  if (moveErr) throw moveErr

  // Subtasks
  await supabase
    .from('tasks')
    .update({ group_id: targetGroup.id })
    .eq('parent_id', taskId)

  // 5. Log the activity
  await logActivity({
    task_id: taskId,
    user_id: null,
    field: 'workspace_migration',
    old_value: 'personal',
    new_value: 'shared'
  })
}

/** Moves a task (and its subtasks) to the same or a different group. If it is a subtask, it becomes a root task. */
export async function moveTaskToGroup(taskId: string, targetGroupId: string): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .update({ group_id: targetGroupId, parent_id: null })
    .eq('id', taskId)

  if (error) throw error

  // Also move any subtasks to the new group
  await supabase
    .from('tasks')
    .update({ group_id: targetGroupId })
    .eq('parent_id', taskId)
}

/** Moves a task as a subtask under another parent task. */
export async function moveTaskToParent(taskId: string, parentId: string): Promise<void> {
  // First find the parent task's group so the task is moved to the correct group
  const { data: parent } = await supabase
    .from('tasks')
    .select('group_id')
    .eq('id', parentId)
    .single()

  if (!parent) throw new Error('Target parent task not found')

  const { error } = await supabase
    .from('tasks')
    .update({ 
      parent_id: parentId, 
      group_id: parent.group_id 
    })
    .eq('id', taskId)

  if (error) throw error

  // Also move any subtasks to the new group
  await supabase
    .from('tasks')
    .update({ group_id: parent.group_id })
    .eq('parent_id', taskId)
}

/** Updates the order and position of multiple tasks */
export async function updateTasksOrder(updates: { id: string, order: number, group_id?: string, parent_id?: string | null }[]): Promise<void> {
  // Supabase upsert performs a merge if we only provide id and the fields to change, 
  // but it's safer to use individual updates or a single call if we know the schema.
  // We'll use a loop for now to ensure we don't accidentally wipe other fields.
  const promises = updates.map(u => {
    const { id, ...fields } = u
    return supabase.from('tasks').update(fields).eq('id', id)
  })
  
  const results = await Promise.all(promises)
  const firstError = results.find(r => r.error)?.error
  if (firstError) throw firstError
}


/** Recalculates the progress of a parent task based on its subtasks */
export async function recalculateProgress(parentId: string): Promise<void> {
  // First check the parent task's own status
  const { data: parentTask } = await supabase.from('tasks').select('status, progress').eq('id', parentId).single()

  if (parentTask?.status === 'done') {
    if (parentTask.progress !== 100) {
      await supabase.from('tasks').update({ progress: 100 }).eq('id', parentId)
    }
    return
  }

  const { data: subtasks, error } = await supabase
    .from('tasks')
    .select('status')
    .eq('parent_id', parentId)

  if (error) return

  const count = subtasks?.length || 0
  const done = subtasks?.filter((t) => t.status === 'done').length || 0
  const progress = count > 0 ? Math.round((done / count) * 100) : 0

  if (parentTask && parentTask.progress !== progress) {
    await supabase.from('tasks').update({ progress }).eq('id', parentId)
  }
}

/** Fetch workspace members (Profiles + Users + manually added contacts + workspace owner) */
export async function fetchWorkspaceMembers(workspaceId: string): Promise<Profile[]> {
  // 1. Workspace owner'ını al
  const { data: wsData } = await supabase
    .from('workspaces')
    .select('owner_id')
    .eq('id', workspaceId)
    .maybeSingle()

  // 2. workspace_members tablosundaki user_id'leri al (join kullanmadan, doğrudan sütun sorgusu)
  const { data: memberRows, error: memberErr } = await supabase
    .from('workspace_members')
    .select('user_id')
    .eq('workspace_id', workspaceId)

  if (memberErr) console.warn("workspace_members fetch warning:", memberErr.message)

  // 3. Benzersiz kullanıcı kimliklerini topla (owner + üyeler)
  const userIds = new Set<string>()
  if (wsData?.owner_id) userIds.add(wsData.owner_id)
  if (memberRows) {
    memberRows.forEach((m: any) => {
      if (m.user_id) userIds.add(m.user_id)
    })
  }

  // 4. Profiles ve Users tablolarından profilleri çek
  const profileMap = new Map<string, Profile>()

  if (userIds.size > 0) {
    const idList = Array.from(userIds)

    // Profiles tablosundan sorgula
    try {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, email, full_name')
        .in('id', idList)

      if (profiles) {
        profiles.forEach((p: any) => {
          profileMap.set(p.id, { id: p.id, email: p.email, full_name: p.full_name ?? null })
        })
      }
    } catch (e) {
      console.warn("Profiles fetch error:", e)
    }

    // Users tablosundan da sorgula (users.id veya users.auth_id ile eşleşenler)
    try {
      const { data: users } = await supabase
        .from('users')
        .select('id, email, name, auth_id')
        .or(`id.in.(${idList.join(',')}),auth_id.in.(${idList.join(',')})`)

      if (users) {
        users.forEach((u: any) => {
          const profileItem: Profile = {
            id: u.auth_id || u.id,
            email: u.email,
            full_name: u.name ?? null
          }
          if (u.id) profileMap.set(u.id, profileItem)
          if (u.auth_id) profileMap.set(u.auth_id, profileItem)
        })
      }
    } catch (e) {
      console.warn("Users fetch warning:", e)
    }
  }

  // 5. Manuel eklenen kişileri al
  const { data: contacts, error: contactErr } = await supabase
    .from('workspace_contacts')
    .select('id, full_name, email')
    .eq('workspace_id', workspaceId)

  if (contactErr) {
    console.warn("Contacts fetch error:", contactErr.message)
  }

  const contactList = (contacts || []).map((c: any) => ({
    id: c.id,
    email: c.email || `${c.full_name.toLowerCase().replace(/\s+/g, '.')}@manual.local`,
    full_name: c.full_name
  }))

  return [...Array.from(profileMap.values()), ...contactList]
}

export interface WorkspaceMemberInfo {
  userId: string
  email: string
  fullName: string | null
  isOwner: boolean
}

/** Çalışma alanının gerçek üyelerini (owner + workspace_members) döndürür */
export async function fetchWorkspaceMembersList(
  workspaceId: string,
  ownerId?: string | null
): Promise<WorkspaceMemberInfo[]> {
  let resolvedOwnerId = ownerId ?? null
  if (!resolvedOwnerId) {
    const { data: wsData } = await supabase
      .from('workspaces')
      .select('owner_id')
      .eq('id', workspaceId)
      .maybeSingle()
    resolvedOwnerId = wsData?.owner_id ?? null
  }

  const { data: memberRows, error: memberErr } = await supabase
    .from('workspace_members')
    .select('user_id')
    .eq('workspace_id', workspaceId)

  if (memberErr) {
    throw memberErr
  }

  const userIds = new Set<string>()
  if (resolvedOwnerId) userIds.add(resolvedOwnerId)
  for (const row of memberRows ?? []) {
    if (row.user_id) userIds.add(row.user_id)
  }

  if (userIds.size === 0) return []

  const idList = Array.from(userIds)
  const profileMap = new Map<string, { email: string; fullName: string | null }>()

  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, email, full_name')
    .in('id', idList)

  for (const p of profiles ?? []) {
    if (p.id && p.email) {
      profileMap.set(p.id, { email: p.email, fullName: p.full_name ?? null })
    }
  }

  // Profiles tablosunda e-postası eksik olan kayıtlar için users tablosundan tamamla
  const missingIds = idList.filter((id) => !profileMap.has(id))
  if (missingIds.length > 0) {
    const { data: users } = await supabase
      .from('users')
      .select('id, auth_id, email, name')
      .or(`id.in.(${missingIds.join(',')}),auth_id.in.(${missingIds.join(',')})`)

    for (const u of users ?? []) {
      const key = u.auth_id || u.id
      if (key && u.email && !profileMap.has(key)) {
        profileMap.set(key, { email: u.email, fullName: u.name ?? null })
      }
    }
  }

  const members: WorkspaceMemberInfo[] = idList.map((id) => {
    const profile = profileMap.get(id)
    return {
      userId: id,
      email: profile?.email || 'Bilinmeyen kullanıcı',
      fullName: profile?.fullName ?? null,
      isOwner: id === resolvedOwnerId,
    }
  })

  // Sahibi (owner) listenin en üstünde tut
  return members.sort((a, b) => Number(b.isOwner) - Number(a.isOwner))
}

/** Çalışma alanından bir üyeyi çıkarır (Sadece owner yetkisiyle çalışır) */
export async function removeWorkspaceMember(workspaceId: string, userId: string): Promise<string> {
  const { data, error } = await supabase.rpc('remove_workspace_member', {
    p_workspace_id: workspaceId,
    p_user_id: userId,
  })

  if (error) {
    const msg = error.message?.toLowerCase() || ''
    if (msg.includes('remove_workspace_member') && (msg.includes('does not exist') || msg.includes('schema cache'))) {
      throw new Error(
        'Üye çıkarma fonksiyonu veritabanında henüz kurulmamış. supabase_member_removal.sql dosyasını Supabase SQL Editor içinde çalıştırın.'
      )
    }
    throw error
  }

  const result = data as { success?: boolean; message?: string } | null
  if (result && result.success === false) {
    throw new Error(result.message || 'Üye çıkarılamadı.')
  }

  return result?.message || 'Üye çalışma alanından çıkarıldı.'
}

/** Add a manual assignee contact
 *
 * DB Requirement (run once in Supabase):
 * ─────────────────────────────────────────────
 * CREATE TABLE IF NOT EXISTS workspace_contacts (
 *   id        UUID DEFAULT gen_random_uuid() PRIMARY KEY,
 *   workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 *   full_name TEXT NOT NULL,
 *   email     TEXT,
 *   created_at TIMESTAMPTZ DEFAULT NOW()
 * );
 * -- If a FK constraint exists on tasks.assigned_to, remove it:
 * ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_assigned_to_fkey;
 */
export async function insertWorkspaceContact(workspaceId: string, fullName: string): Promise<Profile> {
  const email = `${fullName.toLowerCase().replace(/\s+/g, '.')}@manual.local`

  const { data, error } = await supabase
    .from('workspace_contacts')
    .insert({
      workspace_id: workspaceId,
      full_name: fullName,
      email
    })
    .select()
    .single()

  if (error) throw error

  return {
    id: data.id,
    email: data.email ?? email,
    full_name: data.full_name
  }
}

/** Move a group along with all its tasks to another workspace */
export async function moveGroupToWorkspace(groupId: string, targetWsId: string) {
  // 1. Get the target workspace type (if shared, assignee will be reset)
  const { data: ws } = await supabase
    .from('workspaces')
    .select('type')
    .eq('id', targetWsId)
    .single()

  // 2. Update the group
  const { error: groupErr } = await supabase
    .from('task_groups')
    .update({ workspace_id: targetWsId })
    .eq('id', groupId)

  if (groupErr) throw groupErr

  // 3. If the target is shared, reset the assignee for all tasks in the group
  if (ws?.type === 'shared') {
    const { error: taskErr } = await supabase
      .from('tasks')
      .update({ assigned_to: null })
      .eq('group_id', groupId)

    if (taskErr) console.error("Task update error during move:", taskErr)
  }
}

// ============================================================
// Comments & Attachments
// ============================================================

export async function fetchWorkspaceCommentCounts(workspaceId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from('tasks')
    .select(`
      id,
      task_groups!inner(workspace_id),
      task_comments(count)
    `)
    .eq('task_groups.workspace_id', workspaceId)

  if (error) {
    console.error("fetchWorkspaceCommentCounts error:", error)
    return {}
  }

  const counts: Record<string, number> = {}
  data?.forEach((row: any) => {
    let count = 0
    if (row.task_comments) {
      if (Array.isArray(row.task_comments)) {
        count = row.task_comments[0]?.count || 0
      } else {
        count = row.task_comments.count || 0
      }
    }
    counts[row.id] = count
  })

  return counts
}

export async function fetchTaskComments(taskId: string): Promise<TaskComment[]> {
  const { data, error } = await supabase
    .from('task_comments')
    .select(`
      *,
      profiles ( email )
    `)
    .eq('task_id', taskId)
    .order('created_at', { ascending: true })

  if (error) {
    console.error("Comments fetch error:", error)
    return []
  }

  return (data as any[]).map(c => ({
    ...c,
    user_email: c.profiles?.email
  })) as TaskComment[]
}

export async function insertTaskComment(comment: Omit<TaskComment, 'id' | 'created_at' | 'user_email'>): Promise<TaskComment> {
  const { data, error } = await supabase
    .from('task_comments')
    .insert(comment)
    .select(`
      *,
      profiles ( email )
    `)
    .single()

  if (error) throw error
  return {
    ...data,
    user_email: data.profiles?.email
  } as TaskComment
}

/** Yorum eki için maksimum dosya boyutu (10 MB) */
export const MAX_COMMENT_ATTACHMENT_SIZE = 10 * 1024 * 1024

/** Dosyanın desteklenen bir görsel veya PDF olup olmadığını kontrol eder */
export function isSupportedCommentAttachment(file: File): boolean {
  if (file.type.startsWith('image/') || file.type === 'application/pdf') {
    return true
  }
  // Bazı mobil tarayıcılarda PDF için MIME tipi boş gelebilir; uzantıdan doğrula
  return file.name.toLowerCase().endsWith('.pdf')
}

/** Verilen URL'in PDF dosyasına ait olup olmadığını kontrol eder */
export function isPdfAttachmentUrl(url: string): boolean {
  try {
    const cleanUrl = url.split('?')[0].split('#')[0].toLowerCase()
    return cleanUrl.endsWith('.pdf')
  } catch {
    return false
  }
}

/** URL'den kullanıcı dostu dosya adı çıkarır */
export function getAttachmentFileName(url: string): string {
  try {
    const pathname = new URL(url).pathname
    const rawName = decodeURIComponent(pathname.split('/').pop() || 'dosya.pdf')
    // Otomatik eklenen _<timestamp> sonekini temizleyip okunaklı ad döndür
    const cleaned = rawName.replace(/_\d{10,}(?=\.[^.]+$)/, '')
    return cleaned || 'dosya.pdf'
  } catch {
    const fallback = url.split('?')[0].split('/').pop() || 'dosya.pdf'
    return decodeURIComponent(fallback)
  }
}

/** Dosya adını Storage yolu için güvenli hâle getirir */
function sanitizeStorageFileName(fileName: string): string {
  const lastDot = fileName.lastIndexOf('.')
  const baseName = lastDot > 0 ? fileName.slice(0, lastDot) : fileName
  const ext = lastDot > 0 ? fileName.slice(lastDot + 1).toLowerCase() : ''

  const safeBase = baseName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'dosya'

  const timestamp = Date.now()
  return ext ? `${safeBase}_${timestamp}.${ext}` : `${safeBase}_${timestamp}`
}

/** Yorum eki (görsel veya PDF) yükler ve public URL döndürür */
export async function uploadCommentAttachment(file: File): Promise<string> {
  if (!isSupportedCommentAttachment(file)) {
    throw new Error('Sadece görsel dosyaları ve PDF desteklenir.')
  }

  if (file.size > MAX_COMMENT_ATTACHMENT_SIZE) {
    throw new Error('Dosya boyutu 10 MB sınırını aşamaz.')
  }

  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  const fileName = sanitizeStorageFileName(file.name)
  const folder = isPdf ? 'comment-files' : 'comment-images'
  const filePath = `${folder}/${fileName}`
  const contentType = isPdf ? 'application/pdf' : (file.type || undefined)

  const { error: uploadError } = await supabase.storage
    .from('task-attachments')
    .upload(filePath, file, {
      contentType,
      upsert: false,
    })

  if (uploadError) {
    const msg = uploadError.message?.toLowerCase() || ''
    if (msg.includes('mime') || msg.includes('not supported') || msg.includes('invalid')) {
      throw new Error(
        'PDF yükleme Supabase Storage bucket ayarlarında kısıtlı görünüyor. task-attachments bucket ayarlarına "application/pdf" MIME tipini ekleyin.'
      )
    }
    if (msg.includes('size') || msg.includes('large') || msg.includes('limit')) {
      throw new Error('Dosya boyutu Supabase Storage bucket limitini aşıyor (hedef limit: 10 MB).')
    }
    throw uploadError
  }

  const { data } = supabase.storage
    .from('task-attachments')
    .getPublicUrl(filePath)

  return data.publicUrl
}

/** Geriye uyumluluk için korunmuş yükleme sarmalayıcısı */
export async function uploadCommentImage(file: File): Promise<string> {
  return uploadCommentAttachment(file)
}

/** Görsel veya PDF ekini PC ve mobil cihazlarda güvenle indirir */
export async function downloadCommentAttachment(url: string, fallbackName?: string): Promise<void> {
  const fileName = fallbackName || getAttachmentFileName(url)

  try {
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`Dosya indirilemedi (${response.status})`)
    }
    const blob = await response.blob()
    const blobUrl = URL.createObjectURL(blob)

    const link = document.createElement('a')
    link.href = blobUrl
    link.download = fileName
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    // Tarayıcının indirmeyi başlatabilmesi için blob URL'ini kısa süre sonra serbest bırak
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500)
  } catch {
    // Fallback: CORS veya mobil tarayıcı kısıtında Supabase download parametresiyle yeni sekmede aç
    const separator = url.includes('?') ? '&' : '?'
    const downloadUrl = `${url}${separator}download=${encodeURIComponent(fileName)}`
    window.open(downloadUrl, '_blank', 'noopener,noreferrer')
  }
}

export async function deleteTaskComment(commentId: string): Promise<void> {
  const { error } = await supabase
    .from('task_comments')
    .delete()
    .eq('id', commentId)

  if (error) throw error
}

export async function deleteAllTaskComments(taskId: string): Promise<void> {
  const { error } = await supabase
    .from('task_comments')
    .delete()
    .eq('task_id', taskId)

  if (error) throw error
}

export async function markSubtasksDone(parentId: string): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .update({ status: 'done', progress: 100 })
    .eq('parent_id', parentId)

  if (error) throw error
}

/** Profil veya User ID'si ile kullanıcının email adresini doğrudan çeker */
export async function fetchProfileEmail(userId: string): Promise<string | null> {
  // 1. Önce profiles tablosundan dene
  try {
    const { data: profile } = await supabase
      .from('profiles')
      .select('email')
      .eq('id', userId)
      .maybeSingle()

    if (profile?.email) {
      return profile.email
    }
  } catch (e) {
    console.warn('fetchProfileEmail profiles error:', e)
  }

  // 2. Bulunamazsa users tablosundan (id veya auth_id) dene
  try {
    const { data: userRow } = await supabase
      .from('users')
      .select('email')
      .or(`id.eq.${userId},auth_id.eq.${userId}`)
      .maybeSingle()

    if (userRow?.email) {
      return userRow.email
    }
  } catch (e) {
    console.warn('fetchProfileEmail users error:', e)
  }

  return null
}

/** Ortak çalışma alanındaki tüm görevlerin kişi bazlı durumlarını çeker */
export async function fetchTaskUserStatuses(workspaceId: string): Promise<TaskUserStatus[]> {
  const { data, error } = await supabase
    .from('task_user_statuses')
    .select(`
      id,
      task_id,
      user_id,
      status,
      updated_at,
      tasks!inner(
        group_id,
        task_groups!inner(workspace_id)
      )
    `)
    .eq('tasks.task_groups.workspace_id', workspaceId)

  if (error) {
    console.warn('fetchTaskUserStatuses warning:', error.message)
    return []
  }

  return (data ?? []).map((row: any) => ({
    id: row.id,
    task_id: row.task_id,
    user_id: row.user_id,
    status: row.status as TaskStatus,
    updated_at: row.updated_at,
  }))
}

/** Kullanıcının bir görevdeki kendi durumunu ekler veya günceller */
export async function upsertTaskUserStatusDb(
  taskId: string,
  userId: string,
  status: TaskStatus
): Promise<TaskUserStatus> {
  const { data, error } = await supabase
    .from('task_user_statuses')
    .upsert(
      {
        task_id: taskId,
        user_id: userId,
        status,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'task_id,user_id' }
    )
    .select('id, task_id, user_id, status, updated_at')
    .single()

  if (error) throw error
  return data as TaskUserStatus
}

/** Bir kullanıcının birden fazla alt görevdeki durumunu topluca günceller */
export async function markSubtasksUserStatusDb(
  subtaskIds: string[],
  userId: string,
  status: TaskStatus
): Promise<TaskUserStatus[]> {
  if (subtaskIds.length === 0) return []
  const now = new Date().toISOString()
  const rows = subtaskIds.map((taskId) => ({
    task_id: taskId,
    user_id: userId,
    status,
    updated_at: now,
  }))

  const { data, error } = await supabase
    .from('task_user_statuses')
    .upsert(rows, { onConflict: 'task_id,user_id' })
    .select('id, task_id, user_id, status, updated_at')

  if (error) throw error
  return (data ?? []) as TaskUserStatus[]
}
