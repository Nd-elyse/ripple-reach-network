import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, MessageCircle, Bookmark, Trash2, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PROFILE_FIELDS, timeAgo, useMediaUrl, type FeedPost, type MiniProfile } from "@/lib/social";
import { UserAvatar } from "./UserAvatar";
import { Input } from "./ui/input";

export function PostCard({ post }: { post: FeedPost }) {
  const { profile, isAdmin } = useAuth();
  const qc = useQueryClient();
  const media = useMediaUrl(post.media_url);
  const liked = post.likes.some((l) => l.profile_id === profile?.id);
  const [optimistic, setOptimistic] = useState<{ liked: boolean; count: number } | null>(null);
  const isLiked = optimistic?.liked ?? liked;
  const likeCount = optimistic?.count ?? post.likes.length;
  const [showComments, setShowComments] = useState(false);
  const [comment, setComment] = useState("");

  const toggleLike = async () => {
    if (!profile) return;
    setOptimistic({ liked: !isLiked, count: likeCount + (isLiked ? -1 : 1) });
    if (isLiked) {
      await supabase.from("likes").delete().eq("post_id", post.id).eq("profile_id", profile.id);
    } else {
      await supabase.from("likes").insert({ post_id: post.id, profile_id: profile.id });
      if (post.author_id !== profile.id)
        await supabase.from("notifications").insert({
          profile_id: post.author_id,
          actor_id: profile.id,
          type: "like",
          entity_id: post.id,
          body: "liked your post",
        });
    }
  };

  const save = async () => {
    if (!profile) return;
    const { error } = await supabase.from("saved_posts").insert({ post_id: post.id, profile_id: profile.id });
    toast[error ? "info" : "success"](error ? "Already saved" : "Saved");
  };

  const remove = async () => {
    if (!confirm("Delete this post?")) return;
    await supabase.from("posts").delete().eq("id", post.id);
    toast.success("Post deleted");
    void qc.invalidateQueries();
  };

  const comments = useQuery({
    queryKey: ["comments", post.id],
    enabled: showComments,
    queryFn: async () => {
      const { data } = await supabase
        .from("comments")
        .select(`id,body,created_at,profile:profiles!comments_profile_id_fkey(${PROFILE_FIELDS})`)
        .eq("post_id", post.id)
        .order("created_at");
      return (data ?? []) as unknown as { id: string; body: string; created_at: string; profile: MiniProfile }[];
    },
  });

  const addComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !comment.trim()) return;
    const { error } = await supabase
      .from("comments")
      .insert({ post_id: post.id, profile_id: profile.id, body: comment.trim() });
    if (error) return void toast.error(error.message);
    if (post.author_id !== profile.id)
      await supabase.from("notifications").insert({
        profile_id: post.author_id,
        actor_id: profile.id,
        type: "comment",
        entity_id: post.id,
        body: `commented: ${comment.trim().slice(0, 60)}`,
      });
    setComment("");
    void comments.refetch();
  };

  const commentCount = (comments.data?.length ?? post.comments[0]?.count) || 0;

  return (
    <article className="overflow-hidden rounded-2xl border bg-card shadow-soft">
      <div className="flex items-center gap-3 p-4">
        <UserAvatar profile={post.author} />
        <div className="min-w-0 flex-1">
          {post.author && (
            <Link to="/u/$username" params={{ username: post.author.username }} className="font-semibold hover:underline">
              {post.author.full_name}
            </Link>
          )}
          <p className="text-xs text-muted-foreground">
            @{post.author?.username} · {timeAgo(post.created_at)}
            {post.location && ` · ${post.location}`}
          </p>
        </div>
        {(post.author_id === profile?.id || isAdmin) && (
          <button onClick={remove} aria-label="Delete post" className="text-muted-foreground hover:text-destructive">
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      {media && post.kind === "video" && (
        <video src={media} controls className="max-h-[560px] w-full bg-foreground/5" />
      )}
      {media && post.kind !== "video" && (
        <img src={media} alt={post.caption ?? "Post"} className="max-h-[560px] w-full object-cover" loading="lazy" />
      )}
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-4">
          <button onClick={toggleLike} className="flex items-center gap-1.5 text-sm" aria-label="Like">
            <Heart className={`h-6 w-6 transition ${isLiked ? "fill-primary text-primary" : ""}`} />
            {likeCount}
          </button>
          <button onClick={() => setShowComments((v) => !v)} className="flex items-center gap-1.5 text-sm" aria-label="Comments">
            <MessageCircle className="h-6 w-6" />
            {commentCount}
          </button>
          <button onClick={save} className="ml-auto" aria-label="Save">
            <Bookmark className="h-6 w-6" />
          </button>
        </div>
        {post.caption && (
          <p className="whitespace-pre-wrap text-sm">
            {post.caption.split(/(\s+)/).map((w, i) =>
              w.startsWith("#") ? (
                <span key={i} className="font-medium text-primary">{w}</span>
              ) : (
                w
              ),
            )}
          </p>
        )}
        {showComments && (
          <div className="space-y-3 border-t pt-3">
            {comments.data?.map((c) => (
              <div key={c.id} className="flex gap-2 text-sm">
                <UserAvatar profile={c.profile} size={28} />
                <p>
                  <span className="font-semibold">{c.profile?.username}</span> {c.body}
                </p>
              </div>
            ))}
            <form onSubmit={addComment} className="flex gap-2">
              <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment…" />
              <button type="submit" className="text-primary" aria-label="Send comment">
                <Send className="h-5 w-5" />
              </button>
            </form>
          </div>
        )}
      </div>
    </article>
  );
}
