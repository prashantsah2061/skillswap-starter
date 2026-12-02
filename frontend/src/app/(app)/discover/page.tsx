import { requireUser } from "@/lib/auth/require-user";
import { Discovery } from "@/components/discover/discovery";
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.slice(0, 500) : "";
  await requireUser(false, query ? `/discover?q=${encodeURIComponent(query)}` : "/discover");
  return <Discovery initialSearch={query} />;
}
