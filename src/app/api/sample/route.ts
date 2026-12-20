import { requireViewer } from "@/lib/auth";
import { json } from "@/lib/http";
import { ingestDailyReport } from "@/lib/reports";
import { fictitiousSample } from "@/lib/sample";
import { isDate } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => ({}))) as { date?: string };
  const date = typeof body.date === "string" && isDate(body.date) ? body.date : new Date().toISOString().slice(0, 10);
  const report = await ingestDailyReport(fictitiousSample(date));
  return json({ ok: true, date: report.date, items: report.items.length, sample: true });
}
