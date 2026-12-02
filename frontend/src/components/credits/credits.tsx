"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { loadCredits, type CreditSummary } from "@/lib/discovery/client";

export function creditAmount(minutes: number) {
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(Math.abs(minutes) / 60);
  return `${number} ${Math.abs(minutes) === 60 ? "credit" : "credits"}`;
}

export function useCredits() {
  const [credits, setCredits] = useState<CreditSummary | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadCredits(controller.signal).then(({ data }) => {
      if (!controller.signal.aborted) setCredits(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Credits are unavailable. Try again.");
    });
    return () => controller.abort();
  }, [version]);
  function reload() {
    setCredits(null);
    setError("");
    setVersion(value => value + 1);
  }
  return { credits, error, reload };
}

export function CreditsCard() {
  const { credits, error, reload } = useCredits();
  return <section className="ss-card profile-form-card credits-card" aria-labelledby="credits-title">
    <h2 id="credits-title">Time credits</h2>
    <p>1 credit = 1 hour of teaching. Credits are for learning on SkillSwap and cannot be bought, sold, or withdrawn.</p>
    {error && <><p role="alert" className="ss-error">{error}</p><button className="ss-btn-ghost" onClick={reload}>Try again</button></>}
    {!credits && !error && <p role="status">Loading credits…</p>}
    {credits && <>
      <dl className="credit-balances">
        <div><dt>Available</dt><dd>{creditAmount(credits.available)}</dd></div>
        <div><dt>Reserved for upcoming lessons</dt><dd>{creditAmount(credits.reserved)}</dd></div>
        <div><dt>Held awaiting completion or review</dt><dd>{creditAmount(credits.awaiting)}</dd></div>
      </dl>
      {credits.available === 0 && <p>Earn more credits by teaching a lesson or taking part in a credit-earning swap.</p>}
      <h3>Recent activity</h3>
      {credits.activity.length === 0 ? <p className="ss-muted">No credit activity yet.</p> : <ul>
        {credits.activity.map(entry => <li key={entry.session_id}>
          {entry.entry_type === "starter" ? `Starter credit · ${creditAmount(entry.minutes)} added.`
            : `${entry.minutes > 0 ? "Earned" : "Spent"} ${creditAmount(entry.minutes)} ${entry.minutes > 0 ? "teaching" : "learning"} ${entry.skill}.`}
          {" "}<time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleDateString()}</time>
        </li>)}
      </ul>}
    </>}
    <Link className="ss-btn-ghost" href="/sessions">Go to sessions</Link>
  </section>;
}
