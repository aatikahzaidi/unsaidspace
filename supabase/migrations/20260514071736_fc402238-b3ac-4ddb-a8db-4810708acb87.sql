
-- Re-attach core notification triggers (functions already exist)
DROP TRIGGER IF EXISTS trg_notify_on_like ON public.likes;
CREATE TRIGGER trg_notify_on_like
AFTER INSERT ON public.likes
FOR EACH ROW EXECUTE FUNCTION public.notify_on_like();

DROP TRIGGER IF EXISTS trg_notify_on_comment ON public.comments;
CREATE TRIGGER trg_notify_on_comment
AFTER INSERT ON public.comments
FOR EACH ROW EXECUTE FUNCTION public.notify_on_comment();

DROP TRIGGER IF EXISTS trg_notify_on_pin ON public.posts;
CREATE TRIGGER trg_notify_on_pin
AFTER UPDATE ON public.posts
FOR EACH ROW EXECUTE FUNCTION public.notify_on_pin();

DROP TRIGGER IF EXISTS trg_handle_new_user_role ON auth.users;
CREATE TRIGGER trg_handle_new_user_role
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();

-- New: notify all admins when a suggestion is submitted
CREATE OR REPLACE FUNCTION public.notify_admins_on_suggestion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications(user_id, actor_id, type, count)
  SELECT ur.user_id, NEW.user_id, 'suggestion', 1
  FROM public.user_roles ur
  WHERE ur.role = 'admin' AND ur.user_id <> NEW.user_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admins_on_suggestion ON public.suggestions;
CREATE TRIGGER trg_notify_admins_on_suggestion
AFTER INSERT ON public.suggestions
FOR EACH ROW EXECUTE FUNCTION public.notify_admins_on_suggestion();
