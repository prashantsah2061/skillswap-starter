import "server-only";
import { TrackSource } from "@livekit/protocol";
import { AccessToken } from "livekit-server-sdk";
import { DiscoveryError } from "../lib/discovery/errors";

const tokenLifetime = "5m";

function videoUnavailable() {
  return new DiscoveryError(503, "VIDEO_UNAVAILABLE", "Video calling is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET on the backend service.");
}

function liveKitServerUrl() {
  const configured = process.env.LIVEKIT_URL;
  if (!configured) throw videoUnavailable();
  try {
    const url = new URL(configured);
    if (url.protocol !== "wss:" || !url.hostname || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      throw videoUnavailable();
    }
    return url.toString().replace(/\/$/, "");
  } catch {
    throw videoUnavailable();
  }
}

export async function createSessionCallCredentials(sessionId: string, participantId: string) {
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const serverUrl = liveKitServerUrl();
  if (!apiKey || !apiSecret) throw videoUnavailable();

  // UUIDs are opaque, unique per scheduled session, and contain no user data.
  const room = `skillswap-session-${sessionId}`;
  const token = new AccessToken(apiKey, apiSecret, { identity: participantId, ttl: tokenLifetime });
  token.addGrant({
    room,
    roomJoin: true,
    canPublish: true,
    canPublishSources: [
      TrackSource.CAMERA,
      TrackSource.MICROPHONE,
      TrackSource.SCREEN_SHARE,
      TrackSource.SCREEN_SHARE_AUDIO,
    ],
    canPublishData: false,
    canSubscribe: true,
  });

  return { serverUrl, participantToken: await token.toJwt() };
}
