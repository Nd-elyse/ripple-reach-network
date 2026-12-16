import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: pageMeta("Marketing dashboard — SocialPro", "Manage SocialPro clients, campaigns, scheduled content and marketing analytics.") }),
  component: Dashboard,
});

const PLATFORMS = ["instagram", "facebook", "tiktok", "x", "linkedin", "youtube"];
const fmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

function Dashboard() {
  const { profile, isAdmin } = useAuth();
  const enabled = !!profile;
  const scope = <T extends { eq: (c: string, v: string) => T }>(q: T) => (isAdmin ? q : q.eq("owner_id", profile!.id));

  const clients = useQuery({
    queryKey: ["clients", profile?.id],
    enabled,
    queryFn: async () => (await scope(supabase.from("clients").select("*")).order("created_at", { ascending: false })).data ?? [],
  });
  const campaigns = useQuery({
    queryKey: ["campaigns", profile?.id],
    enabled,
    queryFn: async () => (await scope(supabase.from("campaigns").select("*, client:clients(name)")).order("created_at", { ascending: false })).data ?? [],
  });
  const scheduled = useQuery({
    queryKey: ["scheduled", profile?.id],
    enabled,
    queryFn: async () => (await scope(supabase.from("scheduled_posts").select("*")).order("scheduled_for")).data ?? [],
  });
  const analytics = useQuery({
    queryKey: ["analytics", profile?.id],
    enabled,
    queryFn: async () => (await scope(supabase.from("analytics").select("*")).order("day")).data ?? [],
  });

  const byDay = Object.values(
    (analytics.data ?? []).reduce<Record<string, { day: string; reach: number; impressions: number; engagement: number; leads: number }>>((acc, a) => {
      const d = (acc[a.day] ??= { day: a.day.slice(5), reach: 0, impressions: 0, engagement: 0, leads: 0 });
      d.reach += a.reach;
      d.impressions += a.impressions;
      d.engagement += a.likes + a.comments + a.shares;
      d.leads += a.leads;
      return acc;
    }, {}),
  );
  const totals = byDay.reduce((t, d) => ({ reach: t.reach + d.reach, impressions: t.impressions + d.impressions, engagement: t.engagement + d.engagement, leads: t.leads + d.leads }), { reach: 0, impressions: 0, engagement: 0, leads: 0 });

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Marketing studio</h1>
        <p className="text-muted-foreground">Clients, campaigns, content calendar and results.</p>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ["Reach", totals.reach],
          ["Impressions", totals.impressions],
          ["Engagement", totals.engagement],
          ["Leads", totals.leads],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border bg-card p-5 shadow-soft">
            <p className="text-sm text-muted-foreground">{k}</p>
            <p className="mt-1 font-display text-3xl font-bold text-primary">{fmt(v as number)}</p>
          </div>
        ))}
      </div>

      <Tabs defaultValue="analytics">
        <TabsList>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="clients">Clients</TabsTrigger>
          <TabsTrigger value="campaigns">Campaigns</TabsTrigger>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
        </TabsList>

        <TabsContent value="analytics" className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border bg-card p-4">
            <h3 className="mb-3 font-semibold">Reach over time</h3>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={byDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="day" fontSize={11} />
                <YAxis fontSize={11} tickFormatter={fmt} />
                <Tooltip />
                <Area type="monotone" dataKey="reach" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="rounded-2xl border bg-card p-4">
            <h3 className="mb-3 font-semibold">Engagement & leads</h3>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={byDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="day" fontSize={11} />
                <YAxis fontSize={11} tickFormatter={fmt} />
                <Tooltip />
                <Bar dataKey="engagement" fill="var(--chart-2)" radius={4} />
                <Bar dataKey="leads" fill="var(--chart-1)" radius={4} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </TabsContent>

        <TabsContent value="clients" className="space-y-3">
          <NewClient onDone={() => clients.refetch()} />
          <div className="overflow-x-auto rounded-2xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left"><tr><th className="p-3">Name</th><th className="p-3">Company</th><th className="p-3">Industry</th><th className="p-3">Package</th><th className="p-3">Status</th></tr></thead>
              <tbody>
                {clients.data?.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="p-3 font-medium">{c.name}<div className="text-xs text-muted-foreground">{c.email}</div></td>
                    <td className="p-3">{c.company}</td>
                    <td className="p-3">{c.industry}</td>
                    <td className="p-3">{c.package}</td>
                    <td className="p-3"><span className="rounded-full bg-accent px-2 py-0.5 text-xs capitalize">{c.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="campaigns" className="space-y-3">
          <NewCampaign clients={clients.data ?? []} onDone={() => campaigns.refetch()} />
          <div className="grid gap-4 md:grid-cols-2">
            {campaigns.data?.map((c) => (
              <div key={c.id} className="rounded-2xl border bg-card p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-display font-semibold">{c.name}</h3>
                    <p className="text-xs text-muted-foreground">{(c.client as { name: string } | null)?.name ?? "No client"}</p>
                  </div>
                  <select
                    value={c.status}
                    onChange={async (e) => {
                      await supabase.from("campaigns").update({ status: e.target.value as typeof c.status }).eq("id", c.id);
                      void campaigns.refetch();
                    }}
                    className="rounded-md border bg-background px-2 py-1 text-xs capitalize"
                  >
                    {["planning", "active", "paused", "completed"].map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
                {c.goal && <p className="mt-2 text-sm">{c.goal}</p>}
                <div className="mt-3 flex flex-wrap gap-1">
                  {c.platforms.map((p) => <span key={p} className="rounded-full bg-secondary px-2 py-0.5 text-xs capitalize text-secondary-foreground">{p}</span>)}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  {c.budget ? `Budget $${Number(c.budget).toLocaleString()} · ` : ""}{c.start_date ?? "—"} → {c.end_date ?? "—"}
                </p>
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="calendar" className="space-y-3">
          <NewScheduled clients={clients.data ?? []} onDone={() => scheduled.refetch()} />
          <div className="divide-y rounded-2xl border">
            {scheduled.data?.length === 0 && <p className="p-6 text-sm text-muted-foreground">Nothing scheduled yet.</p>}
            {scheduled.data?.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-4 p-4">
                <div className="w-24 text-center">
                  <p className="font-display text-2xl font-bold text-primary">{new Date(s.scheduled_for).getDate()}</p>
                  <p className="text-xs uppercase text-muted-foreground">{new Date(s.scheduled_for).toLocaleString(undefined, { month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{s.title}</p>
                  <p className="truncate text-sm text-muted-foreground">{s.content}</p>
                  <p className="text-xs capitalize text-muted-foreground">{s.platforms.join(" · ")}</p>
                </div>
                <select
                  value={s.status}
                  onChange={async (e) => {
                    await supabase.from("scheduled_posts").update({ status: e.target.value as typeof s.status }).eq("id", s.id);
                    void scheduled.refetch();
                  }}
                  className="rounded-md border bg-background px-2 py-1 text-xs"
                >
                  {["draft", "pending_approval", "approved", "scheduled", "published", "rejected"].map((x) => <option key={x} value={x}>{x.replace("_", " ")}</option>)}
                </select>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PlatformPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {PLATFORMS.map((p) => (
        <button type="button" key={p} onClick={() => onChange(value.includes(p) ? value.filter((x) => x !== p) : [...value, p])}
          className={`rounded-full border px-3 py-1 text-xs capitalize ${value.includes(p) ? "border-primary bg-primary text-primary-foreground" : ""}`}>
          {p}
        </button>
      ))}
    </div>
  );
}

function FormDialog({ title, children, onSubmit }: { title: string; children: React.ReactNode; onSubmit: () => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button>{title}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await onSubmit()) setOpen(false); }}>
          {children}
          <Button type="submit" className="w-full">Save</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NewClient({ onDone }: { onDone: () => void }) {
  const { profile } = useAuth();
  const [f, setF] = useState({ name: "", company: "", email: "", phone: "", industry: "", package: "" });
  return (
    <FormDialog title="New client" onSubmit={async () => {
      const { error } = await supabase.from("clients").insert({ ...f, owner_id: profile!.id });
      if (error) { toast.error(error.message); return false; }
      toast.success("Client added"); onDone(); return true;
    }}>
      {(Object.keys(f) as (keyof typeof f)[]).map((k) => (
        <div key={k}><Label className="capitalize">{k}</Label><Input required={k === "name"} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>
      ))}
    </FormDialog>
  );
}

function NewCampaign({ clients, onDone }: { clients: { id: string; name: string }[]; onDone: () => void }) {
  const { profile } = useAuth();
  const [f, setF] = useState({ name: "", goal: "", client_id: "", budget: "", start_date: "", end_date: "" });
  const [platforms, setPlatforms] = useState<string[]>([]);
  return (
    <FormDialog title="New campaign" onSubmit={async () => {
      const { error } = await supabase.from("campaigns").insert({
        owner_id: profile!.id, name: f.name, goal: f.goal || null, client_id: f.client_id || null,
        budget: f.budget ? Number(f.budget) : null, start_date: f.start_date || null, end_date: f.end_date || null, platforms,
      });
      if (error) { toast.error(error.message); return false; }
      toast.success("Campaign created"); onDone(); return true;
    }}>
      <div><Label>Name</Label><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div><Label>Goal</Label><Input value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} /></div>
      <div><Label>Client</Label>
        <select className="w-full rounded-md border bg-background p-2 text-sm" value={f.client_id} onChange={(e) => setF({ ...f, client_id: e.target.value })}>
          <option value="">None</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div><Label>Budget</Label><Input type="number" value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} /></div>
        <div><Label>Start</Label><Input type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></div>
        <div><Label>End</Label><Input type="date" value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} /></div>
      </div>
      <PlatformPicker value={platforms} onChange={setPlatforms} />
    </FormDialog>
  );
}

function NewScheduled({ clients, onDone }: { clients: { id: string; name: string }[]; onDone: () => void }) {
  const { profile } = useAuth();
  const [f, setF] = useState({ title: "", content: "", client_id: "", scheduled_for: "" });
  const [platforms, setPlatforms] = useState<string[]>([]);
  return (
    <FormDialog title="Schedule post" onSubmit={async () => {
      const { error } = await supabase.from("scheduled_posts").insert({
        owner_id: profile!.id, title: f.title, content: f.content || null, client_id: f.client_id || null,
        scheduled_for: new Date(f.scheduled_for).toISOString(), platforms, status: "scheduled",
      });
      if (error) { toast.error(error.message); return false; }
      toast.success("Scheduled"); onDone(); return true;
    }}>
      <div><Label>Title</Label><Input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
      <div><Label>Content</Label><Textarea value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} /></div>
      <div><Label>Client</Label>
        <select className="w-full rounded-md border bg-background p-2 text-sm" value={f.client_id} onChange={(e) => setF({ ...f, client_id: e.target.value })}>
          <option value="">None</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div><Label>Date & time</Label><Input required type="datetime-local" value={f.scheduled_for} onChange={(e) => setF({ ...f, scheduled_for: e.target.value })} /></div>
      <PlatformPicker value={platforms} onChange={setPlatforms} />
    </FormDialog>
  );
}
