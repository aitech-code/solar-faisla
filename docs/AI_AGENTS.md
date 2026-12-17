# Solar Faisla AI (version 2.0): how the AI agents work

**Principle:** the AI reads and explains; the app's tested engine does every calculation. No number shown to the user is produced by the language model.

## The agents

| Agent | Where | What it does | Guard rails |
|---|---|---|---|
| **Bill Reader** | Calculator → "Read my bill photo with AI" | Reads the 12-month units table, sanctioned load and phase from a bill photo | `src/ai/billExtract.ts` drops impossible values; the person confirms before anything is filled |
| **Quote Reader** | Quotations → "Read a quotation with AI" | Turns a quotation photo or pasted text into the quotation form | `src/ai/quoteExtract.ts` accepts only numbers in numeric fields; the rule engine then checks the quote |
| **AI Adviser** (agent) | `/assistant` | Plans, calls tools, explains in English or Urdu, shows its steps | Tools run the engine (`src/ai/tools.ts`); rules only from `src/ai/knowledge.ts` with citations |

Adviser tools: `size_system`, `estimate_savings`, `check_quote`, `lookup_rules`, `list_cities`. The loop is in `src/ai/agent.ts` (maximum 6 tool rounds).

## Where it runs

- `worker/index.ts` (Cloudflare Worker) serves the app and the endpoints `/api/bill`, `/api/quote`, `/api/agent`, `/api/health`.
- The model is called through Groq (`src/ai/groq.ts`). Default model `qwen/qwen3.8-27b` (reads images, JSON mode, tool use), set in `wrangler.jsonc` as `GROQ_MODEL`.
- **The Groq key is a Cloudflare secret** (`GROQ_API_KEY`). It is never in the code or the browser.
- Photos are resized and their location data removed in the browser, sent to Groq to be read, and not stored by Solar Faisla.

## One-time setup

1. Create a free API key at **console.groq.com** → API Keys.
2. Cloudflare dashboard → Workers & Pages → **solar-faisla** → **Settings** → **Variables and Secrets** → **Add** → Type **Secret**, Name `GROQ_API_KEY`, Value = your key → **Deploy**.
3. Check: open `/api/health` on the live site. It should show `"ai": true`.

## Tests

`src/ai/ai.test.ts`, `worker/worker.test.ts`, `src/lib/aiClient.test.ts`, `src/lib/agentContext.test.ts` (model calls are mocked; the tools run the real engine).
