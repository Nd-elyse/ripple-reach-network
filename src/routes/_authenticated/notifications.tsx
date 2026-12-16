import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PROFILE_FIELDS, timeAgo, type MiniProfile } from "@/lib/social";
import { UserAvatar } from "@/components/UserAvatar";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({ meta: pageMeta("Notifications — SocialPro", "See recent activity, follows and interactions from your SocialPro community.") }),
  component: Notifications,
});

function Notifications() {
  const { profile } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["notifs", profile?.id],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase
        .from("notifications")
        .select(`id,type,body,is_read,created_at,actor:profiles!notifications_actor_id_fkey(${PROFILE_FIELDS})`)
        .eq("profile_id", profile!.id)
        .order("created_at", { ascending: false })
        .limit(100);
      return (data ?? []) as unknown as { id: string; type: string; body: string | null; is_read: boolean; created_at: string; actor: MiniProfile | null }[];
    },
  });

  useEffect(() => {
    if (!profile || !q.data?.some((n) => !n.is_read)) return;
    void supabase.from("notifications").update({ is_read: true }).eq("profile_id", profile.id).eq("is_read", false).then(() => {
      void qc.invalidateQueries({ queryKey: ["unread-notifs"] });
    });
  }, [q.data, profile, qc]);

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <h1 className="mb-4 font-display text-2xl font-bold">Notifications</h1>
      {q.data?.length === 0 && <p className="py-16 text-center text-muted-foreground">You're all caught up.</p>}
      <div className="divide-y rounded-2xl border">
        {q.data?.map((n) => (
          <div key={n.id} className={`flex items-center gap-3 p-4 ${n.is_read ? "" : "bg-accent/50"}`}>
            <UserAvatar profile={n.actor} size={40} />
            <p className="flex-1 text-sm">
              {n.actor && (
                <Link to="/u/$username" params={{ username: n.actor.username }} className="font-semibold">
                  {n.actor.username}
                </Link>
              )}{" "}
              {n.body ?? n.type}
            </p>
            <span className="text-xs text-muted-foreground">{timeAgo(n.created_at)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
