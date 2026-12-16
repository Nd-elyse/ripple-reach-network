import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { POST_SELECT, PROFILE_FIELDS, useMediaUrl, type FeedPost, type MiniProfile } from "@/lib/social";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/UserAvatar";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/explore")({
  head: () => ({ meta: pageMeta("Explore — SocialPro", "Find people, creators, businesses and hashtagged posts on SocialPro.") }),
  component: Explore,
});

function Tile({ post }: { post: FeedPost }) {
  const url = useMediaUrl(post.media_url);
  return (
    <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
      {url && post.kind === "video" && <video src={url} muted className="h-full w-full object-cover" />}
      {url && post.kind !== "video" && <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />}
      {!url && <p className="line-clamp-6 p-3 text-xs">{post.caption}</p>}
    </div>
  );
}

function Explore() {
  const [q, setQ] = useState("");
  const term = q.trim();
  const people = useQuery({
    queryKey: ["search-people", term],
    enabled: term.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select(PROFILE_FIELDS)
        .or(`username.ilike.%${term}%,full_name.ilike.%${term}%`)
        .limit(10);
      return (data ?? []) as MiniProfile[];
    },
  });
  const posts = useQuery({
    queryKey: ["explore", term],
    queryFn: async () => {
      let query = supabase.from("posts").select(POST_SELECT).eq("is_removed", false);
      if (term) query = query.ilike("caption", `%${term}%`);
      const { data } = await query.order("created_at", { ascending: false }).limit(60);
      return (data ?? []) as unknown as FeedPost[];
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search people, #hashtags, captions" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {people.data && people.data.length > 0 && (
        <div className="space-y-2 rounded-2xl border p-3">
          {people.data.map((p) => (
            <Link key={p.id} to="/u/$username" params={{ username: p.username }} className="flex items-center gap-3 rounded-lg p-2 hover:bg-accent">
              <UserAvatar profile={p} size={36} />
              <div>
                <p className="text-sm font-semibold">{p.full_name}</p>
                <p className="text-xs text-muted-foreground">@{p.username}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        {posts.data?.map((p) => <Tile key={p.id} post={p} />)}
      </div>
    </div>
  );
}
