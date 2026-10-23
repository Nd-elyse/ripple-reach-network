import { useMediaUrl } from "@/lib/social";

export function UserAvatar({
  profile,
  size = 40,
}: {
  profile: { full_name: string; avatar_url: string | null } | null | undefined;
  size?: number;
}) {
  const url = useMediaUrl(profile?.avatar_url);
  const initials = (profile?.full_name ?? "?")
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent font-semibold text-accent-foreground ring-2 ring-background"
      style={{ width: size, height: size, fontSize: size / 2.8 }}
    >
      {url ? <img src={url} alt={profile?.full_name} className="h-full w-full object-cover" /> : initials}
    </div>
  );
}
