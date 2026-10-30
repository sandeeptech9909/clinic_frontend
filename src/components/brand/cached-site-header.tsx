import { cacheLife } from "next/cache";
import { SiteHeader } from "@/components/shell/site-header";

/** Static auth chrome — part of the Cache Components App Shell (Next.js docs). */
export async function CachedSiteHeader({ active = "none" }: { active?: "signin" | "signup" | "none" }) {
  "use cache";
  cacheLife("days");
  return <SiteHeader active={active} />;
}
