"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChecklistItem, DailyReport, ReportListEntry, Sector } from "@/lib/types";
import { SECTORS } from "@/lib/types";

type StatusFilter = "pending" | "all" | "done";
type SectorTab = "Todos" | Sector;

const emptyReport = (date: string): DailyReport => ({
  date,
  updatedAt: null,
  summary: { metro: "", vendas: "", volume24h: "", ia: "" },
  items: [],
  carryoverPending: [],
});

const KEPT_KEY = "checklist-kept-carryover";

function readKeptCarryover(selected: string): ChecklistItem[] {
  try {
    const raw = sessionStorage.getItem(KEPT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChecklistItem[];
    return parsed.filter((item) => item.date < selected && item.done);
  } catch {
    return [];
  }
}

function writeKeptCarryover(items: ChecklistItem[]) {
  sessionStorage.setItem(KEPT_KEY, JSON.stringify(items));
}

function todaySaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatWhen(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

function formatDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (response.status === 204) return undefined as T;
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Não foi possível concluir a ação.");
  return data;
}

export function ChecklistApp() {
  const [viewer, setViewer] = useState("…");
  const [date, setDate] = useState(todaySaoPaulo);
  const [reports, setReports] = useState<ReportListEntry[]>([]);
  const [report, setReport] = useState<DailyReport>(emptyReport(todaySaoPaulo()));
  const [sector, setSector] = useState<SectorTab>("Todos");
  const [status, setStatus] = useState<StatusFilter>("pending");
  const [query, setQuery] = useState("");
  const [summaryOpen, setSummaryOpen] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState("");
  const [keptCarryover, setKeptCarryover] = useState<ChecklistItem[]>([]);

  const load = useCallback(async (selected: string) => {
    const [me, list, daily] = await Promise.all([
      api<{ label: string }>("/api/me"),
      api<{ reports: ReportListEntry[] }>("/api/reports"),
      api<DailyReport>(`/api/reports/${selected}`),
    ]);
    setViewer(me.label);
    setReports(list.reports);
    setReport(daily);
    const stored = readKeptCarryover(selected);
    setKeptCarryover((current) => {
      const merged = new Map<string, ChecklistItem>();
      for (const item of [...stored, ...current]) {
        if (item.date < selected && item.done && !daily.carryoverPending.some((pending) => pending.id === item.id)) {
          merged.set(item.id, item);
        }
      }
      const next = [...merged.values()];
      writeKeptCarryover(next);
      return next;
    });
  }, []);

  useEffect(() => {
    load(date).catch((err: unknown) => setError(err instanceof Error ? err.message : "Falha ao carregar"));
  }, [date, load]);

  const visibleItems = useMemo(() => {
    const carryMap = new Map<string, ChecklistItem>();
    for (const item of [...keptCarryover, ...report.carryoverPending]) carryMap.set(item.id, item);
    const carry = [...carryMap.values()].map((item) => ({ ...item, carryover: true }));
    const current = report.items.map((item) => ({ ...item, carryover: false }));
    const merged = [...carry, ...current];
    const needle = query.trim().toLowerCase();
    return merged.filter((item) => {
      if (sector !== "Todos" && item.sector !== sector) return false;
      if (status === "pending" && item.done) return false;
      if (status === "done" && !item.done) return false;
      if (!needle) return true;
      return [item.protocol, item.title, item.city].some((value) => value.toLowerCase().includes(needle));
    });
  }, [keptCarryover, query, report, sector, status]);

  const pendingBySector = useMemo(() => {
    const counts: Record<SectorTab, number> = {
      Todos: 0,
      Comercial: 0,
      Financeiro: 0,
      Suporte: 0,
      IA: 0,
    };
    for (const item of [...report.carryoverPending, ...report.items]) {
      if (item.done) continue;
      counts.Todos += 1;
      counts[item.sector] += 1;
    }
    return counts;
  }, [report]);

  const doneCount = report.items.filter((item) => item.done).length;
  const totalCount = report.items.length;
  const progress = totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);

  function replaceItem(updated: ChecklistItem) {
    setReport((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === updated.id ? updated : item)),
      carryoverPending: updated.done
        ? current.carryoverPending.filter((item) => item.id !== updated.id)
        : current.carryoverPending.some((item) => item.id === updated.id)
          ? current.carryoverPending.map((item) => (item.id === updated.id ? updated : item))
          : updated.date < current.date
            ? [...current.carryoverPending, updated]
            : current.carryoverPending,
    }));
    if (updated.date < date) {
      setKeptCarryover((current) => {
        const others = current.filter((item) => item.id !== updated.id);
        const next = updated.done ? [...others, updated] : others;
        writeKeptCarryover(next);
        return next;
      });
    }
  }

  async function toggleItem(item: ChecklistItem) {
    const optimistic = {
      ...item,
      done: !item.done,
      doneAt: !item.done ? new Date().toISOString() : null,
      doneBy: !item.done ? viewer : null,
    };
    replaceItem(optimistic);
    try {
      const result = await api<{ item: ChecklistItem }>(`/api/items/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ done: optimistic.done }),
      });
      replaceItem(result.item);
      const list = await api<{ reports: ReportListEntry[] }>("/api/reports");
      setReports(list.reports);
    } catch (err) {
      replaceItem(item);
      setError(err instanceof Error ? err.message : "Falha ao marcar o item");
    }
  }

  async function saveNote(item: ChecklistItem, note: string) {
    try {
      const result = await api<{ item: ChecklistItem }>(`/api/items/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ note }),
      });
      replaceItem(result.item);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar a observação");
    }
  }

  async function copyProtocol(protocol: string) {
    await navigator.clipboard.writeText(protocol);
    setCopied(protocol);
    window.setTimeout(() => setCopied((current) => (current === protocol ? "" : current)), 1600);
  }

  async function removeItem(item: ChecklistItem) {
    if (!item.manual) return;
    await api(`/api/items/${item.id}`, { method: "DELETE" });
    await load(date);
  }

  async function loadSample() {
    setBusy(true);
    setError("");
    try {
      await api("/api/sample", { method: "POST", body: JSON.stringify({ date }) });
      await load(date);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar o exemplo");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <h1>Checklist Diário — Portal Itaipu (Resumo das 8h)</h1>
          <p>Olá, {viewer}. Acompanhe o plantão e marque o que já foi resolvido.</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={() => setShowNew(true)}>+ Novo item</button>
          <button className="btn" onClick={() => setShowImport(true)}>Importar JSON</button>
        </div>
      </header>

      {error ? <p className="error">{error}</p> : null}

      <section className="panel">
        <div className="toolbar">
          <div className="field">
            <label htmlFor="date">Data do relatório</label>
            <input id="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </div>
          <div className="progress-wrap">
            <div className="progress-meta">
              <span>{doneCount} de {totalCount} feitos</span>
              <span className="muted">{reports.find((entry) => entry.date === date)?.pending ?? 0} pendentes neste dia</span>
            </div>
            <div className="bar" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
          </div>
        </div>
      </section>

      {report.carryoverPending.length > 0 ? (
        <div className="alert">
          <span>
            Há {report.carryoverPending.length} pendência{report.carryoverPending.length === 1 ? "" : "s"} de dias anteriores.
          </span>
          <button className="btn btn-small" onClick={() => { setStatus("pending"); setSector("Todos"); }}>
            Ver pendências
          </button>
        </div>
      ) : null}

      <section className="panel">
        <button className="btn btn-ghost" onClick={() => setSummaryOpen((open) => !open)}>
          {summaryOpen ? "Ocultar" : "Mostrar"} Resumo das 8h
        </button>
        {summaryOpen ? (
          <div className="summary-grid" style={{ marginTop: 12 }}>
            <article className="summary-card"><h3>Plantão Metro</h3><p>{report.summary.metro || "Sem resumo para este bloco."}</p></article>
            <article className="summary-card"><h3>Vendas em andamento</h3><p>{report.summary.vendas || "Sem resumo para este bloco."}</p></article>
            <article className="summary-card"><h3>Volume 24h</h3><p>{report.summary.volume24h || "Sem resumo para este bloco."}</p></article>
            <article className="summary-card"><h3>IA</h3><p>{report.summary.ia || "Sem resumo para este bloco."}</p></article>
          </div>
        ) : null}
      </section>

      <section className="panel">
        <div className="tabs">
          {(["Todos", ...SECTORS] as SectorTab[]).map((tab) => (
            <button key={tab} className={`tab ${sector === tab ? "active" : ""}`} onClick={() => setSector(tab)}>
              {tab} ({pendingBySector[tab]})
            </button>
          ))}
        </div>
        <div className="filters">
          {([
            ["pending", "Pendentes"],
            ["all", "Todos"],
            ["done", "Feitos"],
          ] as const).map(([value, label]) => (
            <button key={value} className={`chip ${status === value ? "active" : ""}`} onClick={() => setStatus(value)}>
              {label}
            </button>
          ))}
          <input
            className="search"
            style={{ flex: 1, minWidth: 180 }}
            placeholder="Buscar protocolo, nome ou cidade"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        {visibleItems.length === 0 ? (
          <div className="empty">
            Nenhum item neste filtro.
            {totalCount === 0 ? (
              <div style={{ marginTop: 10 }}>
                <button className="btn btn-small" disabled={busy} onClick={loadSample}>
                  Carregar dados de exemplo fictícios
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          visibleItems.map((item) => (
            <article className="item" key={item.id}>
              <button
                className={`check ${item.done ? "on" : ""}`}
                aria-pressed={item.done}
                aria-label={item.done ? "Desmarcar item" : "Marcar item como feito"}
                onClick={() => toggleItem(item)}
              >
                {item.done ? "✓" : ""}
              </button>
              <div>
                <div className="item-head">
                  <span className="protocol">{item.protocol}</span>
                  <button className="btn btn-small" onClick={() => copyProtocol(item.protocol)}>
                    {copied === item.protocol ? "Copiado" : "Copiar"}
                  </button>
                  <span className="badge">{item.sector}</span>
                  {item.carryover ? <span className="badge carry">Pendente de {formatDate(item.date)}</span> : null}
                </div>
                <h2 className={`title ${item.done ? "done" : ""}`}>{item.title}</h2>
                <div className="meta">
                  {[item.city, item.responsible].filter(Boolean).join(" · ") || "Sem cidade ou responsável"}
                </div>
                {item.summary ? <p className="meta">{item.summary}</p> : null}
                {item.done ? (
                  <div className="done-meta">
                    Feito por {item.doneBy || "usuário"} em {formatWhen(item.doneAt)}
                  </div>
                ) : null}
                <div className="item-actions">
                  <button
                    className="btn btn-small"
                    onClick={() => setOpenNotes((current) => ({ ...current, [item.id]: !current[item.id] }))}
                  >
                    Observação rápida
                  </button>
                  {item.manual ? (
                    <button className="btn btn-small" onClick={() => removeItem(item)}>Remover</button>
                  ) : null}
                </div>
                {openNotes[item.id] || item.note ? (
                  <div className="note-box">
                    <textarea
                      defaultValue={item.note}
                      placeholder="Anote um detalhe rápido"
                      onBlur={(event) => {
                        if (event.target.value !== item.note) saveNote(item, event.target.value);
                      }}
                    />
                  </div>
                ) : null}
              </div>
            </article>
          ))
        )}
      </section>

      {showNew ? (
        <NewItemModal
          date={date}
          onClose={() => setShowNew(false)}
          onCreated={async () => {
            setShowNew(false);
            await load(date);
          }}
        />
      ) : null}
      {showImport ? (
        <ImportModal
          onClose={() => setShowImport(false)}
          onImported={async (importedDate) => {
            setShowImport(false);
            setDate(importedDate);
            await load(importedDate);
          }}
        />
      ) : null}
    </div>
  );
}

function NewItemModal({
  date,
  onClose,
  onCreated,
}: {
  date: string;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const [error, setError] = useState("");
  async function submit(formData: FormData) {
    setError("");
    try {
      await api("/api/items", {
        method: "POST",
        body: JSON.stringify({
          date,
          protocol: String(formData.get("protocol") || ""),
          title: String(formData.get("title") || ""),
          city: String(formData.get("city") || ""),
          sector: String(formData.get("sector") || "Comercial"),
          responsible: String(formData.get("responsible") || ""),
          summary: String(formData.get("summary") || ""),
        }),
      });
      await onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao criar item");
    }
  }
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal stack" action={submit} onClick={(event) => event.stopPropagation()}>
        <h2>Novo item</h2>
        <div className="field"><label>Protocolo (opcional)</label><input name="protocol" placeholder="PIPE..." /></div>
        <div className="field"><label>Nome / título</label><input name="title" required /></div>
        <div className="field"><label>Cidade</label><input name="city" /></div>
        <div className="field">
          <label>Setor</label>
          <select name="sector" defaultValue="Comercial">
            {SECTORS.map((sector) => <option key={sector}>{sector}</option>)}
          </select>
        </div>
        <div className="field"><label>Responsável</label><input name="responsible" /></div>
        <div className="field"><label>Resumo</label><textarea name="summary" /></div>
        {error ? <p className="error">{error}</p> : null}
        <div className="row-end">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" type="submit">Adicionar</button>
        </div>
      </form>
    </div>
  );
}

function ImportModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: (date: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  async function submit() {
    setError("");
    try {
      const payload = JSON.parse(text) as { date?: string };
      const result = await api<{ date: string }>("/api/reports/daily", {
        method: "POST",
        body: text,
      });
      await onImported(result.date || payload.date || todaySaoPaulo());
    } catch (err) {
      setError(err instanceof Error ? err.message : "JSON inválido");
    }
  }
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <h2>Importar JSON</h2>
        <p className="muted">Cole o payload do dia no mesmo formato de POST /api/reports/daily.</p>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          style={{ width: "100%", minHeight: 220, marginTop: 8 }}
        />
        {error ? <p className="error">{error}</p> : null}
        <div className="row-end">
          <button className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" onClick={submit}>Importar</button>
        </div>
      </div>
    </div>
  );
}
