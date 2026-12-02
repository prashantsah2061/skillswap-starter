import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DiscoveryError, unavailable } from "../lib/discovery/errors";
import type { SessionAction } from "../lib/validators/session";

function unavailableAt(stage: string, code?: string) {
  console.error("[sessions] list failed", { stage, code: code ?? null });
  return unavailable();
}

export function sessionModel(client: SupabaseClient) {
  return {
    async requireConfirmedCallMember(actorId: string, sessionId: string) {
      const { data: session, error: sessionError } = await client.from("skill_sessions")
        .select("id,match_id,status").eq("id", sessionId).maybeSingle();
      if (sessionError) throw unavailable();
      if (!session) throw new DiscoveryError(404, "NOT_FOUND", "Session not found.");

      // The user's Supabase client applies the existing session and match RLS
      // policies here, including account assurance and hidden/blocked matches.
      const { data: match, error: matchError } = await client.from("matches")
        .select("id,user_a,user_b").eq("id", session.match_id).maybeSingle();
      if (matchError) throw unavailable();
      if (!match || (match.user_a !== actorId && match.user_b !== actorId)) {
        throw new DiscoveryError(404, "NOT_FOUND", "Session not found.");
      }
      if (session.status !== "confirmed") {
        throw new DiscoveryError(409, "SESSION_NOT_CONFIRMED", "Only confirmed sessions can be joined.");
      }
      return session;
    },

    async list(actorId: string) {
      const { data: sessions, error } = await client.from("skill_sessions")
        .select("id,match_id,created_by,proposed_by,status,scheduled_at,proposed_at,duration_minutes,notes,created_at,updated_at,exchange_type,learner_id,teaching_skill,return_skill,requester_completed,partner_completed")
        .order("updated_at", { ascending: false }).order("id", { ascending: true }).limit(100);
      if (error || !sessions) throw unavailableAt("sessions_query", error?.code);
      if (!sessions.length) return [];

      const matchIds = [...new Set(sessions.map(row => row.match_id))];
      const { data: matches, error: matchError } = await client.from("matches")
        .select("id,user_a,user_b").in("id", matchIds);
      if (matchError || !matches) throw unavailableAt("matches_query", matchError?.code);
      const partnerIds = [...new Set(matches.map(row => row.user_a === actorId ? row.user_b : row.user_a))];
      if (!partnerIds.length) return [];
      const { data: profiles, error: profileError } = await client.rpc(
        "get_match_partner_profiles", { p_partner_ids: partnerIds },
      );
      if (profileError || !Array.isArray(profiles)) {
        throw unavailableAt("match_partner_profiles_rpc", profileError?.code);
      }
      const matchById = new Map(matches.map(row => [row.id, row] as const));
      const profileById = new Map((profiles as unknown as {
        user_id: string; display_name: string; bio: string;
      }[]).map(row => [row.user_id, { id: row.user_id, display_name: row.display_name, bio: row.bio }] as const));

      const proposalIds = sessions.filter(row => row.exchange_type === "lesson" && row.status === "proposed").map(row => row.id);
      const quotes = new Map<string, number>();
      if (proposalIds.length) {
        const { data, error } = await client.rpc("lesson_credit_quotes", { p_session_ids: proposalIds });
        if (error || !Array.isArray(data)) throw unavailableAt("lesson_credit_quotes", error?.code);
        for (const quote of data) quotes.set(quote.session_id, Number(quote.available_minutes));
      }

      return sessions.map(row => {
        const match = matchById.get(row.match_id);
        const partnerId = match && (match.user_a === actorId ? match.user_b : match.user_a);
        const partner = partnerId ? profileById.get(partnerId) : undefined;
        if (!partner) throw unavailableAt("partner_profile_missing");
        const mine = row.created_by === actorId;
        const start = new Date(row.scheduled_at).getTime();
        const creditSession = row.exchange_type !== "swap";
        const { learner_id, requester_completed, partner_completed, ...summary } = row;
        return {
          ...summary, partner, mine, can_accept: row.proposed_by !== actorId,
          learner_available_minutes: quotes.get(row.id) ?? null,
          learner_is_you: learner_id === actorId,
          your_completion: mine ? requester_completed : partner_completed,
          partner_completion: mine ? partner_completed : requester_completed,
          can_complete: creditSession
            ? ["confirmed", "reschedule_requested"].includes(row.status) && start + row.duration_minutes * 60_000 <= Date.now()
            : row.status === "confirmed" && start <= Date.now(),
        };
      });
    },

    async act(input: SessionAction) {
      const { data, error } = await client.rpc("act_on_skill_session", {
        p_action: input.action,
        p_match_id: input.action === "propose" ? input.match_id : null,
        p_session_id: input.action === "propose" ? null : input.session_id,
        p_scheduled_at: "scheduled_at" in input ? input.scheduled_at : null,
        p_duration_minutes: input.action === "propose" ? input.duration_minutes : null,
        p_notes: input.action === "propose" ? input.notes : null,
        ...(input.action === "propose" && input.exchange_type && input.exchange_type !== "swap" ? {
          p_exchange_type: input.exchange_type,
          p_skill_id: input.skill_id ?? null,
          p_return_skill_id: input.return_skill_id ?? null,
        } : {}),
      });
      if (error) {
        if (error.code === "PT409") throw new DiscoveryError(409, "INSUFFICIENT_CREDITS", error.message);
        if (error.code === "PT422") throw new DiscoveryError(422, "CREDIT_SESSION_TERMS", error.message);
        if (error.code === "P0001") throw new DiscoveryError(429, "RATE_LIMITED", "You’ve reached the current session action limit. Try again later.");
        if (error.code === "22023") throw new DiscoveryError(409, "SESSION_CONFLICT", "That session cannot make this change in its current state.");
        if (error.code === "P0002") throw new DiscoveryError(404, "NOT_FOUND", "Session or match not found.");
        if (error.code === "42501") throw new DiscoveryError(403, "FORBIDDEN", "This session action is not allowed.");
        throw unavailable();
      }
      if (!Array.isArray(data) || data.length !== 1) throw unavailable();
      const { id, match_id, status, scheduled_at, proposed_at, duration_minutes, notes, created_at, updated_at } = data[0];
      return { id, match_id, status, scheduled_at, proposed_at, duration_minutes, notes, created_at, updated_at };
    },
  };
}
