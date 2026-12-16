import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { POST_SELECT, PROFILE_FIELDS, type FeedPost, type MiniProfile } from "@/lib/social";
import { PostCard } from "@/components/PostCard";
import { UserAvatar } from "@/components/UserAvatar";
import { Skeleton } from "@/components/ui/skeleton";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/feed")({
  head: () => ({ meta: pageMeta("Home feed — SocialPro", "Discover the latest posts, creators and businesses in your SocialPro community.") }),
  component: Feed,
});

function Feed() {
  const { profile } = useAuth();
  const posts = useQuery({
    queryKey: ["feed"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("posts")
        .select(POST_SELECT)
        .eq("is_removed", false)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as unknown as FeedPost[];
    },
  });
  const suggestions = useQuery({
    queryKey: ["suggestions", profile?.id],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select(PROFILE_FIELDS)
        .neq("id", profile!.id)
        .limit(6);
      return (data ?? []) as MiniProfile[];
    },
  });

  return (
    <div className="mx-auto flex max-w-5xl gap-8 px-4 py-6">
      <div className="mx-auto w-full max-w-xl space-y-6">
        {suggestions.data && (
          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-1">
            {suggestions.data.map((p) => (
              <Link key={p.id} to="/u/$username" params={{ username: p.username }} className="flex w-16 flex-col items-center gap-1">
                <div className="brand-gradient rounded-full p-0.5">
                  <UserAvatar profile={p} size={56} />
                </div>
                <span className="w-full truncate text-center text-xs">{p.username}</span>
              </Link>
            ))}
          </div>
        )}
        {posts.isLoading && [1, 2].map((i) => <Skeleton key={i} className="h-96 rounded-2xl" />)}
        {posts.error && <p className="text-destructive">Couldn't load the feed.</p>}
        {posts.data?.length === 0 && (
          <p className="py-20 text-center text-muted-foreground">No posts yet. Create the first one!</p>
        )}
        {posts.data?.map((p) => <PostCard key={p.id} post={p} />)}
      </div>
      <aside className="hidden w-72 shrink-0 lg:block">
        <div className="sticky top-6 rounded-2xl border bg-card p-4">
          <h3 className="mb-3 font-display font-semibold">Suggested for you</h3>
          <div className="space-y-3">
            {suggestions.data?.map((p) => (
              <Link key={p.id} to="/u/$username" params={{ username: p.username }} className="flex items-center gap-3">
                <UserAvatar profile={p} size={36} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{p.full_name}</p>
                  <p className="truncate text-xs capitalize text-muted-foreground">{p.account_type}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
