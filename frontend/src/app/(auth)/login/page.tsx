import { LoginScreen } from "@/components/auth/login-screen";
import "@/app/login-utilities.css";
export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string; next?: string }> }) {
  const { error, notice, next } = await searchParams;
  const returnTo = typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : undefined;
  return <LoginScreen oauthError={error === "oauth"} confirmationError={error === "confirmation"} signInNotice={notice === "signin"} returnTo={returnTo} />;
}
