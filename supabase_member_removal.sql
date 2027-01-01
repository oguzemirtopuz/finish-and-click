-- ==============================================================================
-- ÇALIŞMA ALANI ÜYE ÇIKARMA (MEMBER REMOVAL) KURULUMU
-- Idempotenttir: Tekrar tekrar güvenle çalıştırılabilir.
-- Supabase Dashboard > SQL Editor bölümünde çalıştırın.
-- ==============================================================================

-- 1. RLS Delete Politikası: Sadece workspace sahibi (owner) kendisi dışındaki üyeleri çıkarabilir
DROP POLICY IF EXISTS "Members - Delete" ON public.workspace_members;
CREATE POLICY "Members - Delete" ON public.workspace_members FOR DELETE USING (
  workspace_id IN (SELECT id FROM public.workspaces WHERE owner_id = auth.uid())
  AND user_id != auth.uid()
);

-- 2. RPC: Güvenli üye çıkarma fonksiyonu
CREATE OR REPLACE FUNCTION public.remove_workspace_member(p_workspace_id UUID, p_user_id UUID)
RETURNS json AS $$
DECLARE
  v_owner_id UUID;
  v_deleted_count INTEGER;
BEGIN
  -- Çağıran kullanıcının workspace sahibi olduğunu doğrula
  SELECT owner_id INTO v_owner_id
  FROM public.workspaces
  WHERE id = p_workspace_id;

  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'Çalışma alanı bulunamadı!';
  END IF;

  IF v_owner_id != auth.uid() THEN
    RAISE EXCEPTION 'Bu çalışma alanından üye çıkarma yetkiniz yok!';
  END IF;

  IF p_user_id = v_owner_id THEN
    RAISE EXCEPTION 'Çalışma alanı sahibi çıkarılamaz!';
  END IF;

  DELETE FROM public.workspace_members
  WHERE workspace_id = p_workspace_id
    AND user_id = p_user_id;

  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

  IF v_deleted_count = 0 THEN
    RETURN json_build_object('success', false, 'message', 'Üye bu çalışma alanında bulunamadı.');
  END IF;

  RETURN json_build_object('success', true, 'message', 'Üye çalışma alanından çıkarıldı.');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- PostgREST şema önbelleğini yenile
NOTIFY pgrst, 'reload schema';
