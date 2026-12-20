export const SECTORS = ["Comercial", "Financeiro", "Suporte", "IA"] as const;
export type Sector = (typeof SECTORS)[number];

export type ReportSummary = {
  metro: string;
  vendas: string;
  volume24h: string;
  ia: string;
};

export type ChecklistItem = {
  id: string;
  date: string;
  protocol: string;
  title: string;
  city: string;
  sector: Sector;
  responsible: string;
  summary: string;
  done: boolean;
  doneAt: string | null;
  doneBy: string | null;
  note: string;
  manual: boolean;
};

export type ReportListEntry = {
  date: string;
  total: number;
  pending: number;
};

export type DailyReport = {
  date: string;
  updatedAt: string | null;
  summary: ReportSummary;
  items: ChecklistItem[];
  carryoverPending: ChecklistItem[];
};

export type IngestItem = {
  protocol: string;
  title: string;
  city: string;
  sector: Sector;
  responsible: string;
  summary: string;
};

export type IngestPayload = {
  date: string;
  updatedAt: string;
  summary: ReportSummary;
  items: IngestItem[];
};
