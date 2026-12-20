import { authorizeIngest } from "@/lib/auth";
import { json, readJson } from "@/lib/http";
import { ingestDailyReport } from "@/lib/reports";
import { parseIngestPayload } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await authorizeIngest(request);
  if (auth instanceof Response) return auth;
  try {
    const payload = parseIngestPayload(await readJson(request));
    const report = await ingestDailyReport(payload);
    return json({
      ok: true,
      date: report.date,
      items: report.items.length,
      actor: auth.actor,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "falha ao importar";
    return json({ error: message }, 400);
  }
}
