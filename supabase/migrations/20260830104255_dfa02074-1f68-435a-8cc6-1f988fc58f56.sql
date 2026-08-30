
INSERT INTO public.profiles (id, username, full_name, email, bio, location, website, avatar_url, account_type, is_demo, business_name, industry, services) VALUES
('11111111-1111-1111-1111-111111111001','demo_admin','Demo Admin','admin@demo.socialpro','Platform admin (demo data)','Kigali','https://socialpro.demo','https://i.pravatar.cc/300?img=12','admin',true,null,null,null),
('11111111-1111-1111-1111-111111111002','amara','Amara Diallo','amara@demo.socialpro','Everyday moments (demo)','Lagos',null,'https://i.pravatar.cc/300?img=5','user',true,null,null,null),
('11111111-1111-1111-1111-111111111003','joel','Joel Mugisha','joel@demo.socialpro','Coffee + code (demo)','Kigali',null,'https://i.pravatar.cc/300?img=15','user',true,null,null,null),
('11111111-1111-1111-1111-111111111004','sara','Sara Nkuru','sara@demo.socialpro','Runner (demo)','Nairobi',null,'https://i.pravatar.cc/300?img=32','user',true,null,null,null),
('11111111-1111-1111-1111-111111111005','tunde','Tunde Bello','tunde@demo.socialpro','Foodie (demo)','Accra',null,'https://i.pravatar.cc/300?img=52','user',true,null,null,null),
('11111111-1111-1111-1111-111111111006','lina','Lina Rocha','lina@demo.socialpro','Travel notes (demo)','Lisbon',null,'https://i.pravatar.cc/300?img=45','user',true,null,null,null),
('11111111-1111-1111-1111-111111111007','maya.creates','Maya Osei','maya@demo.socialpro','Content creator · fashion & lifestyle (demo)','Accra','https://maya.demo','https://i.pravatar.cc/300?img=47','creator',true,null,null,null),
('11111111-1111-1111-1111-111111111008','deo.films','Deo Habimana','deo@demo.socialpro','Short-form video creator (demo)','Kigali','https://deo.demo','https://i.pravatar.cc/300?img=68','creator',true,null,null,null),
('11111111-1111-1111-1111-111111111009','brightbrew','Bright Brew Coffee','hello@brightbrew.demo','Specialty coffee roastery (demo)','Kigali','https://brightbrew.demo','https://i.pravatar.cc/300?img=64','business',true,'Bright Brew Coffee','Food & Beverage','Roasting, Cafés, Wholesale'),
('11111111-1111-1111-1111-111111111010','novafit','NovaFit Studio','hello@novafit.demo','Boutique fitness studio (demo)','Nairobi','https://novafit.demo','https://i.pravatar.cc/300?img=13','business',true,'NovaFit Studio','Fitness','Classes, Coaching, Nutrition');

INSERT INTO public.follows (follower_id, following_id)
SELECT a.id, b.id FROM public.profiles a CROSS JOIN public.profiles b
WHERE a.is_demo AND b.is_demo AND a.id <> b.id AND random() < 0.55
ON CONFLICT DO NOTHING;

INSERT INTO public.posts (author_id, kind, caption, media_url, is_short_video, view_count, is_demo, created_at)
SELECT p.id,
  'photo',
  (ARRAY['Morning light #lifestyle','New drop is live #fashion','Behind the scenes #business','Testing a new recipe #food','City walk #travel','Studio day #music','Shipping updates #technology','Campaign shoot #marketing','Weekend reset #lifestyle','Team offsite #business'])[1 + (n % 10)] || ' (demo)',
  'https://picsum.photos/seed/socialpro' || n || '/900/900',
  false, 100 + n*37, true, now() - (n || ' hours')::interval
FROM generate_series(1,20) n
JOIN LATERAL (SELECT id FROM public.profiles WHERE is_demo ORDER BY md5(id::text || n) LIMIT 1) p ON true;

INSERT INTO public.posts (author_id, kind, caption, media_url, thumbnail_url, is_short_video, view_count, is_demo, created_at)
SELECT p.id, 'video',
  (ARRAY['60s studio tour #business','Quick styling tip #fashion','Espresso in 30s #food','Gym warmup #fitness','Marketing hack #marketing'])[1 + (n % 5)] || ' (demo)',
  'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
  'https://picsum.photos/seed/reel' || n || '/720/1280',
  true, 900 + n*211, true, now() - (n || ' hours')::interval
FROM generate_series(1,10) n
JOIN LATERAL (SELECT id FROM public.profiles WHERE is_demo AND account_type IN ('creator','business') ORDER BY md5(id::text || n) LIMIT 1) p ON true;

INSERT INTO public.likes (post_id, profile_id)
SELECT po.id, pr.id FROM public.posts po CROSS JOIN public.profiles pr
WHERE po.is_demo AND pr.is_demo AND random() < 0.4
ON CONFLICT DO NOTHING;

INSERT INTO public.comments (post_id, profile_id, body)
SELECT po.id, pr.id, (ARRAY['Love this!','Great work 🔥','Where is this?','Saved for later','Demo comment'])[1 + (floor(random()*5))::int]
FROM public.posts po JOIN LATERAL (SELECT id FROM public.profiles WHERE is_demo ORDER BY random() LIMIT 2) pr ON true
WHERE po.is_demo;

INSERT INTO public.hashtags (tag) VALUES ('business'),('marketing'),('fashion'),('music'),('technology'),('food'),('travel'),('lifestyle'),('fitness') ON CONFLICT DO NOTHING;

INSERT INTO public.clients (id, owner_id, name, email, company, phone, website, industry, package, status, is_demo) VALUES
('22222222-2222-2222-2222-222222222001','11111111-1111-1111-1111-111111111001','Bright Brew Coffee','hello@brightbrew.demo','Bright Brew Ltd','+250780000001','https://brightbrew.demo','Food & Beverage','Growth','active',true),
('22222222-2222-2222-2222-222222222002','11111111-1111-1111-1111-111111111001','NovaFit Studio','hello@novafit.demo','NovaFit Ltd','+254700000002','https://novafit.demo','Fitness','Starter','active',true),
('22222222-2222-2222-2222-222222222003','11111111-1111-1111-1111-111111111001','Lumen Interiors','hello@lumen.demo','Lumen Design','+233200000003','https://lumen.demo','Interior Design','Premium','paused',true);

INSERT INTO public.campaigns (id, owner_id, client_id, name, goal, budget, start_date, end_date, platforms, status, is_demo) VALUES
('33333333-3333-3333-3333-333333333001','11111111-1111-1111-1111-111111111001','22222222-2222-2222-2222-222222222001','Cold Brew Summer','Awareness',2500,current_date - 20, current_date + 10, ARRAY['instagram','facebook'],'active',true),
('33333333-3333-3333-3333-333333333002','11111111-1111-1111-1111-111111111001','22222222-2222-2222-2222-222222222002','New Year Memberships','Leads',4000,current_date - 60, current_date - 5, ARRAY['instagram','tiktok'],'completed',true),
('33333333-3333-3333-3333-333333333003','11111111-1111-1111-1111-111111111001','22222222-2222-2222-2222-222222222003','Showroom Launch','Traffic',1800,current_date + 5, current_date + 45, ARRAY['linkedin','x'],'planning',true);

INSERT INTO public.scheduled_posts (owner_id, client_id, campaign_id, title, content, platforms, scheduled_for, status, is_demo)
SELECT '11111111-1111-1111-1111-111111111001','22222222-2222-2222-2222-222222222001','33333333-3333-3333-3333-333333333001',
 'Demo post #' || n, 'Scheduled marketing content (demo data) #marketing', ARRAY['instagram'],
 date_trunc('day', now()) + ((n*2) || ' days')::interval - interval '6 days' + interval '10 hours',
 (ARRAY['draft','pending_approval','approved','scheduled','published','rejected'])[1 + (n % 6)]::public.schedule_status, true
FROM generate_series(1,10) n;

INSERT INTO public.analytics (owner_id, client_id, campaign_id, platform, day, followers, reach, impressions, likes, comments, shares, clicks, leads, is_demo)
SELECT '11111111-1111-1111-1111-111111111001','22222222-2222-2222-2222-222222222001','33333333-3333-3333-3333-333333333001','instagram',
  current_date - n, 4200 + (30-n)*35, 8000 + n*120, 12000 + n*190, 400 + n*7, 40 + n, 25 + n, 120 + n*3, 8 + (n % 5), true
FROM generate_series(0,29) n;
