import { requireViewer } from "@/lib/auth";
import { json, readJson } from "@/lib/http";
import { deleteManualItem, updateItem } from "@/lib/reports";
import { isUuid, parsePatch } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  if (!isUuid(id)) return json({ error: "id inválido" }, 400);
  try {
    const patch = parsePatch(await readJson(request));
    const item = await updateItem(id, patch, viewer.label);
    if (!item) return json({ error: "item não encontrado" }, 404);
    return json({ item });
  } catch (error) {
    const message = error instanceof Error ? error.message : "falha ao atualizar item";
    return json({ error: message }, 400);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  if (!isUuid(id)) return json({ error: "id inválido" }, 400);
  const result = await deleteManualItem(id);
  if (result === "missing") return json({ error: "item não encontrado" }, 404);
  if (result === "not_manual") return json({ error: "somente itens manuais podem ser removidos" }, 403);
  return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
}
