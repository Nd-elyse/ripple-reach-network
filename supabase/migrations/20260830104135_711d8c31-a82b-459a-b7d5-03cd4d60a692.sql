
-- ENUMS
CREATE TYPE public.app_role AS ENUM ('admin','business','creator','client','user');
CREATE TYPE public.account_type AS ENUM ('user','creator','business','client','admin');
CREATE TYPE public.post_visibility AS ENUM ('public','followers','private');
CREATE TYPE public.post_kind AS ENUM ('photo','video','text');
CREATE TYPE public.campaign_status AS ENUM ('planning','active','paused','completed');
CREATE TYPE public.schedule_status AS ENUM ('draft','pending_approval','approved','scheduled','published','rejected');
CREATE TYPE public.report_status AS ENUM ('open','dismissed','actioned');

CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql SET search_path = public;

-- PROFILES
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE,
  username text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT '',
  email text,
  phone text,
  bio text,
  website text,
  location text,
  avatar_url text,
  account_type public.account_type NOT NULL DEFAULT 'user',
  is_private boolean NOT NULL DEFAULT false,
  is_suspended boolean NOT NULL DEFAULT false,
  is_demo boolean NOT NULL DEFAULT false,
  business_name text,
  industry text,
  services text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_profiles_username ON public.profiles (username);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT ON public.profiles TO anon;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ROLES
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.profiles WHERE user_id = auth.uid();
$$;

CREATE POLICY "profiles readable" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin')) WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin delete profile" ON public.profiles FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "roles self read" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

-- signup trigger
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uname text;
BEGIN
  uname := lower(regexp_replace(coalesce(NEW.raw_user_meta_data->>'username', split_part(NEW.email,'@',1)), '[^a-zA-Z0-9_]', '', 'g'));
  IF uname IS NULL OR uname = '' THEN uname := 'user'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE username = uname) THEN
    uname := uname || substr(replace(gen_random_uuid()::text,'-',''),1,5);
  END IF;
  INSERT INTO public.profiles (user_id, username, full_name, email, phone, avatar_url, bio, website, location, account_type)
  VALUES (NEW.id, uname,
    coalesce(NEW.raw_user_meta_data->>'full_name',''), NEW.email,
    NEW.raw_user_meta_data->>'phone', NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'bio', NEW.raw_user_meta_data->>'website', NEW.raw_user_meta_data->>'location',
    coalesce((NEW.raw_user_meta_data->>'account_type')::public.account_type,'user'));
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, coalesce((NEW.raw_user_meta_data->>'account_type')::public.app_role,'user'))
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- FOLLOWS
CREATE TABLE public.follows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (follower_id, following_id),
  CHECK (follower_id <> following_id)
);
CREATE INDEX idx_follows_following ON public.follows(following_id);
GRANT SELECT, INSERT, DELETE ON public.follows TO authenticated;
GRANT SELECT ON public.follows TO anon;
GRANT ALL ON public.follows TO service_role;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "follows read" ON public.follows FOR SELECT USING (true);
CREATE POLICY "follows insert" ON public.follows FOR INSERT TO authenticated WITH CHECK (follower_id = public.current_profile_id());
CREATE POLICY "follows delete" ON public.follows FOR DELETE TO authenticated USING (follower_id = public.current_profile_id() OR following_id = public.current_profile_id());

CREATE TABLE public.follow_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (requester_id, target_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.follow_requests TO authenticated;
GRANT ALL ON public.follow_requests TO service_role;
ALTER TABLE public.follow_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fr read" ON public.follow_requests FOR SELECT TO authenticated USING (requester_id = public.current_profile_id() OR target_id = public.current_profile_id());
CREATE POLICY "fr insert" ON public.follow_requests FOR INSERT TO authenticated WITH CHECK (requester_id = public.current_profile_id());
CREATE POLICY "fr update" ON public.follow_requests FOR UPDATE TO authenticated USING (target_id = public.current_profile_id());
CREATE POLICY "fr delete" ON public.follow_requests FOR DELETE TO authenticated USING (requester_id = public.current_profile_id() OR target_id = public.current_profile_id());

-- POSTS
CREATE TABLE public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind public.post_kind NOT NULL DEFAULT 'photo',
  caption text,
  media_url text,
  thumbnail_url text,
  location text,
  visibility public.post_visibility NOT NULL DEFAULT 'public',
  is_short_video boolean NOT NULL DEFAULT false,
  view_count integer NOT NULL DEFAULT 0,
  is_removed boolean NOT NULL DEFAULT false,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_posts_author ON public.posts(author_id);
CREATE INDEX idx_posts_created ON public.posts(created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.posts TO authenticated;
GRANT SELECT ON public.posts TO anon;
GRANT ALL ON public.posts TO service_role;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_posts_updated BEFORE UPDATE ON public.posts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "posts read" ON public.posts FOR SELECT USING (
  is_removed = false AND (
    visibility = 'public'
    OR author_id = public.current_profile_id()
    OR (visibility = 'followers' AND EXISTS (SELECT 1 FROM public.follows f WHERE f.following_id = posts.author_id AND f.follower_id = public.current_profile_id()))
  )
);
CREATE POLICY "posts insert" ON public.posts FOR INSERT TO authenticated WITH CHECK (author_id = public.current_profile_id());
CREATE POLICY "posts update" ON public.posts FOR UPDATE TO authenticated USING (author_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "posts delete" ON public.posts FOR DELETE TO authenticated USING (author_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'));

-- HASHTAGS
CREATE TABLE public.hashtags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tag text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.post_hashtags (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  hashtag_id uuid NOT NULL REFERENCES public.hashtags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, hashtag_id)
);
GRANT SELECT, INSERT ON public.hashtags TO authenticated;
GRANT SELECT ON public.hashtags TO anon;
GRANT ALL ON public.hashtags TO service_role;
GRANT SELECT, INSERT, DELETE ON public.post_hashtags TO authenticated;
GRANT SELECT ON public.post_hashtags TO anon;
GRANT ALL ON public.post_hashtags TO service_role;
ALTER TABLE public.hashtags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_hashtags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hashtags read" ON public.hashtags FOR SELECT USING (true);
CREATE POLICY "hashtags insert" ON public.hashtags FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "ph read" ON public.post_hashtags FOR SELECT USING (true);
CREATE POLICY "ph insert" ON public.post_hashtags FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.author_id = public.current_profile_id()));
CREATE POLICY "ph delete" ON public.post_hashtags FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.author_id = public.current_profile_id()));

-- LIKES
CREATE TABLE public.likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, profile_id)
);
CREATE INDEX idx_likes_post ON public.likes(post_id);
GRANT SELECT, INSERT, DELETE ON public.likes TO authenticated;
GRANT SELECT ON public.likes TO anon;
GRANT ALL ON public.likes TO service_role;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "likes read" ON public.likes FOR SELECT USING (true);
CREATE POLICY "likes insert" ON public.likes FOR INSERT TO authenticated WITH CHECK (profile_id = public.current_profile_id());
CREATE POLICY "likes delete" ON public.likes FOR DELETE TO authenticated USING (profile_id = public.current_profile_id());

-- COMMENTS
CREATE TABLE public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.comments(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_comments_post ON public.comments(post_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.comments TO authenticated;
GRANT SELECT ON public.comments TO anon;
GRANT ALL ON public.comments TO service_role;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "comments read" ON public.comments FOR SELECT USING (true);
CREATE POLICY "comments insert" ON public.comments FOR INSERT TO authenticated WITH CHECK (profile_id = public.current_profile_id());
CREATE POLICY "comments delete" ON public.comments FOR DELETE TO authenticated USING (profile_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.comment_likes (
  comment_id uuid NOT NULL REFERENCES public.comments(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, profile_id)
);
GRANT SELECT, INSERT, DELETE ON public.comment_likes TO authenticated;
GRANT SELECT ON public.comment_likes TO anon;
GRANT ALL ON public.comment_likes TO service_role;
ALTER TABLE public.comment_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cl read" ON public.comment_likes FOR SELECT USING (true);
CREATE POLICY "cl insert" ON public.comment_likes FOR INSERT TO authenticated WITH CHECK (profile_id = public.current_profile_id());
CREATE POLICY "cl delete" ON public.comment_likes FOR DELETE TO authenticated USING (profile_id = public.current_profile_id());

-- SAVED POSTS
CREATE TABLE public.saved_posts (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, post_id)
);
GRANT SELECT, INSERT, DELETE ON public.saved_posts TO authenticated;
GRANT ALL ON public.saved_posts TO service_role;
ALTER TABLE public.saved_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "saved own" ON public.saved_posts FOR ALL TO authenticated USING (profile_id = public.current_profile_id()) WITH CHECK (profile_id = public.current_profile_id());

-- STORIES
CREATE TABLE public.stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_url text NOT NULL,
  kind public.post_kind NOT NULL DEFAULT 'photo',
  caption text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours'
);
GRANT SELECT, INSERT, DELETE ON public.stories TO authenticated;
GRANT SELECT ON public.stories TO anon;
GRANT ALL ON public.stories TO service_role;
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "stories read" ON public.stories FOR SELECT USING (expires_at > now());
CREATE POLICY "stories insert" ON public.stories FOR INSERT TO authenticated WITH CHECK (profile_id = public.current_profile_id());
CREATE POLICY "stories delete" ON public.stories FOR DELETE TO authenticated USING (profile_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.story_views (
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, profile_id)
);
GRANT SELECT, INSERT ON public.story_views TO authenticated;
GRANT ALL ON public.story_views TO service_role;
ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sv read" ON public.story_views FOR SELECT TO authenticated USING (
  profile_id = public.current_profile_id() OR EXISTS (SELECT 1 FROM public.stories s WHERE s.id = story_id AND s.profile_id = public.current_profile_id())
);
CREATE POLICY "sv insert" ON public.story_views FOR INSERT TO authenticated WITH CHECK (profile_id = public.current_profile_id());

-- MESSAGING
CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.conversation_participants (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (conversation_id, profile_id)
);
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text,
  media_url text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_messages_conv ON public.messages(conversation_id, created_at);
GRANT SELECT, INSERT, UPDATE ON public.conversations TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.conversation_participants TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.conversations, public.conversation_participants, public.messages TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_participant(_conversation_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.conversation_participants cp
    WHERE cp.conversation_id = _conversation_id AND cp.profile_id = public.current_profile_id());
$$;

CREATE POLICY "conv read" ON public.conversations FOR SELECT TO authenticated USING (public.is_participant(id));
CREATE POLICY "conv insert" ON public.conversations FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "conv update" ON public.conversations FOR UPDATE TO authenticated USING (public.is_participant(id));
CREATE POLICY "cp read" ON public.conversation_participants FOR SELECT TO authenticated USING (public.is_participant(conversation_id));
CREATE POLICY "cp insert" ON public.conversation_participants FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "msg read" ON public.messages FOR SELECT TO authenticated USING (public.is_participant(conversation_id));
CREATE POLICY "msg insert" ON public.messages FOR INSERT TO authenticated WITH CHECK (sender_id = public.current_profile_id() AND public.is_participant(conversation_id));
CREATE POLICY "msg update" ON public.messages FOR UPDATE TO authenticated USING (public.is_participant(conversation_id));
CREATE POLICY "msg delete" ON public.messages FOR DELETE TO authenticated USING (sender_id = public.current_profile_id());
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

-- NOTIFICATIONS
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  entity_id uuid,
  body text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_notif_profile ON public.notifications(profile_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "notif read" ON public.notifications FOR SELECT TO authenticated USING (profile_id = public.current_profile_id());
CREATE POLICY "notif insert" ON public.notifications FOR INSERT TO authenticated WITH CHECK (actor_id = public.current_profile_id());
CREATE POLICY "notif update" ON public.notifications FOR UPDATE TO authenticated USING (profile_id = public.current_profile_id());
CREATE POLICY "notif delete" ON public.notifications FOR DELETE TO authenticated USING (profile_id = public.current_profile_id());
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- CLIENTS / CAMPAIGNS / CALENDAR / ANALYTICS
CREATE TABLE public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text,
  company text,
  phone text,
  website text,
  industry text,
  package text,
  status text NOT NULL DEFAULT 'active',
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clients TO authenticated;
GRANT ALL ON public.clients TO service_role;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_clients_updated BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "clients own" ON public.clients FOR ALL TO authenticated
  USING (owner_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'))
  WITH CHECK (owner_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  name text NOT NULL,
  goal text,
  budget numeric(12,2) DEFAULT 0,
  start_date date,
  end_date date,
  platforms text[] NOT NULL DEFAULT '{}',
  status public.campaign_status NOT NULL DEFAULT 'planning',
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.campaigns TO authenticated;
GRANT ALL ON public.campaigns TO service_role;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_campaigns_updated BEFORE UPDATE ON public.campaigns FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "campaigns own" ON public.campaigns FOR ALL TO authenticated
  USING (owner_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'))
  WITH CHECK (owner_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.scheduled_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  title text NOT NULL,
  content text,
  media_url text,
  platforms text[] NOT NULL DEFAULT '{}',
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  status public.schedule_status NOT NULL DEFAULT 'draft',
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scheduled_posts TO authenticated;
GRANT ALL ON public.scheduled_posts TO service_role;
ALTER TABLE public.scheduled_posts ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_sched_updated BEFORE UPDATE ON public.scheduled_posts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "sched own" ON public.scheduled_posts FOR ALL TO authenticated
  USING (owner_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'))
  WITH CHECK (owner_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.analytics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE CASCADE,
  platform text NOT NULL DEFAULT 'socialpro',
  day date NOT NULL DEFAULT current_date,
  followers integer NOT NULL DEFAULT 0,
  reach integer NOT NULL DEFAULT 0,
  impressions integer NOT NULL DEFAULT 0,
  likes integer NOT NULL DEFAULT 0,
  comments integer NOT NULL DEFAULT 0,
  shares integer NOT NULL DEFAULT 0,
  clicks integer NOT NULL DEFAULT 0,
  leads integer NOT NULL DEFAULT 0,
  is_demo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.analytics TO authenticated;
GRANT ALL ON public.analytics TO service_role;
ALTER TABLE public.analytics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "analytics own" ON public.analytics FOR ALL TO authenticated
  USING (owner_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'))
  WITH CHECK (owner_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.social_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  platform text NOT NULL,
  external_handle text,
  status text NOT NULL DEFAULT 'disconnected',
  connected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, platform)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.social_accounts TO authenticated;
GRANT ALL ON public.social_accounts TO service_role;
ALTER TABLE public.social_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sa own" ON public.social_accounts FOR ALL TO authenticated
  USING (owner_id = public.current_profile_id()) WITH CHECK (owner_id = public.current_profile_id());

-- REPORTS & LOGS
CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  reason text NOT NULL,
  details text,
  status public.report_status NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.reports TO authenticated;
GRANT ALL ON public.reports TO service_role;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "reports read" ON public.reports FOR SELECT TO authenticated USING (reporter_id = public.current_profile_id() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "reports insert" ON public.reports FOR INSERT TO authenticated WITH CHECK (reporter_id = public.current_profile_id());
CREATE POLICY "reports update" ON public.reports FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.activity_logs TO authenticated;
GRANT ALL ON public.activity_logs TO service_role;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "logs read" ON public.activity_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "logs insert" ON public.activity_logs FOR INSERT TO authenticated WITH CHECK (profile_id = public.current_profile_id());

-- STORAGE
CREATE POLICY "media public read" ON storage.objects FOR SELECT USING (bucket_id = 'media');
CREATE POLICY "media upload own" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'media' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "media update own" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'media' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "media delete own" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'media' AND auth.uid()::text = (storage.foldername(name))[1]);
