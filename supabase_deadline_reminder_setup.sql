-- ==============================================================================
-- GÖREV BİTİŞ TARİHİ (TIMELINE END_DATE) HATIRLATMA E-POSTA KURULUMU
-- ==============================================================================
-- Her gün Türkiye saatiyle 09:00'da (06:00 UTC) çalışır ve bitiş tarihi yarın
-- olan görevler için çalışma alanı üyelerine (görevi 'done' yapanlar hariç)
-- hatırlatma e-postası gönderen Edge Function'ı tetikler.
-- Kişisel ve ortak (shared) çalışma alanlarının ikisinde de geçerlidir.
--
-- ÖN KOŞULLAR:
--   1. Edge Function'ı deploy edin: supabase/functions/send-deadline-reminders
--   2. Supabase Edge Function secrets içinde RESEND_API_KEY tanımlı olmalı
--   3. Aşağıdaki <YOUR_SUPABASE_SERVICE_ROLE_KEY> alanını kendi anahtarınızla
--      değiştirin (dosyayı gerçek anahtarla Git'e commit etmeyin!)
--
-- Bu script idempotenttir: arka arkaya birden fazla kez çalıştırılabilir.
-- ==============================================================================


-- ─── Adım 1: Gerekli uzantıları etkinleştir ──────────────────────────────────
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;


-- ─── Adım 2: Mükerrer gönderimi önleyen hatırlatma log tablosu ───────────────
CREATE TABLE IF NOT EXISTS public.task_reminder_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  target_date DATE NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT task_reminder_logs_unique UNIQUE (task_id, recipient_email, target_date)
);

CREATE INDEX IF NOT EXISTS idx_task_reminder_logs_target_date
  ON public.task_reminder_logs(target_date);

CREATE INDEX IF NOT EXISTS idx_task_reminder_logs_task_id
  ON public.task_reminder_logs(task_id);

-- RLS etkinleştir (yalnızca service_role erişimi; istemciler okuyamaz/yazamaz)
ALTER TABLE public.task_reminder_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Task Reminder Logs - Service Role Only" ON public.task_reminder_logs;
CREATE POLICY "Task Reminder Logs - Service Role Only" ON public.task_reminder_logs
FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');


-- ─── Adım 3: Günlük cron görevini oluştur (09:00 TR = 06:00 UTC) ────────────
-- Aynı isimde eski bir görev varsa güvenli şekilde kaldırıp yeniden oluşturur
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'send-deadline-reminders-daily'
  ) THEN
    PERFORM cron.unschedule('send-deadline-reminders-daily');
  END IF;
END $$;

SELECT cron.schedule(
  'send-deadline-reminders-daily',
  '0 6 * * *', -- Her gün 06:00 UTC = 09:00 Europe/Istanbul (TR)
  $$
  SELECT net.http_post(
    url     := 'https://bbdyrhuluflyuvzzshny.supabase.co/functions/v1/send-deadline-reminders',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer <YOUR_SUPABASE_SERVICE_ROLE_KEY>'
    ),
    body    := '{}'::jsonb
  );
  $$
);


-- ─── Şema önbelleğini yenile ─────────────────────────────────────────────────
NOTIFY pgrst, 'reload schema';

-- ==============================================================================
-- MANUEL TEST (İsteğe bağlı - gerçek mail atmadan önizleme için):
--   SELECT net.http_post(
--     url     := 'https://bbdyrhuluflyuvzzshny.supabase.co/functions/v1/send-deadline-reminders',
--     headers := jsonb_build_object(
--       'Content-Type',  'application/json',
--       'Authorization', 'Bearer <YOUR_SUPABASE_SERVICE_ROLE_KEY>'
--     ),
--     body    := '{"target_date": "2026-12-31", "dry_run": true}'::jsonb
--   );
-- ==============================================================================
