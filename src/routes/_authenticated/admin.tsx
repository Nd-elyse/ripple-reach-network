import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type Profile } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/UserAvatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: pageMeta("Admin — SocialPro", "Review SocialPro reports, manage users and oversee community moderation.") }),
  component: Admin,
});

function Admin() {
  const { isAdmin, loading } = useAuth();
  const users = useQuery({
    queryKey: ["admin-users"],
    enabled: isAdmin,
    queryFn: async () => ((await supabase.from("profiles").select("*").order("created_at", { ascending: false })).data ?? []) as Profile[],
  });
  const reports = useQuery({
    queryKey: ["admin-reports"],
    enabled: isAdmin,
    queryFn: async () => (await supabase.from("reports").select("*").order("created_at", { ascending: false })).data ?? [],
  });
  const counts = useQuery({
    queryKey: ["admin-counts"],
    enabled: isAdmin,
    queryFn: async () => {
      const tables = ["profiles", "posts", "comments", "campaigns", "clients"] as const;
      const res = await Promise.all(tables.map((t) => supabase.from(t).select("id", { count: "exact", head: true })));
      return tables.map((t, i) => [t, res[i]?.count ?? 0] as const);
    },
  });

  if (loading) return null;
  if (!isAdmin) return <p className="p-10 text-center text-muted-foreground">Admins only.</p>;

  const toggleSuspend = async (p: Profile) => {
    const { error } = await supabase.from("profiles").update({ is_suspended: !p.is_suspended }).eq("id", p.id);
    if (error) return void toast.error(error.message);
    toast.success(p.is_suspended ? "User restored" : "User suspended");
    void users.refetch();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <h1 className="font-display text-3xl font-bold">Admin</h1>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        {counts.data?.map(([t, n]) => (
          <div key={t} className="rounded-2xl border bg-card p-4">
            <p className="text-sm capitalize text-muted-foreground">{t}</p>
            <p className="font-display text-2xl font-bold text-primary">{n}</p>
          </div>
        ))}
      </div>
      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>
        <TabsContent value="users">
          <div className="divide-y rounded-2xl border">
            {users.data?.map((p) => (
              <div key={p.id} className="flex items-center gap-3 p-3">
                <UserAvatar profile={p} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.full_name} <span className="text-xs text-muted-foreground">@{p.username}</span></p>
                  <p className="text-xs capitalize text-muted-foreground">{p.account_type}{p.is_suspended && " · suspended"}</p>
                </div>
                <Button size="sm" variant={p.is_suspended ? "outline" : "destructive"} onClick={() => toggleSuspend(p)}>
                  {p.is_suspended ? "Restore" : "Suspend"}
                </Button>
              </div>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="reports">
          <div className="divide-y rounded-2xl border">
            {reports.data?.length === 0 && <p className="p-6 text-sm text-muted-foreground">No reports.</p>}
            {reports.data?.map((r) => (
              <div key={r.id} className="flex items-center gap-3 p-3 text-sm">
                <div className="flex-1">
                  <p className="font-medium">{r.reason}</p>
                  <p className="text-xs text-muted-foreground">{r.status}</p>
                </div>
                {r.status === "open" && (
                  <>
                    <Button size="sm" variant="outline" onClick={async () => { await supabase.from("reports").update({ status: "dismissed" }).eq("id", r.id); void reports.refetch(); }}>Dismiss</Button>
                    <Button size="sm" onClick={async () => { await supabase.from("reports").update({ status: "actioned" }).eq("id", r.id); void reports.refetch(); }}>Action</Button>
                  </>
                )}
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
