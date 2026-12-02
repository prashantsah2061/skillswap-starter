import "server-only";
import type { DiscoverResponse, DiscoveryCandidate } from "@shared/discovery";
import type { DiscoverySource } from "../models/discovery.model";
import { candidateRecommendation, compareRecommendations, rankRecommendations, skillsByDirection } from "../lib/discovery/matching";
import { discoveryCursor, type DiscoveryQuery } from "../lib/validators/discovery";
import { unavailable } from "../lib/discovery/errors";

export async function discover(source: DiscoverySource, actorId: string, query: DiscoveryQuery): Promise<DiscoverResponse> {
  query = { ...query, offset: query.offset ?? 0, after: query.after ?? null, rankAfter: query.rankAfter ?? null, skillId: query.skillId ?? null, mode: query.mode ?? null, includeSkipped: query.includeSkipped ?? false };
  const [profile, listings] = await Promise.all([source.ownProfile(actorId), source.skillsFor([actorId])]);
  const actor = skillsByDirection(listings);
  // A learning goal is enough to find a teacher. Teaching skills improve the
  // odds of a reciprocal swap, but are optional for a credit-based lesson.
  const reason = !profile ? "PROFILE_REQUIRED" : !actor.learns.length ? "SKILLS_REQUIRED" : null;
  if (reason && !query.browse) return { data: [], meta: { next_cursor: null, reason } };
  // Explore encodes the direction a selected skill means for the other member:
  // `teach:python` means the user wants to learn Python, so candidates must
  // teach it. Unprefixed search terms keep the existing browse behavior.
  const search = query.search?.split(",").map(raw => {
    const match = /^(teach|learn):(.*)$/.exec(raw.trim());
    return match ? { direction: match[1] as "teach" | "learn", term: match[2] } : { direction: null, term: raw.trim() };
  }).filter(item => item.term) ?? [];

  const eligible: DiscoveryCandidate[] = [];
  let after: string | null = null;
  let scanned = 0;
  while (scanned < 5000) {
    const profiles = await source.profilesAfter(after);
    if (!profiles.length) break;
    let previous = after;
    for (const candidate of profiles) {
      if (previous !== null && candidate.id <= previous) throw unavailable();
      previous = candidate.id;
    }
    scanned += profiles.length;
    const ids = profiles.filter((row) => row.id !== actorId).map((row) => row.id);
    const [skills, excluded] = await Promise.all([source.skillsFor(ids), source.swipedTargets(actorId, ids, query.includeSkipped)]);
    const skillsByUser = new Map<string, typeof skills>();
    for (const row of skills) skillsByUser.set(row.user_id, [...(skillsByUser.get(row.user_id) ?? []), row]);
    for (const candidate of profiles) {
      if (candidate.id === actorId || excluded.has(candidate.id)) continue;
      const candidateSkills = skillsByUser.get(candidate.id) ?? [];
      if (!candidateSkills.length) continue;
      if (query.mode && candidate.meeting_preference !== query.mode && candidate.meeting_preference !== "either") continue;
      const recommendation = reason ? null : candidateRecommendation(actor, profile?.meeting_preference ?? null, listings, candidate, candidateSkills);
      if (query.browse) {
        if (query.skillId && !candidateSkills.some((row) => row.direction === "teach" && row.skill_id === query.skillId)) continue;
        if (search.length && !search.some(({ term, direction }) =>
          candidate.display_name.normalize("NFC").toLowerCase().includes(term)
          || candidateSkills.some(row => (!direction || row.direction === direction) && row.skill.name.normalize("NFC").toLowerCase().includes(term)))) continue;
        eligible.push(recommendation ?? {
          ...candidate, ...skillsByDirection(candidateSkills),
          compatibility: { you_can_learn: [], you_can_teach: [] },
        });
      } else if (recommendation && (!query.skillId || recommendation.compatibility.you_can_learn.some((skill) => skill.id === query.skillId))) {
        eligible.push(recommendation);
      }
    }
    after = profiles[profiles.length - 1].id;
  }
  const ranked = rankRecommendations(eligible);
  const remaining = query.rankAfter ? ranked.filter(candidate => compareRecommendations(candidate, {
    id: query.rankAfter!.id, recommendation_type: query.rankAfter!.reciprocal ? "reciprocal" : "one_way",
    reciprocal_skill_count: query.rankAfter!.skills, preference_fit: query.rankAfter!.preference,
    level_fit_count: query.rankAfter!.level,
  } as DiscoveryCandidate) > 0) : ranked;
  const data = remaining.slice(0, query.limit);
  const hasMore = remaining.length > data.length;
  return { data, meta: { next_cursor: hasMore ? discoveryCursor(actorId, data[data.length - 1], query) : null, reason } };
}
