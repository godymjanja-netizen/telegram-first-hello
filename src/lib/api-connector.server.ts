// Server-only reusable API connector. Never import from client code.
// One generic connector drives every configured provider + endpoint, so new
// endpoints are added from the dashboard without touching bot code.

export type ApiAuthType = "none" | "header" | "bearer" | "query";

export interface ApiProviderConfig {
  id: string;
  name: string;
  base_url: string;
  auth_type: string;
  auth_header_name: string | null;
  auth_query_param: string | null;
  secret_value: string | null;
  enabled: boolean;
}

export interface ApiEndpointConfig {
  id: string;
  provider_id: string;
  name: string;
  command_name: string;
  path: string;
  method: string;
  description: string;
  param_names: string;
  cost_per_request: number | string | null;
  requires_membership: boolean;
  enabled: boolean;
}

const COMMAND_RE = /^[a-z][a-z0-9_]{0,31}$/;

export function parseParamNames(raw: string | null | undefined): string[] {
  return String(raw ?? "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function validateProvider(p: Partial<ApiProviderConfig>): string[] {
  const errors: string[] = [];
  if (!p.name?.trim()) errors.push("Provider name is required");
  let url: URL | null = null;
  try {
    url = new URL(String(p.base_url ?? ""));
  } catch {
    /* handled below */
  }
  if (!url || !/^https?:$/.test(url.protocol)) {
    errors.push("Base URL must be a valid http(s) URL, e.g. https://api.provider.com");
  }
  const auth = p.auth_type ?? "none";
  if (!["none", "header", "bearer", "query"].includes(auth)) {
    errors.push("Auth type must be none, header, bearer or query");
  }
  if (auth === "header" && !p.auth_header_name?.trim()) {
    errors.push("Header name is required for header auth");
  }
  if (auth === "query" && !p.auth_query_param?.trim()) {
    errors.push("Query parameter name is required for query auth");
  }
  if (auth !== "none" && !p.secret_value?.trim()) {
    errors.push("A secret/key value is required for this auth type");
  }
  return errors;
}

export function validateEndpoint(e: Partial<ApiEndpointConfig>): string[] {
  const errors: string[] = [];
  if (!e.name?.trim()) errors.push("Endpoint name is required");
  if (!e.command_name || !COMMAND_RE.test(e.command_name)) {
    errors.push("Command must be lowercase letters/numbers/underscore, max 32 chars (e.g. binlookup)");
  }
  const path = String(e.path ?? "");
  if (!path.startsWith("/") || path.includes(" ")) {
    errors.push("Path must start with / and contain no spaces, e.g. /v1/bin/{bin}");
  }
  if (!["GET", "POST"].includes(String(e.method ?? "").toUpperCase())) {
    errors.push("Method must be GET or POST");
  }
  if (e.cost_per_request != null && (Number(e.cost_per_request) < 0 || Number.isNaN(Number(e.cost_per_request)))) {
    errors.push("Cost per request must be 0 or a positive number");
  }
  return errors;
}

export interface ApiCallResult {
  ok: boolean;
  status: number;
  data: unknown;
  text: string;
  durationMs: number;
  error?: string;
}

// Build and execute one provider request from an endpoint config + user params.
export async function callApiEndpoint(
  endpoint: ApiEndpointConfig,
  provider: ApiProviderConfig,
  params: Record<string, string>,
): Promise<ApiCallResult> {
  const method = String(endpoint.method ?? "GET").toUpperCase();
  const started = Date.now();
  const paramNames = parseParamNames(endpoint.param_names);

  // Path placeholders: /v1/bin/{bin} → substituted from params.
  let path = endpoint.path;
  const used = new Set<string>();
  path = path.replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, name: string) => {
    used.add(name);
    return encodeURIComponent(params[name] ?? "");
  });

  const query = new URLSearchParams();
  const body: Record<string, string> = {};
  for (const name of paramNames) {
    if (used.has(name)) continue;
    const value = params[name] ?? "";
    if (method === "GET") query.set(name, value);
    else body[name] = value;
  }

  const auth = provider.auth_type ?? "none";
  const secret = provider.secret_value ?? "";
  if (auth === "query" && provider.auth_query_param) query.set(provider.auth_query_param, secret);

  const qs = query.toString();
  const url = `${provider.base_url.replace(/\/+$/, "")}${path}${qs ? `?${qs}` : ""}`;

  const headers: Record<string, string> = {};
  if (method === "POST") headers["Content-Type"] = "application/json";
  if (auth === "header" && provider.auth_header_name) headers[provider.auth_header_name] = secret;
  if (auth === "bearer") headers["Authorization"] = `Bearer ${secret}`;

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: method === "POST" ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    return {
      ok: res.ok,
      status: res.status,
      data,
      text,
      durationMs: Date.now() - started,
      error: res.ok ? undefined : `Provider returned HTTP ${res.status}`,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      data: null,
      text: "",
      durationMs: Date.now() - started,
      error: err?.name === "TimeoutError" ? "Provider timed out after 20s" : String(err?.message ?? err),
    };
  }
}

// Render a provider response as a compact Telegram HTML block.
export function formatApiResponse(result: ApiCallResult): string {
  let body: string;
  if (result.data !== null && result.data !== undefined) {
    body = JSON.stringify(result.data, null, 2);
  } else {
    body = result.text || "(empty response)";
  }
  body = body.length > 2800 ? `${body.slice(0, 2799)}…` : body;
  return `<pre>${escapeHtml(body)}</pre>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
