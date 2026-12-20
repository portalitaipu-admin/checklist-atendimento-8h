import type { IngestPayload } from "./types";

export function fictitiousSample(date: string): IngestPayload {
  return {
    date,
    updatedAt: new Date().toISOString(),
    summary: {
      metro: "Plantão de exemplo: cobertura fictícia no turno da manhã, sem ocorrências reais.",
      vendas: "Duas propostas de demonstração em acompanhamento. Nenhum cliente real.",
      volume24h: "Volume simulado: 12 atendimentos de exemplo nas últimas 24 horas.",
      ia: "Assistente de exemplo registrou 4 conversas fictícias para treino da equipe.",
    },
    items: [
      {
        protocol: "PIPE-EXEMPLO-001",
        title: "Cliente Exemplo Aurora",
        city: "Cidade Exemplo",
        sector: "Comercial",
        responsible: "Atendente Demo",
        summary: "Retorno de proposta fictícia de internet residencial.",
      },
      {
        protocol: "PIPE-EXEMPLO-002",
        title: "Cliente Exemplo Boreal",
        city: "Vila Modelo",
        sector: "Financeiro",
        responsible: "Financeiro Demo",
        summary: "Conferir boleto de exemplo e confirmar vencimento simulado.",
      },
      {
        protocol: "PIPE-EXEMPLO-003",
        title: "Cliente Exemplo Cedro",
        city: "Bairro Fictício",
        sector: "Suporte",
        responsible: "Suporte Demo",
        summary: "Chamado de exemplo: oscilação simulada no acesso.",
      },
      {
        protocol: "PIPE-EXEMPLO-004",
        title: "Cliente Exemplo Duna",
        city: "Cidade Exemplo",
        sector: "IA",
        responsible: "",
        summary: "Revisar conversa fictícia encaminhada pelo assistente.",
      },
      {
        protocol: "PIPE-EXEMPLO-005",
        title: "Cliente Exemplo Estrela",
        city: "Vila Modelo",
        sector: "Comercial",
        responsible: "Atendente Demo",
        summary: "Agendar visita técnica de demonstração.",
      },
    ],
  };
}
