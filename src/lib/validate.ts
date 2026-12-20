import { SECTORS, type IngestItem, type IngestPayload, type ReportSummary, type Sector } from "./types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_TEXT = 4000;
const MAX_ITEMS = 500;

export function isDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function asText(value: unknown, field: string, required = false): string {
  if (value == null) {
    if (required) throw new Error(`${field} é obrigatório`);
    return "";
  }
  if (typeof value !== "string") throw new Error(`${field} deve ser texto`);
  const text = value.trim();
  if (required && text === "") throw new Error(`${field} é obrigatório`);
  if (text.length > MAX_TEXT) throw new Error(`${field} é longo demais`);
  return text;
}

function asSector(value: unknown): Sector {
  const sector = asText(value, "sector", true);
  if (!SECTORS.includes(sector as Sector)) {
    throw new Error("sector deve ser Comercial, Financeiro, Suporte ou IA");
  }
  return sector as Sector;
}

function asSummary(value: unknown): ReportSummary {
  if (value == null || typeof value !== "object") {
    return { metro: "", vendas: "", volume24h: "", ia: "" };
  }
  const summary = value as Record<string, unknown>;
  return {
    metro: asText(summary.metro, "summary.metro"),
    vendas: asText(summary.vendas, "summary.vendas"),
    volume24h: asText(summary.volume24h, "summary.volume24h"),
    ia: asText(summary.ia, "summary.ia"),
  };
}

function asIngestItem(value: unknown, index: number): IngestItem {
  if (value == null || typeof value !== "object") {
    throw new Error(`items[${index}] inválido`);
  }
  const item = value as Record<string, unknown>;
  return {
    protocol: asText(item.protocol, `items[${index}].protocol`, true),
    title: asText(item.title, `items[${index}].title`, true),
    city: asText(item.city, `items[${index}].city`),
    sector: asSector(item.sector),
    responsible: asText(item.responsible, `items[${index}].responsible`),
    summary: asText(item.summary, `items[${index}].summary`),
  };
}

export function parseIngestPayload(body: unknown): IngestPayload {
  if (body == null || typeof body !== "object") {
    throw new Error("JSON inválido");
  }
  const payload = body as Record<string, unknown>;
  const date = asText(payload.date, "date", true);
  if (!isDate(date)) throw new Error("date deve estar no formato AAAA-MM-DD");
  const updatedAtRaw = asText(payload.updatedAt, "updatedAt") || new Date().toISOString();
  const updatedAtDate = new Date(updatedAtRaw);
  if (Number.isNaN(updatedAtDate.getTime())) throw new Error("updatedAt inválido");
  if (!Array.isArray(payload.items)) throw new Error("items deve ser uma lista");
  if (payload.items.length > MAX_ITEMS) throw new Error("items excede o limite de 500");
  const items = payload.items.map((item, index) => asIngestItem(item, index));
  const protocols = new Set<string>();
  for (const item of items) {
    if (protocols.has(item.protocol)) throw new Error(`protocolo duplicado: ${item.protocol}`);
    protocols.add(item.protocol);
  }
  return {
    date,
    updatedAt: updatedAtDate.toISOString(),
    summary: asSummary(payload.summary),
    items,
  };
}

export function parseManualItem(body: unknown): {
  date: string;
  protocol: string;
  title: string;
  city: string;
  sector: Sector;
  responsible: string;
  summary: string;
} {
  if (body == null || typeof body !== "object") throw new Error("JSON inválido");
  const payload = body as Record<string, unknown>;
  const date = asText(payload.date, "date", true);
  if (!isDate(date)) throw new Error("date deve estar no formato AAAA-MM-DD");
  const protocol = asText(payload.protocol, "protocol") || `MAN-${Date.now().toString(36).toUpperCase()}`;
  return {
    date,
    protocol,
    title: asText(payload.title, "title", true),
    city: asText(payload.city, "city"),
    sector: asSector(payload.sector),
    responsible: asText(payload.responsible, "responsible"),
    summary: asText(payload.summary, "summary"),
  };
}

export function parsePatch(body: unknown): { done?: boolean; note?: string } {
  if (body == null || typeof body !== "object") throw new Error("JSON inválido");
  const payload = body as Record<string, unknown>;
  const patch: { done?: boolean; note?: string } = {};
  if ("done" in payload) {
    if (typeof payload.done !== "boolean") throw new Error("done deve ser verdadeiro ou falso");
    patch.done = payload.done;
  }
  if ("note" in payload) {
    patch.note = asText(payload.note, "note");
  }
  if (patch.done === undefined && patch.note === undefined) {
    throw new Error("informe done ou note");
  }
  return patch;
}
