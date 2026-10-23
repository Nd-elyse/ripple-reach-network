import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";

export const PROFILE_FIELDS = "id,username,full_name,avatar_url,account_type";

export type MiniProfile = {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  account_type: string;
};

export type FeedPost = {
  id: string;
  caption: string | null;
  media_url: string | null;
  kind: "photo" | "video" | "text";
  location: string | null;
  created_at: string;
  author_id: string;
  author: MiniProfile | null;
  likes: { profile_id: string }[];
  comments: { count: number }[];
};

export const POST_SELECT = `id,caption,media_url,kind,location,created_at,author_id,author:profiles!posts_author_id_fkey(${PROFILE_FIELDS}),likes(profile_id),comments(count)`;

const STORAGE_PREFIX = "storage:";

/** Uploads a file to the private media bucket and returns a reference string. */
export async function uploadMedia(file: File, userId: string) {
  const ext = file.name.split(".").pop() ?? "bin";
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("media").upload(path, file);
  if (error) throw error;
  return STORAGE_PREFIX + path;
}

/** Resolves stored media references (signed URL for bucket files, passthrough for external URLs). */
export function useMediaUrl(ref: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(
    ref && !ref.startsWith(STORAGE_PREFIX) ? ref : null,
  );
  useEffect(() => {
    if (!ref) return setUrl(null);
    if (!ref.startsWith(STORAGE_PREFIX)) return setUrl(ref);
    let cancelled = false;
    void supabase.storage
      .from("media")
      .createSignedUrl(ref.slice(STORAGE_PREFIX.length), 3600)
      .then(({ data }) => {
        if (!cancelled) setUrl(data?.signedUrl ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [ref]);
  return url;
}

export function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
