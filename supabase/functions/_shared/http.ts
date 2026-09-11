/**
 * Helpers shared by the Edge Functions: CORS, JSON errors, and the caller's
 * identity from the Supabase JWT the gateway has already verified.
 */

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

export const preflight = (req: Request): Response | null =>
  req.method === "OPTIONS" ? new Response(null, { status: 204, headers: CORS_HEADERS }) : null;

export const jsonError = (status: number, message: string): Response =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });

export interface Caller {
  id: string;
  email: string;
}

/**
 * The caller from the bearer token: user id (`sub`) and email. The gateway
 * rejects requests without a valid JWT before the function runs, so this
 * only decodes.
 */
export const callerFrom = (req: Request): Caller | null => {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (typeof payload.sub !== "string") return null;
    return { id: payload.sub, email: String(payload.email ?? "").toLowerCase() };
  } catch {
    return null;
  }
};

/**
 * Optional allow-list: when ALLOWED_EMAILS is set (comma-separated), only
 * those accounts are served, whatever the sign-up settings say. This is how a
 * personal deployment keeps its keys to one person.
 */
export const isAllowed = (caller: Caller): boolean => {
  const raw = Deno.env.get("ALLOWED_EMAILS")?.trim();
  if (!raw) return true;
  const allowed = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(caller.email);
};

export const env = (name: string): string => {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`missing env ${name}`);
  return v;
};
