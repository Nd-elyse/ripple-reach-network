import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PROFILE_FIELDS, timeAgo, type MiniProfile } from "@/lib/social";
import { UserAvatar } from "@/components/UserAvatar";
import { Input } from "@/components/ui/input";
import { z } from "zod";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/messages")({
  validateSearch: z.object({ c: z.string().optional() }),
  head: () => ({ meta: pageMeta("Messages — SocialPro", "Keep in touch with your SocialPro community through private conversations.") }),
  component: Messages,
});

type Conv = { id: string; last_message_at: string; other: MiniProfile | null };

function Messages() {
  const { c } = Route.useSearch();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [text, setText] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  const convs = useQuery({
    queryKey: ["convs", profile?.id],
    enabled: !!profile,
    refetchInterval: 10000,
    queryFn: async () => {
      const { data } = await supabase
        .from("conversations")
        .select(`id,last_message_at,conversation_participants(profile_id,profile:profiles(${PROFILE_FIELDS}))`)
        .order("last_message_at", { ascending: false });
      return (data ?? []).map((cv) => {
        const parts = cv.conversation_participants as unknown as { profile_id: string; profile: MiniProfile }[];
        return { id: cv.id, last_message_at: cv.last_message_at, other: parts.find((x) => x.profile_id !== profile!.id)?.profile ?? null } as Conv;
      });
    },
  });

  const msgs = useQuery({
    queryKey: ["msgs", c],
    enabled: !!c,
    refetchInterval: 3000,
    queryFn: async () => {
      const { data } = await supabase.from("messages").select("*").eq("conversation_id", c!).order("created_at");
      return data ?? [];
    },
  });

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs.data?.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!c || !profile || !text.trim()) return;
    const body = text.trim();
    setText("");
    await supabase.from("messages").insert({ conversation_id: c, sender_id: profile.id, body });
    await supabase.from("conversations").update({ last_message_at: new Date().toISOString() }).eq("id", c);
    void msgs.refetch();
  };

  const active = convs.data?.find((x) => x.id === c);

  return (
    <div className="flex h-[calc(100vh-8rem)] md:h-screen">
      <div className={`w-full border-r md:w-80 ${c ? "hidden md:block" : ""}`}>
        <h1 className="border-b p-4 font-display text-xl font-bold">Messages</h1>
        <div className="overflow-y-auto">
          {convs.data?.length === 0 && <p className="p-6 text-sm text-muted-foreground">No conversations yet. Visit a profile and tap Message.</p>}
          {convs.data?.map((cv) => (
            <button
              key={cv.id}
              onClick={() => navigate({ to: "/messages", search: { c: cv.id } })}
              className={`flex w-full items-center gap-3 p-3 text-left hover:bg-accent ${cv.id === c ? "bg-accent" : ""}`}
            >
              <UserAvatar profile={cv.other} size={44} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{cv.other?.full_name ?? "Conversation"}</p>
                <p className="text-xs text-muted-foreground">{timeAgo(cv.last_message_at)} ago</p>
              </div>
            </button>
          ))}
        </div>
      </div>
      <div className={`flex flex-1 flex-col ${c ? "" : "hidden md:flex"}`}>
        {c ? (
          <>
            <div className="flex items-center gap-3 border-b p-4">
              <button className="md:hidden" onClick={() => navigate({ to: "/messages", search: { c: undefined } })}>←</button>
              <UserAvatar profile={active?.other} size={36} />
              <span className="font-semibold">{active?.other?.full_name}</span>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {msgs.data?.map((m) => {
                const mine = m.sender_id === profile?.id;
                return (
                  <div key={m.id} className={`flex ${mine ? "justify-end" : ""}`}>
                    <div className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                      {m.body}
                    </div>
                  </div>
                );
              })}
              <div ref={bottom} />
            </div>
            <form onSubmit={send} className="flex gap-2 border-t p-3">
              <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message…" />
              <button type="submit" className="rounded-full bg-primary p-2.5 text-primary-foreground" aria-label="Send">
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-muted-foreground">Select a conversation</div>
        )}
      </div>
    </div>
  );
}
