import { requireUser } from "@/lib/auth/require-user";
import { PublicOnboarding } from "@/components/discover/public-onboarding";
type Choices = { learn?: string | string[]; teach?: string | string[] };

export default async function Page({ searchParams }: { searchParams: Promise<Choices> }) {
  await requireUser();
  const params = await searchParams;
  const choices = (["learn", "teach"] as const).flatMap(direction =>
    [params[direction] ?? []].flat().map(skill_id => ({ skill_id, direction }))
  );
  return <PublicOnboarding choices={choices} />;
}
