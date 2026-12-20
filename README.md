# Checklist Diário — Portal Itaipu (Resumo das 8h)

Aplicação web em português para o checklist diário de atendimento. O repositório começa sem dados reais: use o botão de exemplo fictício ou importe o JSON do dia em tempo de execução.

## Desenvolvimento

```bash
npm install
env -u DATABASE_URL npm run dev
```

Sem `DATABASE_URL`, o app usa PGlite em `.pglite/`.

## Ingestão do resumo das 8h

`POST /api/reports/daily` aceita:

```json
{
  "date": "2026-12-20",
  "updatedAt": "2026-12-20T11:00:00.000Z",
  "summary": {
    "metro": "",
    "vendas": "",
    "volume24h": "",
    "ia": ""
  },
  "items": [
    {
      "protocol": "PIPE-EXEMPLO-001",
      "title": "Cliente Exemplo",
      "city": "Cidade Exemplo",
      "sector": "Comercial",
      "responsible": "Atendente Demo",
      "summary": "Resumo curto"
    }
  ]
}
```

Setores válidos: `Comercial`, `Financeiro`, `Suporte`, `IA`. O upsert é por `date` + `protocol` e preserva `done`, `doneAt`, `doneBy` e `note`.

No app publicado como privado, a rotina precisa de dois cabeçalhos:

1. `x-cursor-app-token: <chave de API do Grok Build>` — atravessa o login da plataforma.
2. `Authorization: Bearer <INGEST_API_TOKEN>` — autoriza a ingestão no app.

A alternativa autenticada é o botão **Importar JSON**.
