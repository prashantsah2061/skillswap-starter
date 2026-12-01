"use client";
import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";
import { categories, skillDetails } from "@/lib/frontend-data";
import { ExploreHome } from "@/components/explore/explore-home";
import { AreaArt } from "@/components/explore/area-art";
import { Girl } from "@/components/girl/girl";
import { Empty } from "@/components/ui/simple";
export function Explore() {
  return <ExploreHome />;
}
export function Category({ id }: { id: string }) {
  const c = categories.find((c) => c.id === id);
  if (!c)
    return (
      <div className="ss-page">
        <Empty title="This area doesn’t exist">
          <Link href="/dashboard" className="ss-btn">Back to Discover</Link>
        </Empty>
      </div>
    );
  return (
    <div className="ss-page area-page">
      <Link href="/dashboard" className="ss-back"><ArrowLeft size={16} aria-hidden="true" /> Discover</Link>
      <header className="area-hero">
        <span className="area-hero-art"><AreaArt id={c.id} /></span>
        <div>
          <h1>{c.name}</h1>
          <p className="ss-muted area-hero-sub">{c.subtitle}</p>
        </div>
        <Girl pose="think" className="ss-header-girl" />
      </header>
      <div className="area-skills">
        {c.skills.map((s) => (
          <article key={s} className="ss-card area-skill">
            <h2>{s}</h2>
            {skillDetails[s]?.level && <span className="ss-label">{skillDetails[s].level}</span>}
            <Link className="ss-btn-ghost" href={`/discover?q=${encodeURIComponent(s)}`}>
              <Users size={16} aria-hidden="true" /> Find people
            </Link>
          </article>
        ))}
      </div>
    </div>
  );
}
