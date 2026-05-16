
-- 1) Edit gating: drop direct user UPDATE on posts/comments; keep admin update
DROP POLICY IF EXISTS "posts_update_own" ON public.posts;
DROP POLICY IF EXISTS "comments_update_own" ON public.comments;

-- Edit RPCs (SECURITY DEFINER) — moderation override flag is set by the server fn
CREATE OR REPLACE FUNCTION public.edit_post(_post_id uuid, _title text, _content text, _override boolean, _override_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  uid uuid := auth.uid();
  owner uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'must be authenticated'; END IF;
  SELECT user_id INTO owner FROM public.posts WHERE id = _post_id;
  IF owner IS NULL THEN RAISE EXCEPTION 'not found'; END IF;
  IF owner <> uid AND NOT public.has_role(uid, 'admin') THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  IF _title IS NULL OR length(btrim(_title)) = 0 OR length(_title) > 200 THEN
    RAISE EXCEPTION 'invalid title';
  END IF;
  IF length(coalesce(_content,'')) > 20000 THEN RAISE EXCEPTION 'content too long'; END IF;

  UPDATE public.posts
     SET title = _title,
         content = coalesce(_content,''),
         updated_at = now(),
         flagged_for_review = CASE WHEN coalesce(_override,false) THEN true ELSE flagged_for_review END,
         flag_reason = CASE WHEN coalesce(_override,false) THEN coalesce(_override_reason,'user override') ELSE flag_reason END
   WHERE id = _post_id;

  IF coalesce(_override,false) THEN
    INSERT INTO public.notifications(user_id, actor_id, type, post_id, reason, count)
    SELECT ur.user_id, uid, 'flagged', _post_id, coalesce(_override_reason,'user override'), 1
    FROM public.user_roles ur
    WHERE ur.role='admin' AND ur.user_id <> uid
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = ur.user_id AND n.type='flagged'
          AND n.post_id IS NOT DISTINCT FROM _post_id
          AND n.comment_id IS NULL
          AND n.created_at > now() - interval '24 hours'
      );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.edit_comment(_comment_id uuid, _content text, _override boolean, _override_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  uid uuid := auth.uid();
  owner uuid;
  parent uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'must be authenticated'; END IF;
  SELECT user_id, post_id INTO owner, parent FROM public.comments WHERE id = _comment_id;
  IF owner IS NULL THEN RAISE EXCEPTION 'not found'; END IF;
  IF owner <> uid AND NOT public.has_role(uid, 'admin') THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  IF _content IS NULL OR length(btrim(_content)) = 0 OR length(_content) > 5000 THEN
    RAISE EXCEPTION 'invalid content';
  END IF;

  UPDATE public.comments
     SET content = _content,
         updated_at = now(),
         flagged_for_review = CASE WHEN coalesce(_override,false) THEN true ELSE flagged_for_review END,
         flag_reason = CASE WHEN coalesce(_override,false) THEN coalesce(_override_reason,'user override') ELSE flag_reason END
   WHERE id = _comment_id;

  IF coalesce(_override,false) THEN
    INSERT INTO public.notifications(user_id, actor_id, type, post_id, comment_id, reason, count)
    SELECT ur.user_id, uid, 'flagged', parent, _comment_id, coalesce(_override_reason,'user override'), 1
    FROM public.user_roles ur
    WHERE ur.role='admin' AND ur.user_id <> uid
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = ur.user_id AND n.type='flagged'
          AND n.comment_id IS NOT DISTINCT FROM _comment_id
          AND n.created_at > now() - interval '24 hours'
      );
  END IF;
END;
$$;

-- togglePin via admin RPC (admin RLS UPDATE policy still exists, so this is optional;
-- we keep the existing client path which is admin-gated by policy).

-- 2) Likes anonymity: restrict SELECT so users can't link content to user_ids
DROP POLICY IF EXISTS "likes_select_all" ON public.likes;
CREATE POLICY "likes_select_own" ON public.likes
  FOR SELECT USING (auth.uid() = user_id);

-- Aggregate accessor used by clients
CREATE OR REPLACE FUNCTION public.like_summary(_post_id uuid, _comment_id uuid)
RETURNS TABLE(cnt integer, liked boolean)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    (SELECT count(*)::int FROM public.likes l
       WHERE (_post_id IS NOT NULL AND l.post_id = _post_id AND l.comment_id IS NULL)
          OR (_comment_id IS NOT NULL AND l.comment_id = _comment_id)),
    EXISTS (
      SELECT 1 FROM public.likes l
       WHERE l.user_id = auth.uid()
         AND ((_post_id IS NOT NULL AND l.post_id = _post_id AND l.comment_id IS NULL)
           OR (_comment_id IS NOT NULL AND l.comment_id = _comment_id))
    );
$$;

-- Admin total likes count
CREATE OR REPLACE FUNCTION public.total_likes()
RETURNS integer
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE n integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  SELECT count(*)::int INTO n FROM public.likes;
  RETURN n;
END;
$$;
