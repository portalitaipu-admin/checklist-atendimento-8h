import { timingSafeEqual } from "node:crypto";
import { getIdentity, requireIdentity } from "../../cursor/identity.js";

export type Viewer = {
  name: string;
  email: string;
  label: string;
  kind: "person" | "key";
};

function jsonError(status: number, error: string, extra: Record<string, unknown> = {}) {
  return Response.json(
    { error, ...extra },
    { status, headers: { "cache-control": "private, no-store" } },
  );
}

export function viewerFromIdentity(identity: {
  kind?: string;
  name?: string;
  email?: string;
}): Viewer {
  const kind = identity.kind === "key" ? "key" : "person";
  const name = (identity.name ?? "").trim();
  const email = (identity.email ?? "").trim();
  const label = name || email || (kind === "key" ? "Chave de API" : "Usuário");
  return { name, email, label, kind };
}

export async function requireViewer(request: Request): Promise<Viewer | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  return viewerFromIdentity(identity);
}

function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() ?? "";
}

function tokensMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}

export async function authorizeIngest(
  request: Request,
): Promise<{ actor: string } | Response> {
  const expected = process.env.INGEST_API_TOKEN?.trim() ?? "";
  const provided = bearerToken(request);
  if (expected !== "" && provided !== "" && tokensMatch(provided, expected)) {
    return { actor: "ingest" };
  }

  const identity = await getIdentity(request);
  if (identity.verified) {
    return { actor: viewerFromIdentity(identity).label };
  }

  if (provided !== "" && expected === "") {
    return jsonError(401, "unauthorized", { reason: "ingest_token_unset" });
  }
  return jsonError(401, "unauthorized", { reason: identity.verified ? "forbidden" : identity.reason });
}

export { jsonError };
