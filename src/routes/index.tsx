import { createFileRoute, Link } from "@tanstack/react-router";
import { Users, MessageCircle, CalendarDays, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SocialPro — Social network & social media marketing" },
      { name: "description", content: "Share posts, chat, follow creators and manage marketing campaigns for clients — all in SocialPro." },
      { property: "og:title", content: "SocialPro — Social network & marketing platform" },
      { property: "og:description", content: "Share, connect and grow your brand with SocialPro." },
    ],
  }),
  component: Landing,
});

const features = [
  { icon: Users, title: "Social feed", text: "Posts, videos, likes, comments and followers." },
  { icon: MessageCircle, title: "Messaging", text: "Private conversations with anyone you follow." },
  { icon: CalendarDays, title: "Content calendar", text: "Plan and schedule posts for every client." },
  { icon: BarChart3, title: "Analytics", text: "Reach, engagement and leads in one dashboard." },
];

function Landing() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="font-display text-2xl font-bold">
          Social<span className="text-primary">Pro</span>
        </span>
        <Button asChild>
          <Link to={user ? "/feed" : "/auth"}>{user ? "Open app" : "Sign in"}</Link>
        </Button>
      </header>
      <section className="mx-auto max-w-6xl px-6 py-20 text-center">
        <span className="rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-accent-foreground">
          Social network + marketing studio
        </span>
        <h1 className="mx-auto mt-6 max-w-3xl font-display text-5xl font-extrabold leading-tight md:text-6xl">
          Where your community <span className="text-primary">meets your growth</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
          Share moments with friends, then switch to your marketing dashboard to manage clients, campaigns and results.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Button size="lg" className="shadow-glow" asChild>
            <Link to={user ? "/feed" : "/auth"}>Get started free</Link>
          </Button>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-6 pb-24 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <div key={f.title} className="rounded-2xl border bg-card p-6 shadow-soft">
            <f.icon className="h-8 w-8 text-primary" />
            <h3 className="mt-4 font-display text-lg font-semibold">{f.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
