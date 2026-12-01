"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { blockUser, loadBlockedProfiles } from "@/lib/discovery/client";
import { PageHeader, Empty, Avatar } from "@/components/ui/simple";

type BlockedProfile = { user_id: string; display_name: string; created_at: string };
export function BlockedMembers() {
  const [profiles, setProfiles] = useState<BlockedProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    loadBlockedProfiles(controller.signal).then(result => setProfiles(result.data))
      .catch(reason => setError(reason instanceof Error ? reason.message : "Blocked members could not be loaded."))
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  async function unblock(profile: BlockedProfile) {
    setBusy(profile.user_id); setError(""); setNotice("");
    try {
      await blockUser(profile.user_id, "unblock");
      setProfiles(current => current.filter(row => row.user_id !== profile.user_id));
      setNotice(`${profile.display_name} can appear in discovery again.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "This member could not be unblocked."); }
    finally { setBusy(null); }
  }

  return <div className="ss-page">
    <PageHeader title="Blocked" pose="stand" />
    {error && <p className="ss-error" role="alert">{error}</p>}{notice && <p className="ss-note" role="status">{notice}</p>}
    {loading && <p className="ss-loading" role="status">Loading…</p>}
    {!loading && !profiles.length && !error && <Empty pose="cheer" title="You haven’t blocked anyone"><Link className="ss-btn-ghost" href="/dashboard">Back to Discover</Link></Empty>}
    {!!profiles.length && <div className="ss-card blocked-list">{profiles.map(profile => <div className="blocked-row" key={profile.user_id}>
      <Avatar name={profile.display_name} size={40} />
      <div><strong>{profile.display_name}</strong><span className="ss-muted">Blocked {new Date(profile.created_at).toLocaleDateString()}</span></div>
      <button className="ss-btn-ghost" disabled={busy === profile.user_id} onClick={() => void unblock(profile)}>{busy === profile.user_id ? "Updating…" : "Unblock"}</button>
    </div>)}</div>}
    {!!profiles.length && <p className="ss-muted">Blocked people can’t see you, match with you, or message you.</p>}
  </div>;
}
