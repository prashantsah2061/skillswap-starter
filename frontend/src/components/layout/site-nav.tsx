"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, UserRound } from "lucide-react";
import { Logo } from "@/components/demo/ui";
import { useAccount } from "@/components/auth/account-provider";
import { LogoutButton } from "@/components/auth/logout-button";
import { Notifications } from "./notifications";
import "./nav.css";

const TABS: { name: string; href: string; match: string[] }[] = [
  { name: "Discover", href: "/dashboard", match: ["/dashboard", "/explore", "/discover"] },
  { name: "Matches", href: "/matches", match: ["/matches"] },
  { name: "Sessions", href: "/sessions", match: ["/sessions"] },
  { name: "Profile", href: "/onboarding", match: ["/onboarding", "/profile"] },
];

export function SiteNav({ userId }: { userId: string }) {
  const account = useAccount();
  const path = usePathname();
  const on = (prefixes: string[]) => prefixes.some(p => path === p || path.startsWith(`${p}/`) || path.endsWith(p) || path.includes(`${p}/`));
  return (
    <header className="ss-nav">
      <div className="ss-nav-inner">
        <Logo href="/dashboard" />
        <nav aria-label="Main navigation" className="ss-nav-tabs">
          {TABS.map(tab => {
            const active = on(tab.match);
            return <Link key={tab.href} href={tab.href} className={active ? "is-active" : ""} aria-current={active ? "page" : undefined}>{tab.name}</Link>;
          })}
        </nav>
        <div className="ss-nav-right">
          <Link href="/messages" className={`ss-nav-icon${on(["/messages"]) ? " is-active" : ""}`} aria-label="Messages" title="Messages" aria-current={on(["/messages"]) ? "page" : undefined}>
            <MessageCircle size={20} aria-hidden="true" />
          </Link>
          <Notifications userId={userId} />
          <details className="ss-account">
            <summary aria-label={`Account menu for ${account.name}`}>
              {account.profile?.avatar_url
                // eslint-disable-next-line @next/next/no-img-element -- Supabase storage host is configured at runtime.
                ? <img src={account.profile.avatar_url} alt="" />
                : <span className="ss-account-fallback" aria-hidden="true"><UserRound size={18} /></span>}
            </summary>
            <div className="ss-account-panel">
              <p className="ss-account-name">{account.name}</p>
              <Link href="/profile">Account details</Link>
              <Link href="/sessions">Sessions</Link>
              <Link href="/settings/blocked">Blocked members</Link>
              <Link href="/security">Security</Link>
              <LogoutButton />
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
