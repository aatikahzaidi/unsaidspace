
-- Notify admins when a post/comment is flagged by moderation
CREATE OR REPLACE FUNCTION public.flag_for_review(
  _post_id uuid,
  _comment_id uuid,
  _reason text
) RETURNS void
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
  END IF;

  INSERT INTO public.notifications(user_id, actor_id, type, post_id, comment_id, reason, count)
  SELECT ur.user_id, actor, 'flagged', _post_id, _comment_id, _reason, 1
  FROM public.user_roles ur
  WHERE ur.role = 'admin' AND ur.user_id <> actor;
END;
$$;

-- Admin removes content with a reason; notifies the author
CREATE OR REPLACE FUNCTION public.admin_remove_with_reason(
  _post_id uuid,
  _comment_id uuid,
  _reason text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid := auth.uid();
  target uuid;
BEGIN
  IF actor IS NULL OR NOT public.has_role(actor, 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;

  IF _post_id IS NOT NULL THEN
    SELECT user_id INTO target FROM public.posts WHERE id = _post_id;
    IF target IS NOT NULL AND target <> actor THEN
      INSERT INTO public.notifications(user_id, actor_id, type, post_id, reason, count)
      VALUES (target, actor, 'removed', _post_id, _reason, 1);
    END IF;
    DELETE FROM public.posts WHERE id = _post_id;
  ELSIF _comment_id IS NOT NULL THEN
    SELECT user_id INTO target FROM public.comments WHERE id = _comment_id;
    IF target IS NOT NULL AND target <> actor THEN
      INSERT INTO public.notifications(user_id, actor_id, type, comment_id, reason, count)
      VALUES (target, actor, 'removed', _comment_id, _reason, 1);
    END IF;
    DELETE FROM public.comments WHERE id = _comment_id;
  END IF;
END;
$$;

-- Auto-update updated_at when posts/comments are edited
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS posts_touch_updated ON public.posts;
CREATE TRIGGER posts_touch_updated
BEFORE UPDATE OF title, content, image_url, category ON public.posts
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS comments_touch_updated ON public.comments;
CREATE TRIGGER comments_touch_updated
BEFORE UPDATE OF content ON public.comments
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
