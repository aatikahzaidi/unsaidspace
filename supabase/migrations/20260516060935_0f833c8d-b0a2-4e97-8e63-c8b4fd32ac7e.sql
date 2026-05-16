
-- 1. Posts/comments owner UPDATE: forbid changing moderation columns
DROP POLICY IF EXISTS posts_update_own ON public.posts;
CREATE POLICY posts_update_own ON public.posts
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND flagged_for_review IS NOT DISTINCT FROM (SELECT p.flagged_for_review FROM public.posts p WHERE p.id = posts.id)
    AND flag_reason IS NOT DISTINCT FROM (SELECT p.flag_reason FROM public.posts p WHERE p.id = posts.id)
    AND is_pinned IS NOT DISTINCT FROM (SELECT p.is_pinned FROM public.posts p WHERE p.id = posts.id)
  );

DROP POLICY IF EXISTS comments_update_own ON public.comments;
CREATE POLICY comments_update_own ON public.comments
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND flagged_for_review IS NOT DISTINCT FROM (SELECT c.flagged_for_review FROM public.comments c WHERE c.id = comments.id)
    AND flag_reason IS NOT DISTINCT FROM (SELECT c.flag_reason FROM public.comments c WHERE c.id = comments.id)
  );

-- 2. Hide moderation columns from public reads via column-level grants
REVOKE SELECT (flagged_for_review, flag_reason) ON public.posts FROM anon, authenticated;
REVOKE SELECT (flagged_for_review, flag_reason) ON public.comments FROM anon, authenticated;

-- 3. user_roles: restrict SELECT to own row or admins
DROP POLICY IF EXISTS "anyone can read roles" ON public.user_roles;
CREATE POLICY "users read own role" ON public.user_roles
  FOR SELECT
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 4. Replace hardcoded admin email in signup trigger
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'user')
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

-- 5. Lock down SECURITY DEFINER function execution
REVOKE ALL ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_comment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_like() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_pin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_admins_on_suggestion() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user_role() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;

-- Keep RPCs callable by authenticated users only
REVOKE ALL ON FUNCTION public.flag_for_review(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.flag_for_review(uuid, uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_remove_with_reason(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_remove_with_reason(uuid, uuid, text) TO authenticated;

-- 6. Storage: add owner-scoped UPDATE policy and remove broad listing
DROP POLICY IF EXISTS "post images readable" ON storage.objects;
CREATE POLICY "owners list own post images" ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'post-images'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );

CREATE POLICY "users update own post images" ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'post-images'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  )
  WITH CHECK (
    bucket_id = 'post-images'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );
