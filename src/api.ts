import { API_URL } from "./config";
import type { AuthUser, Screen, Slot, PlaybackConfig, NowPlayingReport } from "./types";

// Single auth token held in memory for the session; persisted separately.
let authToken: string | null = null;
export function setToken(token: string | null) {
  authToken = token;
}

// Called when the server refuses the saved login (expired, or the account was
// deactivated). Without this the app treated the refusal like no internet:
// it showed "Offline" and kept playing stale ads, uploading nothing, for good.
let onLoginRefused: (() => void) | null = null;
export function setOnLoginRefused(fn: (() => void) | null) {
  onLoginRefused = fn;
}

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * A TV on weak mobile data can otherwise leave a fetch hanging indefinitely,
 * stacking up pending requests behind the 30s heartbeat and refresh timers.
 */
const REQUEST_TIMEOUT_MS = 20_000;

async function request<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...opts,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(opts.headers ?? {}),
      },
    });
  } finally {
    clearTimeout(timeout);
  }

  if (res.status === 401 && authToken && path !== "/auth/login") onLoginRefused?.();

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      // non-JSON error body — keep generic message
    }
    throw new ApiError(res.status, msg);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// ── Auth ────────────────────────────────────────────────────────────────
export async function login(identifier: string, password: string): Promise<{ token: string; user: AuthUser }> {
  return request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  });
}

// ── Screens & slots ───────────────────────────────────────────────────────
export async function getMyScreens(runnerId: number): Promise<Screen[]> {
  return request(`/screens?runnerId=${runnerId}`);
}

export async function getSlots(screenId: number): Promise<Slot[]> {
  return request(`/slots?screenId=${screenId}`);
}

// Mirrors the web player's "Sync" button: marks the screen as recently
// synced (visible on the admin dashboard) and confirms it's reachable.
// The caller should follow this with getSlots() to pull the full playlist.
/** This screen's ad duration, slot count and broadcast hours. */
export async function getPlaybackConfig(screenId: number): Promise<PlaybackConfig> {
  return request<PlaybackConfig>(`/playback-config?screenId=${screenId}`);
}

export async function syncScreen(screenId: number): Promise<void> {
  await request(`/screens/${screenId}/sync`, { method: "POST" });
}

// ── Play logging ──────────────────────────────────────────────────────────
export async function recordPlay(payload: {
  screenId: number;
  adId: number;
  slotNumber: number;
  playedAt: string;
  durationSeconds: number;
}): Promise<void> {
  await request("/play-logs", { method: "POST", body: JSON.stringify(payload) });
}

// Flushes a backlog of plays queued while offline in a single request.
export async function recordPlaysBatch(plays: Array<{
  screenId: number;
  adId: number;
  slotNumber: number;
  playedAt: string;
  durationSeconds: number;
}>): Promise<{ inserted: number }> {
  return request("/play-logs/batch", { method: "POST", body: JSON.stringify({ plays }) });
}

// ── Single-session enforcement (mirrors the web player) ────────────────────
export async function startSession(screenId: number): Promise<{ sessionToken: string }> {
  return request("/runner-sessions/start", {
    method: "POST",
    body: JSON.stringify({ screenId }),
  });
}

export async function heartbeat(
  screenId: number,
  sessionToken: string,
  nowPlaying?: NowPlayingReport,
): Promise<{ valid: boolean }> {
  return request("/runner-sessions/heartbeat", {
    method: "POST",
    body: JSON.stringify({ screenId, sessionToken, nowPlaying }),
  });
}

export async function endSession(): Promise<void> {
  await request("/runner-sessions", { method: "DELETE" });
}

export { ApiError };
