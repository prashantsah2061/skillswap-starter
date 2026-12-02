# Video calls

SkillSwap uses LiveKit for calls. The browser receives a short lived participant token from the backend only after the signed-in user is verified as a member of a confirmed session. `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` stay on the backend; never prefix them with `NEXT_PUBLIC_` or add them to the frontend environment.

## Configure

1. Create a LiveKit project and copy its WebSocket URL, API key, and API secret.
2. Set `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` in the backend service environment. The URL must use `wss://`.
3. Restart or redeploy the backend. Keep the same-origin frontend/backend API proxy configured as described in [the discovery API guide](DISCOVERY-API.md).
4. Confirm a proposed session, then open its session details and choose **Join**. In a conversation, **Start video call** appears when that match has a confirmed session; otherwise use **Plan a session** first.

The call page checks for a secure browser context and camera/microphone support before asking for device permissions. Missing LiveKit settings produce a clear setup message; backend credentials are never returned to the browser.

## Call states supported today

The UI shows connecting/reconnecting, connected, and waiting for the other participant. Leaving disconnects the local participant and returns to Sessions. The current backend does not persist call invitations or per-call outcomes, so it cannot reliably show ringing, declined, or ended states to the other person. Session cancellation is the existing way to decline a planned meeting.
