
-- 1. Anonymity-preserving views for posts and comments
CREATE OR REPLACE VIEW public.posts_public AS
SELECT id, title, content, category, image_url, is_pinned, pinned_at,
       flagged_for_review, flag_reason, created_at, updated_at,
       (user_id = auth.uid()) AS is_mine
FROM public.posts;

GRANT SELECT ON public.posts_public TO anon, authenticated;

CREATE OR REPLACE VIEW public.comments_public AS
SELECT id, post_id, parent_comment_id, content, created_at, updated_at,
       flagged_for_review, flag_reason,
       (user_id = auth.uid()) AS is_mine
FROM public.comments;

GRANT SELECT ON public.comments_public TO anon, authenticated;

-- 2. Restrict base table SELECT to owner / admin (RPCs use SECURITY DEFINER, views bypass RLS)
DROP POLICY IF EXISTS "posts_select_all" ON public.posts;
CREATE POLICY "posts_select_own_or_admin" ON public.posts
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "comments_select_all" ON public.comments;
CREATE POLICY "comments_select_own_or_admin" ON public.comments
  FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 3. Admin view for suggestions (omits user_id)
CREATE OR REPLACE VIEW public.suggestions_admin AS
SELECT id, content, status, admin_reply, admin_reply_at, reply_read, created_at
FROM public.suggestions;

GRANT SELECT ON public.suggestions_admin TO authenticated;

-- Add RLS-style guard via view security_invoker for admin view
ALTER VIEW public.suggestions_admin SET (security_invoker = on);

-- Replace admin SELECT policy on base suggestions: admins now read through suggestions_admin only
DROP POLICY IF EXISTS "admin reads suggestions" ON public.suggestions;
CREATE POLICY "admin reads suggestions via view" ON public.suggestions
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
-- (Required so suggestions_admin view, with security_invoker, can still return rows for admins.)

-- 4. Lock down SECURITY DEFINER functions: remove public/anon EXECUTE, keep what's needed
REVOKE EXECUTE ON FUNCTION public.admin_reply_suggestion(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reply_suggestion(uuid, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.create_comment(uuid, text, boolean, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_comment(uuid, text, boolean, text, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.edit_comment(uuid, text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.edit_comment(uuid, text, boolean, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.edit_post(uuid, text, text, boolean, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.edit_post(uuid, text, text, boolean, text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.mark_suggestion_replies_read() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_suggestion_replies_read() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.total_likes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.total_likes() TO authenticated;

-- Trigger function: should never be called directly
REVOKE EXECUTE ON FUNCTION public.decrement_on_unlike() FROM PUBLIC, anon, authenticated;
