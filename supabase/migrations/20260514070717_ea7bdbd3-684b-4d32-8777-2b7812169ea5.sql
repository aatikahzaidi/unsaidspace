
-- posts / comments edit + review tracking
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS flagged_for_review boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS flag_reason text;

ALTER TABLE public.comments
  ADD COLUMN IF NOT EXISTS updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS flagged_for_review boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS flag_reason text;

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS prompt text;

-- notifications: count for grouped likes, reason for admin removals
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS reason text;

-- suggestions
CREATE TABLE IF NOT EXISTS public.suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  content text NOT NULL,
  status text NOT NULL DEFAULT 'new',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.suggestions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users insert own suggestion"
  ON public.suggestions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user reads own suggestion"
  ON public.suggestions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "admin reads suggestions"
  ON public.suggestions FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admin deletes suggestions"
  ON public.suggestions FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admin updates suggestions"
  ON public.suggestions FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));

-- app_settings
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "anyone reads settings"
  ON public.app_settings FOR SELECT USING (true);
CREATE POLICY "admin inserts settings"
  ON public.app_settings FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admin updates settings"
  ON public.app_settings FOR UPDATE USING (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.app_settings(key, value)
VALUES ('search_enabled', 'false'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Drop weekly_prompts
DROP TABLE IF EXISTS public.weekly_prompts;

-- Notifications: allow inserts via SECURITY DEFINER triggers + admin server fn
-- (no general INSERT policy; triggers run with elevated rights)

-- Updated like trigger: group likes per (owner, target) into one notification
CREATE OR REPLACE FUNCTION public.notify_on_like()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  owner uuid;
  target_post uuid;
  target_comment uuid;
  ntype text;
  existing_id uuid;
BEGIN
  IF NEW.post_id IS NOT NULL THEN
    SELECT user_id INTO owner FROM public.posts WHERE id = NEW.post_id;
    target_post := NEW.post_id;
    target_comment := NULL;
    ntype := 'like_post_group';
  ELSIF NEW.comment_id IS NOT NULL THEN
    SELECT c.user_id, c.post_id INTO owner, target_post FROM public.comments c WHERE c.id = NEW.comment_id;
    target_comment := NEW.comment_id;
    ntype := 'like_comment_group';
  ELSE
    RETURN NEW;
  END IF;

  IF owner IS NULL OR owner = NEW.user_id THEN
    RETURN NEW;
  END IF;

  -- Find existing grouped notification
  SELECT id INTO existing_id
  FROM public.notifications
  WHERE user_id = owner
    AND type = ntype
    AND ((target_comment IS NULL AND post_id = target_post AND comment_id IS NULL)
      OR (target_comment IS NOT NULL AND comment_id = target_comment))
  LIMIT 1;

  IF existing_id IS NOT NULL THEN
    UPDATE public.notifications
    SET count = count + 1,
        created_at = now(),
        read = false,
        actor_id = NEW.user_id
    WHERE id = existing_id;
  ELSE
    INSERT INTO public.notifications(user_id, actor_id, type, post_id, comment_id, count)
    VALUES (owner, NEW.user_id, ntype, target_post, target_comment, 1);
  END IF;

  RETURN NEW;
END;
$function$;

-- Trigger for likes (recreate to ensure attached)
DROP TRIGGER IF EXISTS likes_notify ON public.likes;
CREATE TRIGGER likes_notify
AFTER INSERT ON public.likes
FOR EACH ROW EXECUTE FUNCTION public.notify_on_like();

-- Trigger for comments (recreate to ensure attached)
DROP TRIGGER IF EXISTS comments_notify ON public.comments;
CREATE TRIGGER comments_notify
AFTER INSERT ON public.comments
FOR EACH ROW EXECUTE FUNCTION public.notify_on_comment();

-- Notify on pin
CREATE OR REPLACE FUNCTION public.notify_on_pin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.is_pinned = true AND (OLD.is_pinned IS DISTINCT FROM true) THEN
    INSERT INTO public.notifications(user_id, actor_id, type, post_id)
    VALUES (NEW.user_id, NEW.user_id, 'pinned', NEW.id);
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS posts_pin_notify ON public.posts;
CREATE TRIGGER posts_pin_notify
AFTER UPDATE OF is_pinned ON public.posts
FOR EACH ROW EXECUTE FUNCTION public.notify_on_pin();
