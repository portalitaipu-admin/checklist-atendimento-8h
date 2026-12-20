import { sql } from "./db";
import type {
  ChecklistItem,
  DailyReport,
  IngestPayload,
  ReportListEntry,
  ReportSummary,
  Sector,
} from "./types";

type ItemRow = {
  id: string;
  report_date: string | Date;
  protocol: string;
  title: string;
  city: string;
  sector: Sector;
  responsible: string;
  summary: string;
  done: boolean;
  done_at: string | Date | null;
  done_by: string | null;
  note: string;
  manual: boolean;
};

type ReportRow = {
  date: string | Date;
  updated_at: string | Date;
  summary_metro: string;
  summary_vendas: string;
  summary_volume24h: string;
  summary_ia: string;
};

function asDateString(value: string | Date): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function asIso(value: string | Date | null): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function mapItem(row: ItemRow): ChecklistItem {
  return {
    id: row.id,
    date: asDateString(row.report_date),
    protocol: row.protocol,
    title: row.title,
    city: row.city,
    sector: row.sector,
    responsible: row.responsible,
    summary: row.summary,
    done: Boolean(row.done),
    doneAt: asIso(row.done_at),
    doneBy: row.done_by,
    note: row.note ?? "",
    manual: Boolean(row.manual),
  };
}

function emptySummary(): ReportSummary {
  return { metro: "", vendas: "", volume24h: "", ia: "" };
}

const ITEM_COLUMNS = `id, report_date, protocol, title, city, sector, responsible, summary, done, done_at, done_by, note, manual`;

export async function listReports(): Promise<ReportListEntry[]> {
  const rows = await sql<{ date: string | Date; total: string | number; pending: string | number }>(
    `select r.date,
            count(i.id)::int as total,
            count(i.id) filter (where i.done = false)::int as pending
       from reports r
       left join items i on i.report_date = r.date
      group by r.date
      order by r.date desc`,
  );
  return rows.map((row) => ({
    date: asDateString(row.date),
    total: Number(row.total),
    pending: Number(row.pending),
  }));
}

export async function getDailyReport(date: string): Promise<DailyReport> {
  const reports = await sql<ReportRow>(
    `select date, updated_at, summary_metro, summary_vendas, summary_volume24h, summary_ia
       from reports
      where date = $1`,
    [date],
  );
  const items = await sql<ItemRow>(
    `select ${ITEM_COLUMNS}
       from items
      where report_date = $1
      order by done asc, sector asc, protocol asc`,
    [date],
  );
  const carryover = await sql<ItemRow>(
    `select ${ITEM_COLUMNS}
       from items
      where report_date < $1 and done = false
      order by report_date asc, sector asc, protocol asc`,
    [date],
  );
  const report = reports[0];
  return {
    date,
    updatedAt: report ? asIso(report.updated_at) : null,
    summary: report
      ? {
          metro: report.summary_metro,
          vendas: report.summary_vendas,
          volume24h: report.summary_volume24h,
          ia: report.summary_ia,
        }
      : emptySummary(),
    items: items.map(mapItem),
    carryoverPending: carryover.map(mapItem),
  };
}

export async function ingestDailyReport(payload: IngestPayload): Promise<DailyReport> {
  await sql(
    `insert into reports (date, updated_at, summary_metro, summary_vendas, summary_volume24h, summary_ia)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (date) do update set
       updated_at = excluded.updated_at,
       summary_metro = excluded.summary_metro,
       summary_vendas = excluded.summary_vendas,
       summary_volume24h = excluded.summary_volume24h,
       summary_ia = excluded.summary_ia`,
    [
      payload.date,
      payload.updatedAt,
      payload.summary.metro,
      payload.summary.vendas,
      payload.summary.volume24h,
      payload.summary.ia,
    ],
  );

  for (const item of payload.items) {
    await sql(
      `insert into items (report_date, protocol, title, city, sector, responsible, summary, manual)
       values ($1, $2, $3, $4, $5, $6, $7, false)
       on conflict (report_date, protocol) do update set
         title = excluded.title,
         city = excluded.city,
         sector = excluded.sector,
         responsible = excluded.responsible,
         summary = excluded.summary`,
      [payload.date, item.protocol, item.title, item.city, item.sector, item.responsible, item.summary],
    );
  }

  return getDailyReport(payload.date);
}

export async function ensureReport(date: string): Promise<void> {
  await sql(
    `insert into reports (date) values ($1)
     on conflict (date) do nothing`,
    [date],
  );
}

export async function createManualItem(input: {
  date: string;
  protocol: string;
  title: string;
  city: string;
  sector: Sector;
  responsible: string;
  summary: string;
}): Promise<ChecklistItem> {
  await ensureReport(input.date);
  const rows = await sql<ItemRow>(
    `insert into items (report_date, protocol, title, city, sector, responsible, summary, manual)
     values ($1, $2, $3, $4, $5, $6, $7, true)
     returning ${ITEM_COLUMNS}`,
    [input.date, input.protocol, input.title, input.city, input.sector, input.responsible, input.summary],
  );
  return mapItem(rows[0]);
}

export async function updateItem(
  id: string,
  patch: { done?: boolean; note?: string },
  actor: string,
): Promise<ChecklistItem | null> {
  const current = await sql<ItemRow>(`select ${ITEM_COLUMNS} from items where id = $1`, [id]);
  if (!current[0]) return null;

  const done = patch.done ?? current[0].done;
  const note = patch.note ?? current[0].note;
  let doneAt = current[0].done_at;
  let doneBy = current[0].done_by;

  if (patch.done === true && !current[0].done) {
    doneAt = new Date().toISOString();
    doneBy = actor;
  } else if (patch.done === false) {
    doneAt = null;
    doneBy = null;
  }

  const rows = await sql<ItemRow>(
    `update items
        set done = $2,
            done_at = $3,
            done_by = $4,
            note = $5
      where id = $1
      returning ${ITEM_COLUMNS}`,
    [id, done, doneAt, doneBy, note],
  );
  return rows[0] ? mapItem(rows[0]) : null;
}

export async function deleteManualItem(id: string): Promise<"deleted" | "missing" | "not_manual"> {
  const current = await sql<{ manual: boolean }>(`select manual from items where id = $1`, [id]);
  if (!current[0]) return "missing";
  if (!current[0].manual) return "not_manual";
  await sql(`delete from items where id = $1 and manual = true`, [id]);
  return "deleted";
}
