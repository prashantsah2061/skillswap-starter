import { requireUser } from "@/lib/auth/require-user";
import { Sessions } from "@/components/sessions/sessions";
export default async function Page({ searchParams }: { searchParams: Promise<{ match?: string }> }) {
  await requireUser();
  const { match } = await searchParams;
  return <Sessions initialMatchId={typeof match === "string" ? match : ""} />;
}
