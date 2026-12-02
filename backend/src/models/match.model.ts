import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { DiscoveryError, unavailable } from "../lib/discovery/errors";

const skillRowsSchema = z.array(z.object({
  user_id: z.string().uuid(), skill_id: z.string().uuid(), direction: z.enum(["teach", "learn"]),
  skills: z.object({ id: z.string().uuid(), name: z.string() }),
}));
const preferencesSchema = z.array(z.object({ id: z.string().uuid(), meeting_preference: z.enum(["online", "in_person", "either"]).nullable() }));

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function unavailableAt(stage: string, code?: string) {
  console.error("[matches] list failed", { stage, code: code ?? null });
  return unavailable();
}

export function matchModel(client: SupabaseClient) {
  return {
    async list(actorId: string) {
      const { data: matches, error } = await client.from("matches")
        .select("id,user_a,user_b,created_at")
        .or(`user_a.eq.${actorId},user_b.eq.${actorId}`)
        .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(100);
      if (error || !matches) throw unavailableAt("matches_query", error?.code);
      const { data: hidden, error: hiddenError } = await client.rpc("get_hidden_user_ids");
      if (hiddenError || !Array.isArray(hidden)) throw unavailableAt("hidden_users_rpc", hiddenError?.code);
      const hiddenIds = new Set(hidden.map((row: { user_id: string }) => row.user_id));
      const visibleMatches = matches.filter((row) => !hiddenIds.has(row.user_a === actorId ? row.user_b : row.user_a));
      const partnerIds = [...new Set(visibleMatches.map((row) => row.user_a === actorId ? row.user_b : row.user_a))];
      if (!partnerIds.length) return [];
      const { data: partnerRows, error: partnerError } = await client.rpc(
        "get_match_partner_profiles", { p_partner_ids: partnerIds },
      );
      if (partnerError || !Array.isArray(partnerRows)) {
        throw unavailableAt("match_partner_profiles_rpc", partnerError?.code);
      }
      const partners = partnerRows as unknown as {
        user_id: string; display_name: string; bio: string; avatar_path: string | null;
      }[];
      const byId = new Map(partners.map((partner) => [partner.user_id, partner] as const));
      const [preferenceResult, skillResult] = await Promise.all([
        client.from("profiles").select("id,meeting_preference").in("id", partnerIds),
        client.from("user_skills").select("user_id,skill_id,direction,skills!inner(id,name)")
          .in("user_id", [actorId, ...partnerIds]).order("user_id").order("skill_id"),
      ]);
      const preferences = preferencesSchema.safeParse(preferenceResult.data);
      const skillRows = skillRowsSchema.safeParse(skillResult.data);
      if (preferenceResult.error || !preferences.success || skillResult.error || !skillRows.success) {
        throw unavailableAt("match_details_query", preferenceResult.error?.code ?? skillResult.error?.code);
      }
      const preferenceById = new Map(preferences.data.map((row) => [row.id, row.meeting_preference] as const));
      const skillsByUser = new Map<string, typeof skillRows.data>();
      for (const row of skillRows.data) skillsByUser.set(row.user_id, [...(skillsByUser.get(row.user_id) ?? []), row]);
      const ownSkills = skillsByUser.get(actorId) ?? [];
      const ownLearnIds = new Set(ownSkills.filter((row) => row.direction === "learn").map((row) => row.skill_id));
      const ownTeachIds = new Set(ownSkills.filter((row) => row.direction === "teach").map((row) => row.skill_id));
      return visibleMatches.map((row) => {
        const partnerId = row.user_a === actorId ? row.user_b : row.user_a;
        const partner = byId.get(partnerId);
        if (!partner) throw unavailableAt("partner_profile_missing");
        const avatarUrl = partner.avatar_path
          ? client.storage.from("avatars").getPublicUrl(partner.avatar_path).data.publicUrl
          : null;
        const partnerSkills = skillsByUser.get(partnerId) ?? [];
        return {
          id: row.id, created_at: row.created_at,
          partner: {
            id: partner.user_id, display_name: partner.display_name, bio: partner.bio, avatar_url: avatarUrl,
            meeting_preference: preferenceById.get(partnerId) ?? null,
            teaches: partnerSkills.filter((skill) => skill.direction === "teach").map((skill) => skill.skills),
            learns: partnerSkills.filter((skill) => skill.direction === "learn").map((skill) => skill.skills),
            compatibility: {
              you_can_learn: partnerSkills.filter((skill) => skill.direction === "teach" && ownLearnIds.has(skill.skill_id)).map((skill) => skill.skills),
              you_can_teach: partnerSkills.filter((skill) => skill.direction === "learn" && ownTeachIds.has(skill.skill_id)).map((skill) => skill.skills),
            },
          },
        };
      });
    },

    async requireMember(actorId: string, matchId: string) {
      if (!uuid.test(matchId)) throw new DiscoveryError(400, "VALIDATION_ERROR", "Check the match ID.");
      const { data, error } = await client.from("matches").select("id,user_a,user_b")
        .eq("id", matchId).maybeSingle();
      if (error) throw unavailable();
      if (!data || (data.user_a !== actorId && data.user_b !== actorId)) {
        throw new DiscoveryError(404, "NOT_FOUND", "Conversation not found.");
      }
      return data;
    },
  };
}
