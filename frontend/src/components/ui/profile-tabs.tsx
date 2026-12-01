import Link from "next/link";

// Profile has two halves: public skills (what members see) and private account details.
export function ProfileTabs({ current }: { current: "skills" | "account" }) {
  return (
    <nav className="ss-seg" aria-label="Profile sections">
      <Link href="/onboarding" aria-current={current === "skills" ? "page" : undefined}>Skills</Link>
      <Link href="/profile" aria-current={current === "account" ? "page" : undefined}>Account</Link>
    </nav>
  );
}
