
-- ROLES
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE POLICY "anyone can read roles" ON public.user_roles FOR SELECT USING (true);

-- Auto-assign admin to the owner email, otherwise 'user'
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email = 'aatikahzaidi@gmail.com' THEN
    INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'admin')
      ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'user')
      ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created_role
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();

-- If owner already exists, promote
INSERT INTO public.user_roles(user_id, role)
SELECT id, 'admin'::app_role FROM auth.users WHERE email = 'aatikahzaidi@gmail.com'
ON CONFLICT DO NOTHING;

-- CATEGORIES
CREATE TABLE public.categories (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'lilac',
  emoji TEXT NOT NULL DEFAULT '✦',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "categories readable by all" ON public.categories FOR SELECT USING (true);
CREATE POLICY "admins insert categories" ON public.categories FOR INSERT
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins update categories" ON public.categories FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins delete categories" ON public.categories FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.categories(id, label, color, emoji, sort_order) VALUES
  ('thoughts', 'Thoughts', 'lilac', '✦', 1),
  ('problems', 'Problems', 'pink', '❀', 2),
  ('poetry', 'Poetry', 'mint', '✿', 3),
  ('essays', 'Essays', 'yellow', '✎', 4),
  ('experiences', 'Experiences', 'peach', '♡', 5),
  ('art_media', 'Art and Media', 'mint', '✦', 6),
  ('other', 'Other', 'lilac', '✧', 99);

-- POSTS extras
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ;

-- Admin can delete any post / pin any post
CREATE POLICY "admins delete any post" ON public.posts FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins update any post" ON public.posts FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));

-- Admin can delete any comment (post owner already has delete-own; we add admin + post-owner)
CREATE POLICY "admins delete any comment" ON public.comments FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "post owner delete comments on own post" ON public.comments FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = comments.post_id AND p.user_id = auth.uid()));

-- WEEKLY PROMPTS
CREATE TABLE public.weekly_prompts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt TEXT NOT NULL,
  category TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.weekly_prompts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "prompts readable by all" ON public.weekly_prompts FOR SELECT USING (true);
CREATE POLICY "admins insert prompts" ON public.weekly_prompts FOR INSERT
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins update prompts" ON public.weekly_prompts FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins delete prompts" ON public.weekly_prompts FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'));

-- STORAGE
INSERT INTO storage.buckets (id, name, public) VALUES ('post-images', 'post-images', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "post images readable" ON storage.objects FOR SELECT
  USING (bucket_id = 'post-images');
CREATE POLICY "users upload own post images" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'post-images' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "users delete own post images" ON storage.objects FOR DELETE
  USING (bucket_id = 'post-images' AND auth.uid()::text = (storage.foldername(name))[1]);
