import type { DiscoveryCandidate } from "@shared/discovery";
import { Heart, X } from "lucide-react";
import { SafetyActions } from "@/components/safety/safety-actions";
import { Avatar, Chips, MoreMenu } from "@/components/ui/simple";

const MEET: Record<string, string> = { online: "Online", in_person: "In person", either: "Online or in person" };

export function SkillCard({ profile, busy = false, onDecision, onBlock }: {
  profile: DiscoveryCandidate;
  busy?: boolean;
  onDecision?: (decision: "like" | "pass") => void;
  onBlock?: (profileId: string) => void;
}) {
  const offered = profile.recommendation_type ? profile.compatibility.you_can_learn : profile.teaches;
  const wanted = profile.recommendation_type ? profile.compatibility.you_can_teach : profile.learns;
  return <article className="ss-card person-card">
    <div className="person-top">
      <Avatar name={profile.display_name} size={48} />
      <div className="person-name">
        <h3>{profile.display_name}</h3>
        {profile.meeting_preference && <span className="ss-muted">{MEET[profile.meeting_preference]}</span>}
      </div>
      <MoreMenu label={`More options for ${profile.display_name}`}>
        <SafetyActions targetId={profile.id} onBlocked={() => onBlock?.(profile.id)} />
      </MoreMenu>
    </div>
    {profile.bio && <p className="person-bio">{profile.bio}</p>}
    <div className="person-skills">
      {offered.length > 0 && <div><span className="ss-label">Teaches</span><Chips items={offered} tone="teach" /></div>}
      {wanted.length > 0 && <div><span className="ss-label">Wants to learn</span><Chips items={wanted} tone="learn" /></div>}
    </div>
    {onDecision && <div className="person-actions">
      <button type="button" className="ss-btn-ghost" onClick={() => onDecision("pass")} disabled={busy}><X size={16} aria-hidden="true" /> Skip</button>
      <button type="button" className="ss-btn" onClick={() => onDecision("like")} disabled={busy}><Heart size={16} aria-hidden="true" /> Interested</button>
    </div>}
  </article>;
}
