-- ==============================================================================
-- Ortak Çalışma Alanlarında Kişi Bazlı Görev Durumu (task_user_statuses)
-- ==============================================================================
-- Bu script'i Supabase Dashboard -> SQL Editor üzerinden çalıştırın.

CREATE TABLE IF NOT EXISTS public.task_user_statuses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'test', 'done', 'stuck', 'waiting')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT task_user_statuses_task_user_unique UNIQUE (task_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_task_user_statuses_task_id ON public.task_user_statuses(task_id);
CREATE INDEX IF NOT EXISTS idx_task_user_statuses_user_id ON public.task_user_statuses(user_id);

-- RLS Etkinleştirme
ALTER TABLE public.task_user_statuses ENABLE ROW LEVEL SECURITY;

-- Çalışma alanı üyeleri, çalışma alanındaki görevlerin kişi bazlı durumlarını görebilir
DROP POLICY IF EXISTS "Task User Statuses - Select" ON public.task_user_statuses;
CREATE POLICY "Task User Statuses - Select" ON public.task_user_statuses
FOR SELECT USING (
  EXISTS (
    SELECT 1
    FROM public.tasks t
    JOIN public.task_groups g ON g.id = t.group_id
    WHERE t.id = task_user_statuses.task_id
      AND public.has_workspace_access(g.workspace_id)
  )
);

-- Kullanıcılar sadece kendi durum kayıtlarını ekleyebilir
DROP POLICY IF EXISTS "Task User Statuses - Insert" ON public.task_user_statuses;
CREATE POLICY "Task User Statuses - Insert" ON public.task_user_statuses
FOR INSERT WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.tasks t
    JOIN public.task_groups g ON g.id = t.group_id
    WHERE t.id = task_user_statuses.task_id
      AND public.has_workspace_access(g.workspace_id)
  )
);

-- Kullanıcılar sadece kendi durum kayıtlarını güncelleyebilir
DROP POLICY IF EXISTS "Task User Statuses - Update" ON public.task_user_statuses;
CREATE POLICY "Task User Statuses - Update" ON public.task_user_statuses
FOR UPDATE USING (
  user_id = auth.uid()
) WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.tasks t
    JOIN public.task_groups g ON g.id = t.group_id
    WHERE t.id = task_user_statuses.task_id
      AND public.has_workspace_access(g.workspace_id)
  )
);

-- Kullanıcılar sadece kendi durum kayıtlarını silebilir
DROP POLICY IF EXISTS "Task User Statuses - Delete" ON public.task_user_statuses;
CREATE POLICY "Task User Statuses - Delete" ON public.task_user_statuses
FOR DELETE USING (
  user_id = auth.uid()
);

-- Realtime yayınını aç (anlık güncelleme için)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'task_user_statuses'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.task_user_statuses;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
