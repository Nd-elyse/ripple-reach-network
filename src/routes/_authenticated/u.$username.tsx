import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type Profile } from "@/lib/auth";
import { POST_SELECT, uploadMedia, type FeedPost } from "@/lib/social";
import { PostCard } from "@/components/PostCard";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/u/$username")({
  head: ({ params }) => ({ meta: pageMeta(`@${params.username} — SocialPro`, `View @${params.username}’s profile and posts on SocialPro.`) }),
  component: ProfilePage,
});

function ProfilePage() {
  const { username } = Route.useParams();
  const { profile: me, refreshProfile } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  const prof = useQuery({
    queryKey: ["profile", username],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").eq("username", username).maybeSingle();
      return data as Profile | null;
    },
  });
  const p = prof.data;
  const isMe = p?.id === me?.id;

  const stats = useQuery({
    queryKey: ["profile-stats", p?.id, me?.id],
    enabled: !!p,
    queryFn: async () => {
      const [followers, following, amI] = await Promise.all([
        supabase.from("follows").select("id", { count: "exact", head: true }).eq("following_id", p!.id),
        supabase.from("follows").select("id", { count: "exact", head: true }).eq("follower_id", p!.id),
        supabase.from("follows").select("id").eq("following_id", p!.id).eq("follower_id", me?.id ?? "").maybeSingle(),
      ]);
      return { followers: followers.count ?? 0, following: following.count ?? 0, isFollowing: !!amI.data };
    },
  });

  const posts = useQuery({
    queryKey: ["profile-posts", p?.id],
    enabled: !!p,
    queryFn: async () => {
      const { data } = await supabase.from("posts").select(POST_SELECT).eq("author_id", p!.id).eq("is_removed", false).order("created_at", { ascending: false });
      return (data ?? []) as unknown as FeedPost[];
    },
  });

  const toggleFollow = async () => {
    if (!me || !p) return;
    if (stats.data?.isFollowing) {
      await supabase.from("follows").delete().eq("follower_id", me.id).eq("following_id", p.id);
    } else {
      const { error } = await supabase.from("follows").insert({ follower_id: me.id, following_id: p.id });
      if (error) return void toast.error(error.message);
      await supabase.from("notifications").insert({ profile_id: p.id, actor_id: me.id, type: "follow", body: "started following you" });
    }
    void stats.refetch();
  };

  const message = async () => {
    if (!me || !p) return;
    // find existing 1:1 conversation
    const { data: mine } = await supabase.from("conversation_participants").select("conversation_id").eq("profile_id", me.id);
    const ids = (mine ?? []).map((m) => m.conversation_id);
    if (ids.length) {
      const { data: shared } = await supabase
        .from("conversation_participants")
        .select("conversation_id")
        .eq("profile_id", p.id)
        .in("conversation_id", ids)
        .limit(1);
      if (shared?.[0]) return navigate({ to: "/messages", search: { c: shared[0].conversation_id } });
    }
    const id = crypto.randomUUID();
    const { error } = await supabase.from("conversations").insert({ id });
    if (error) return void toast.error(error.message);
    await supabase.from("conversation_participants").insert({ conversation_id: id, profile_id: me.id });
    await supabase.from("conversation_participants").insert({ conversation_id: id, profile_id: p.id });
    navigate({ to: "/messages", search: { c: id } });
  };

  if (prof.isLoading) return <p className="p-10 text-center text-muted-foreground">Loading…</p>;
  if (!p) return <p className="p-10 text-center text-muted-foreground">User not found.</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        <UserAvatar profile={p} size={112} />
        <div className="flex-1 space-y-3 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
            <h1 className="font-display text-2xl font-bold">{p.full_name}</h1>
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium capitalize text-accent-foreground">{p.account_type}</span>
          </div>
          <p className="text-muted-foreground">@{p.username}</p>
          <div className="flex justify-center gap-6 text-sm sm:justify-start">
            <span><b>{posts.data?.length ?? 0}</b> posts</span>
            <span><b>{stats.data?.followers ?? 0}</b> followers</span>
            <span><b>{stats.data?.following ?? 0}</b> following</span>
          </div>
          {p.bio && <p className="text-sm">{p.bio}</p>}
          {p.business_name && <p className="text-sm font-medium">{p.business_name} {p.industry && `· ${p.industry}`}</p>}
          {p.website && <a href={p.website} target="_blank" rel="noreferrer" className="text-sm text-primary">{p.website}</a>}
          <div className="flex justify-center gap-2 sm:justify-start">
            {isMe ? (
              <Button variant="outline" onClick={() => setEditing(true)}>Edit profile</Button>
            ) : (
              <>
                <Button onClick={toggleFollow} variant={stats.data?.isFollowing ? "outline" : "default"}>
                  {stats.data?.isFollowing ? "Following" : "Follow"}
                </Button>
                <Button variant="outline" onClick={message}>Message</Button>
              </>
            )}
          </div>
        </div>
      </div>
      {p.is_private && !isMe && !stats.data?.isFollowing ? (
        <p className="py-16 text-center text-muted-foreground">This account is private.</p>
      ) : (
        <div className="space-y-6">
          {posts.data?.map((post) => <PostCard key={post.id} post={post} />)}
          {posts.data?.length === 0 && <p className="py-16 text-center text-muted-foreground">No posts yet.</p>}
        </div>
      )}
      {isMe && (
        <EditProfile
          open={editing}
          onClose={() => setEditing(false)}
          profile={p}
          onSaved={async (newUsername) => {
            await refreshProfile();
            await qc.invalidateQueries();
            if (newUsername !== username) navigate({ to: "/u/$username", params: { username: newUsername } });
          }}
        />
      )}
    </div>
  );
}

function EditProfile({ open, onClose, profile, onSaved }: { open: boolean; onClose: () => void; profile: Profile; onSaved: (u: string) => void }) {
  const { user } = useAuth();
  const [form, setForm] = useState({
    full_name: profile.full_name,
    username: profile.username,
    bio: profile.bio ?? "",
    website: profile.website ?? "",
    location: profile.location ?? "",
    is_private: profile.is_private,
  });
  const [avatar, setAvatar] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const avatar_url = avatar && user ? await uploadMedia(avatar, user.id) : profile.avatar_url;
      const { error } = await supabase.from("profiles").update({ ...form, avatar_url }).eq("id", profile.id);
      if (error) throw error;
      toast.success("Profile updated");
      onClose();
      onSaved(form.username);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit profile</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div><Label>Profile photo</Label><Input type="file" accept="image/*" onChange={(e) => setAvatar(e.target.files?.[0] ?? null)} /></div>
          <div><Label>Full name</Label><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
          <div><Label>Username</Label><Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })} /></div>
          <div><Label>Bio</Label><Textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></div>
          <div><Label>Website</Label><Input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></div>
          <div><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
          <div className="flex items-center gap-2"><Switch checked={form.is_private} onCheckedChange={(v) => setForm({ ...form, is_private: v })} /><Label>Private account</Label></div>
          <Button className="w-full" onClick={save} disabled={busy}>Save</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
