import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ImagePlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { uploadMedia } from "@/lib/social";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/create")({
  head: () => ({ meta: pageMeta("Create post — SocialPro", "Share a photo, video or update with your SocialPro followers.") }),
  component: CreatePost,
});

function CreatePost() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [visibility, setVisibility] = useState<"public" | "followers" | "private">("public");
  const [busy, setBusy] = useState(false);
  const preview = file ? URL.createObjectURL(file) : null;
  const isVideo = file?.type.startsWith("video");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !user) return;
    if (!file && !caption.trim()) return void toast.error("Add a photo, video or caption");
    setBusy(true);
    try {
      const media_url = file ? await uploadMedia(file, user.id) : null;
      const { error } = await supabase.from("posts").insert({
        author_id: profile.id,
        caption: caption.trim() || null,
        location: location.trim() || null,
        media_url,
        kind: file ? (isVideo ? "video" : "photo") : "text",
        is_short_video: !!isVideo,
        visibility,
      });
      if (error) throw error;
      toast.success("Posted!");
      navigate({ to: "/feed" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-xl space-y-4 px-4 py-6">
      <h1 className="font-display text-2xl font-bold">Create post</h1>
      <label className="flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed bg-muted text-muted-foreground hover:border-primary">
        {preview ? (
          isVideo ? <video src={preview} className="h-full w-full object-cover" controls /> : <img src={preview} alt="" className="h-full w-full object-cover" />
        ) : (
          <>
            <ImagePlus className="h-10 w-10" />
            <span className="mt-2 text-sm">Upload a photo or video</span>
          </>
        )}
        <input type="file" accept="image/*,video/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <Textarea placeholder="Write a caption… use #hashtags" value={caption} onChange={(e) => setCaption(e.target.value)} rows={4} />
      <Input placeholder="Location (optional)" value={location} onChange={(e) => setLocation(e.target.value)} />
      <div className="flex gap-2">
        {(["public", "followers", "private"] as const).map((v) => (
          <Button key={v} type="button" variant={visibility === v ? "default" : "outline"} size="sm" onClick={() => setVisibility(v)} className="capitalize">
            {v}
          </Button>
        ))}
      </div>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? "Posting…" : "Share"}
      </Button>
    </form>
  );
}
