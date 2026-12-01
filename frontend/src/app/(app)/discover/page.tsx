import { requireUser } from "@/lib/auth/require-user";
import { Discovery } from "@/components/discover/discovery";
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser();
  const { q } = await searchParams;
  return <Discovery initialSearch={typeof q === "string" ? q.slice(0, 100) : ""} />;
}
