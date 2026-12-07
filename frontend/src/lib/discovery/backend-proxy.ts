import "server-only";
import { appOrigin } from "@/lib/auth/origin";

const privateHeaders = { "Cache-Control": "private, no-store", "Content-Type": "application/json" };
const coldStartDelays = [1_000, 2_000, 4_000, 8_000, 12_000, 15_000, 15_000];
function failure(status: number, code: string, message: string, headers: HeadersInit = privateHeaders) {
  return Response.json({ error: { code, message } }, { status, headers });
}

function canRetry(method: string, path: string) {
  // GET is safe to repeat. Saving a public profile replaces the same user's
  // fields, so repeating it after an ambiguous transport failure cannot add a
  // second profile or duplicate an action. Do not retry messages or other POSTs.
  return method === "GET" || (method === "PATCH" && path === "/api/profiles/me");
}

function isRetryableUnavailableResponse(response: Response) {
  const renderRouting = response.headers.get("x-render-routing");
  if (renderRouting === "no-server" || renderRouting === "hibernate-rate-limited") return true;
  const contentType = response.headers.get("content-type") || "";
  return [429, 502, 503, 504].includes(response.status) && !contentType.toLowerCase().includes("json");
}

function retryDelay(response: Response, attempt: number) {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const dateDelay = Date.parse(retryAfter) - Date.now();
    const delay = Number.isFinite(seconds) ? seconds * 1_000 : dateDelay;
    if (Number.isFinite(delay) && delay >= 0) return delay + Math.floor(Math.random() * 500);
  }
  const base = coldStartDelays[Math.min(attempt - 1, coldStartDelays.length - 1)];
  return base + Math.floor(Math.random() * 500);
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function upstreamFailure(path: string, stage: string, details: Record<string, string | number | null> = {}, headers: HeadersInit = privateHeaders) {
  // Route paths and provider status metadata are useful for diagnosis. Never
  // include cookies, request bodies, upstream URLs, or raw provider messages.
  console.error("[backend-proxy] request failed", { path, stage, ...details });
  return failure(503, "DISCOVERY_UNAVAILABLE", "The service is temporarily unavailable.", headers);
}

// Called only with a fixed path from a Route Handler, never a user-selected URL.
export async function backendProxy(request: Request, path: "/api/discover" | "/api/profiles/me" | "/api/skills" | "/api/user-skills" | "/api/swipes" | "/api/matches" | "/api/sessions" | "/api/credits" | "/api/blocks" | "/api/reports" | "/api/notifications" | `/api/matches/${string}/messages` | `/api/sessions/${string}/call-token`) {
  try {
    const configured = process.env.SKILLSWAP_BACKEND_URL;
    if (!configured) return upstreamFailure(path, "missing_backend_url");
    let base: URL;
    try { base = new URL(configured); }
    catch { return upstreamFailure(path, "invalid_backend_url"); }
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
    if (base.origin !== configured || (base.protocol !== "https:" && !(base.protocol === "http:" && loopback))) {
      return upstreamFailure(path, "backend_url_rejected");
    }
    const mutation = request.method !== "GET";
    if (mutation && request.headers.get("origin") !== await appOrigin()) {
      return failure(403, "FORBIDDEN", "Invalid request origin.");
    }
    const destination = new URL(path, base);
    destination.search = new URL(request.url).search;
    const headers = new Headers();
    headers.set("cookie", request.headers.get("cookie") || "");
    if (mutation) {
      headers.set("origin", request.headers.get("origin")!);
      headers.set("content-type", request.headers.get("content-type") || "");
    }
    // Limit the body before forwarding, including chunked requests.
    let body: Uint8Array | undefined;
    if (mutation) {
      const reader = request.body?.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      if (!reader) return failure(400, "VALIDATION_ERROR", "Send a JSON request.");
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 8192) { await reader.cancel(); return failure(413, "REQUEST_TOO_LARGE", "Request is too large."); }
        chunks.push(value);
      }
      body = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    }
    // Render free services can take about a minute to start after idle. Keep
    // the original browser request bounded, but retry Render's no-server
    // response and transient transport failures while that start completes.
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(85_000)]);
    const retrySafe = canRetry(request.method, path);
    let upstream: Response | null = null;
    let attempts = 0;
    for (;;) {
      attempts++;
      try {
        upstream = await fetch(destination, {
          method: request.method, headers, body: body as BodyInit | undefined,
          cache: "no-store", redirect: "manual", signal,
        });
      } catch (error) {
        if (!retrySafe || attempts > coldStartDelays.length || signal.aborted) throw error;
        await wait(coldStartDelays[attempts - 1], signal);
        continue;
      }
      if (!retrySafe || !isRetryableUnavailableResponse(upstream) || attempts > coldStartDelays.length) break;
      await upstream.body?.cancel().catch(() => {});
      await wait(retryDelay(upstream, attempts), signal);
    }
    if (!upstream) return upstreamFailure(path, "upstream_no_response", { attempts });
    const responseHeaders = new Headers(privateHeaders);
    // Every cookie is a separate header, including deletion and chunk cookies.
    // Scope backend cookies to the frontend host; security/session attributes
    // are set consistently by both backend refresh helpers.
    for (const cookie of upstream.headers.getSetCookie()) {
      responseHeaders.append("set-cookie", cookie.replace(/;\s*Domain=[^;]*/gi, ""));
    }
    if (upstream.status >= 300 && upstream.status < 400) {
      console.error("[backend-proxy] request failed", { path, stage: "upstream_redirect", status: upstream.status });
      return failure(503, "DISCOVERY_UNAVAILABLE", "The service is temporarily unavailable.", responseHeaders);
    }
    // Do not pass HTML errors, arbitrary headers, or redirects to the browser.
    let result: unknown;
    try { result = await upstream.json(); }
    catch {
      console.error("[backend-proxy] request failed", {
        path, stage: "upstream_non_json", status: upstream.status,
        content_type: upstream.headers.get("content-type"),
        render_routing: upstream.headers.get("x-render-routing"), attempts,
      });
      return failure(503, "DISCOVERY_UNAVAILABLE", "The service is temporarily unavailable.", responseHeaders);
    }
    return Response.json(result, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    const cause = error instanceof Error && "cause" in error && error.cause instanceof Error ? error.cause : null;
    return upstreamFailure(path, "upstream_fetch", {
      error_name: error instanceof Error ? error.name : "UnknownError",
      cause_code: cause && "code" in cause && typeof cause.code === "string" ? cause.code : null,
    });
  }
}
