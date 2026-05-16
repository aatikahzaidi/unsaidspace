-- 1) Lock down direct INSERT on posts/comments. All creation must route through
--    server functions that run AI moderation first.
REVOKE INSERT ON public.posts FROM anon, authenticated;
REVOKE INSERT ON public.comments FROM anon, authenticated;
DROP POLICY IF EXISTS posts_insert_own ON public.posts;
DROP POLICY IF EXISTS comments_insert_own ON public.comments;

-- 2) Server-side post creation RPC. SECURITY DEFINER so it can insert despite
--    the revoked grants. Caller must be authenticated. The server function in
--    application code is the only place that calls this — after running
--    moderation. If `_override` is true the post is inserted but flagged for
--    admin review.
CREATE OR REPLACE FUNCTION public.create_post(
  _title text,
  _content text,
  _category text,
  _image_url text,
  _override boolean,
  _override_reason text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  new_id uuid;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'must be authenticated';
  END IF;
  IF _title IS NULL OR length(btrim(_title)) = 0 OR length(_title) > 200 THEN
    RAISE EXCEPTION 'invalid title';
  END IF;
  IF length(coalesce(_content, '')) > 20000 THEN
    RAISE EXCEPTION 'content too long';
  END IF;

  INSERT INTO public.posts(user_id, title, content, category, image_url,
                           flagged_for_review, flag_reason)
  VALUES (uid, _title, coalesce(_content, ''), coalesce(_category, 'thoughts'),
          _image_url, coalesce(_override, false),
          CASE WHEN coalesce(_override, false) THEN coalesce(_override_reason, 'user override') ELSE NULL END)
  RETURNING id INTO new_id;

  IF coalesce(_override, false) THEN
    INSERT INTO public.notifications(user_id, actor_id, type, post_id, reason, count)
    SELECT ur.user_id, uid, 'flagged', new_id, coalesce(_override_reason, 'user override'), 1
    FROM public.user_roles ur
    WHERE ur.role = 'admin' AND ur.user_id <> uid;
  END IF;

  RETURN new_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_post(text, text, text, text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_post(text, text, text, text, boolean, text) TO authenticated;

-- 3) Server-side comment creation RPC.
CREATE OR REPLACE FUNCTION public.create_comment(
  _post_id uuid,
  _content text,
  _override boolean,
  _override_reason text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  new_id uuid;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'must be authenticated';
  END IF;
  IF _post_id IS NULL THEN
    RAISE EXCEPTION 'post required';
  END IF;
  IF _content IS NULL OR length(btrim(_content)) = 0 OR length(_content) > 5000 THEN
    RAISE EXCEPTION 'invalid content';
  END IF;

  INSERT INTO public.comments(post_id, user_id, content,
                              flagged_for_review, flag_reason)
  VALUES (_post_id, uid, _content, coalesce(_override, false),
          CASE WHEN coalesce(_override, false) THEN coalesce(_override_reason, 'user override') ELSE NULL END)
  RETURNING id INTO new_id;

  IF coalesce(_override, false) THEN
    INSERT INTO public.notifications(user_id, actor_id, type, post_id, comment_id, reason, count)
    SELECT ur.user_id, uid, 'flagged', _post_id, new_id, coalesce(_override_reason, 'user override'), 1
    FROM public.user_roles ur
    WHERE ur.role = 'admin' AND ur.user_id <> uid;
  END IF;

  RETURN new_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_comment(uuid, text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_comment(uuid, text, boolean, text) TO authenticated;

-- 4) Dedupe flag_for_review so a single user cannot flood admin notifications
--    by hammering the RPC. Re-flagging the same content within a 24h window
--    becomes a no-op.
CREATE OR REPLACE FUNCTION public.flag_for_review(_post_id uuid, _comment_id uuid, _reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'must be authenticated';
  END IF;

  IF _post_id IS NOT NULL THEN
    UPDATE public.posts SET flagged_for_review = true, flag_reason = _reason WHERE id = _post_id;
  ELSIF _comment_id IS NOT NULL THEN
    UPDATE public.comments SET flagged_for_review = true, flag_reason = _reason WHERE id = _comment_id;
  ELSE
    RETURN;
  END IF;

  -- Skip notifying any admin who already has a recent 'flagged' notification
  -- for this exact post/comment.
  INSERT INTO public.notifications(user_id, actor_id, type, post_id, comment_id, reason, count)
  SELECT ur.user_id, actor, 'flagged', _post_id, _comment_id, _reason, 1
  FROM public.user_roles ur
  WHERE ur.role = 'admin'
    AND ur.user_id <> actor
    AND NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.user_id = ur.user_id
        AND n.type = 'flagged'
        AND n.post_id IS NOT DISTINCT FROM _post_id
        AND n.comment_id IS NOT DISTINCT FROM _comment_id
        AND n.created_at > now() - interval '24 hours'
    );
END;
$$;