import { requireViewer } from "@/lib/auth";
import { json } from "@/lib/http";
import { getDailyReport } from "@/lib/reports";
import { isDate } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ date: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { date } = await context.params;
  if (!isDate(date)) return json({ error: "data inválida" }, 400);
  const report = await getDailyReport(date);
  return json(report);
}
