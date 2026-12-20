import { requireViewer } from "@/lib/auth";
import { json, readJson } from "@/lib/http";
import { createManualItem } from "@/lib/reports";
import { parseManualItem } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const input = parseManualItem(await readJson(request));
    const item = await createManualItem(input);
    return json({ item }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "falha ao criar item";
    const status = message.includes("duplicate") || message.includes("unique") ? 409 : 400;
    return json({ error: status === 409 ? "já existe um item com este protocolo nesta data" : message }, status);
  }
}
