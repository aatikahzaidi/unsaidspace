
-- 1. Drop duplicate triggers (keep canonical ones)
DROP TRIGGER IF EXISTS likes_notify ON public.likes;
DROP TRIGGER IF EXISTS trg_notify_like ON public.likes;
DROP TRIGGER IF EXISTS comments_notify ON public.comments;
DROP TRIGGER IF EXISTS trg_notify_comment ON public.comments;
DROP TRIGGER IF EXISTS posts_pin_notify ON public.posts;

-- 2. Recompute existing like notification counts from actual likes
UPDATE public.notifications n
SET count = COALESCE(sub.cnt, 0)
FROM (
  SELECT p.user_id AS owner_id, p.id AS post_id, count(l.id)::int AS cnt
  FROM public.posts p
  LEFT JOIN public.likes l ON l.post_id = p.id AND l.user_id <> p.user_id
  GROUP BY p.user_id, p.id
) sub
WHERE n.type = 'like_post_group'
  AND n.user_id = sub.owner_id
  AND n.post_id = sub.post_id
  AND n.comment_id IS NULL;

UPDATE public.notifications n
SET count = COALESCE(sub.cnt, 0)
FROM (
  SELECT c.user_id AS owner_id, c.id AS comment_id, count(l.id)::int AS cnt
  FROM public.comments c
  LEFT JOIN public.likes l ON l.comment_id = c.id AND l.user_id <> c.user_id
  GROUP BY c.user_id, c.id
) sub
WHERE n.type = 'like_comment_group'
  AND n.user_id = sub.owner_id
  AND n.comment_id = sub.comment_id;

-- Remove like notifications that no longer have any backing likes
DELETE FROM public.notifications
WHERE type IN ('like_post_group','like_comment_group') AND count <= 0;

-- 3. Decrement notification on unlike
CREATE OR REPLACE FUNCTION public.decrement_on_unlike()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  owner uuid;
  target_post uuid;
  target_comment uuid;
  ntype text;
BEGIN
  IF OLD.post_id IS NOT NULL THEN
    SELECT user_id INTO owner FROM public.posts WHERE id = OLD.post_id;
    target_post := OLD.post_id;
    target_comment := NULL;
    ntype := 'like_post_group';
  ELSIF OLD.comment_id IS NOT NULL THEN
    SELECT c.user_id, c.post_id INTO owner, target_post FROM public.comments c WHERE c.id = OLD.comment_id;
    target_comment := OLD.comment_id;
    ntype := 'like_comment_group';
  ELSE
    RETURN OLD;
  END IF;

  IF owner IS NULL OR owner = OLD.user_id THEN RETURN OLD; END IF;

  UPDATE public.notifications
  SET count = GREATEST(count - 1, 0)
  WHERE user_id = owner
    AND type = ntype
    AND ((target_comment IS NULL AND post_id = target_post AND comment_id IS NULL)
      OR (target_comment IS NOT NULL AND comment_id = target_comment));

  DELETE FROM public.notifications
  WHERE user_id = owner
    AND type = ntype
    AND count <= 0
    AND ((target_comment IS NULL AND post_id = target_post AND comment_id IS NULL)
      OR (target_comment IS NOT NULL AND comment_id = target_comment));

  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_decrement_on_unlike
AFTER DELETE ON public.likes
FOR EACH ROW EXECUTE FUNCTION public.decrement_on_unlike();

-- 4. Comment replies
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS parent_comment_id uuid REFERENCES public.comments(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_comments_parent ON public.comments(parent_comment_id);

-- Update create_comment to accept parent and notify reply target
CREATE OR REPLACE FUNCTION public.create_comment(_post_id uuid, _content text, _override boolean, _override_reason text, _parent_comment_id uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  new_id uuid;
  parent_owner uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'must be authenticated'; END IF;
  IF _post_id IS NULL THEN RAISE EXCEPTION 'post required'; END IF;
  IF _content IS NULL OR length(btrim(_content)) = 0 OR length(_content) > 5000 THEN
    RAISE EXCEPTION 'invalid content';
  END IF;

  INSERT INTO public.comments(post_id, user_id, content, parent_comment_id,
                              flagged_for_review, flag_reason)
  VALUES (_post_id, uid, _content, _parent_comment_id, coalesce(_override, false),
          CASE WHEN coalesce(_override, false) THEN coalesce(_override_reason, 'user override') ELSE NULL END)
  RETURNING id INTO new_id;

  IF _parent_comment_id IS NOT NULL THEN
    SELECT user_id INTO parent_owner FROM public.comments WHERE id = _parent_comment_id;
    IF parent_owner IS NOT NULL AND parent_owner <> uid THEN
      INSERT INTO public.notifications(user_id, actor_id, type, post_id, comment_id, count)
      VALUES (parent_owner, uid, 'reply_comment', _post_id, new_id, 1);
    END IF;
  END IF;

  IF coalesce(_override, false) THEN
    INSERT INTO public.notifications(user_id, actor_id, type, post_id, comment_id, reason, count)
    SELECT ur.user_id, uid, 'flagged', _post_id, new_id, coalesce(_override_reason, 'user override'), 1
    FROM public.user_roles ur
    WHERE ur.role = 'admin' AND ur.user_id <> uid;
  END IF;

  RETURN new_id;
END;
$$;

-- 5. Suggestions: admin reply fields
ALTER TABLE public.suggestions
  ADD COLUMN IF NOT EXISTS admin_reply text,
  ADD COLUMN IF NOT EXISTS admin_reply_at timestamptz,
  ADD COLUMN IF NOT EXISTS reply_read boolean NOT NULL DEFAULT true;

-- Allow user to update reply_read on their own suggestion
DROP POLICY IF EXISTS "user marks own reply read" ON public.suggestions;
CREATE POLICY "user marks own reply read"
ON public.suggestions FOR UPDATE
USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.admin_reply_suggestion(_id uuid, _reply text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR NOT public.has_role(uid, 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  IF _reply IS NULL OR length(btrim(_reply)) = 0 OR length(_reply) > 5000 THEN
    RAISE EXCEPTION 'invalid reply';
  END IF;
  UPDATE public.suggestions
  SET admin_reply = _reply,
      admin_reply_at = now(),
      reply_read = false,
      status = CASE WHEN status = 'new' THEN 'replied' ELSE status END
  WHERE id = _id;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_suggestion_replies_read()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RETURN; END IF;
  UPDATE public.suggestions SET reply_read = true
  WHERE user_id = uid AND reply_read = false AND admin_reply IS NOT NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_reply_suggestion(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_suggestion_replies_read() TO authenticated;

-- 6. Allow editing category
DROP FUNCTION IF EXISTS public.edit_post(uuid, text, text, boolean, text);
CREATE OR REPLACE FUNCTION public.edit_post(_post_id uuid, _title text, _content text, _override boolean, _override_reason text, _category text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
         category = COALESCE(NULLIF(_category, ''), category),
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
