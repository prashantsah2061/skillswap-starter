import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { verifiedSession, mfaRequired } from "./session";
export const requireUser = cache(async (allowMfaSetup = false, returnTo?: string) => {
  const session = await verifiedSession();
  if (!session) redirect(returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : "/login");
  if (!allowMfaSetup && await mfaRequired(session)) redirect("/mfa");
  return session.user;
});
