# Tilmech: a multilingual ticket interpreter for Jira Service Management

*Tilmech* (Kyrgyz *тилмеч*, "interpreter") is an Atlassian Forge app with a Rovo agent. It helps support teams in Central Asia work with tickets written in **Kyrgyz, Russian, Uzbek (Latin and Cyrillic), Kazakh, Tajik and English**, including the common case where a customer mixes Russian with a local language in one message.

Built for **Codegeist 2026** (Atlassian x Devpost).

**Demo video (2.5 min):** https://youtu.be/kF7HzNDYnHY

## The problem

Banks, telecoms, e-commerce and government services in Kyrgyzstan, Uzbekistan, Kazakhstan and Tajikistan get support requests in several languages. Agents usually speak one or two of them. Escalation teams, vendors and outsourced engineers often only read English. As a result:

- tickets sit unassigned until someone who reads the language picks them up;
- urgent problems such as stolen money, blocked cards or "a caller asked for my SMS code" are not spotted early, because nobody understood the text;
- replies in the customer's own language take a long time to write, so customers often get a Russian-only template.

General machine translation is weak on Kyrgyz and Tajik, and it does not triage anything.

## What Tilmech does

For every ticket Tilmech:

1. **Detects the language** (ky, ru, uz, kk, tg, en), including the script and any Russian code-switching. An offline heuristic gives an instant result, and the LLM confirms it.
2. Writes an **English summary and full translation** for the agent.
3. **Classifies** the ticket: category (billing, payment failure, account access, technical, delivery, complaint, fraud report, information request, other) and urgency (low to critical) with a reason.
4. **Flags risk**: fraud patterns (SMS/CVV codes, "security service" calls, card numbers), abusive language and personal data. Card numbers (Luhn-checked) and phone numbers are **masked before any text is sent to the LLM**.
5. **Drafts a reply in the customer's language and script**, using the polite form, with an English back-translation so the agent can check the reply before sending it.
6. Adds **Jira labels** (`tilmech-lang-ky`, `tilmech-urgency-critical`, `tilmech-fraud-risk`, ...) so JSM queues, filters and automation can route tickets by language and risk.

Agents reach Tilmech in three ways:

| Surface | Forge module | What it does |
|---|---|---|
| Issue panel (UI Kit) | `jira:issuePanel` | One-click analysis. Shows badges, summary and translation, and an editable reply. "Send reply to customer" posts it, and "Add internal note" posts the analysis as a JSM internal comment. |
| Rovo agent | `rovo:agent` + 2 `action`s | Chat: "Is this ticket fraud?", "Draft a softer reply in Uzbek". The agent calls `analyse-ticket` and `post-triage-note`. |
| Auto-triage | `trigger` on `avi:jira:created:issue` | Every new ticket is analysed and labelled. Fraud-risk and critical tickets also get an internal note immediately. |

## How it works

```
 ticket text ──► langDetect (offline, letters + function words)
             ──► scanSignals (urgency / fraud / abuse keywords in 6 languages, Luhn card check)
             ──► maskPII (cards, phones)
             ──► buildTriageMessages (system prompt + hints + <ticket> data block)
             ──► Forge LLM chat()  (claude-sonnet-5-5, falls back to claude-haiku-5-5)
             ──► extractJson / normaliseAnalysis (strict enum validation)
             ──► mergeAnalysis (heuristics can raise risk, never lower it)
             ──► issue property `tilmech-analysis` + labels (+ internal note)
```

Design choices:

- **No third-party API keys.** The LLM runs through **Forge LLMs** (`@forge/llm`), so ticket data stays on Atlassian infrastructure, and no secrets are stored.
- **Graceful degradation.** If the LLM call fails, the app still returns language, urgency, flags and labels from the deterministic layer, and the panel marks the result as "heuristics only".
- **Safety rails.** The ticket is passed as delimited data, and the prompt tells the model to ignore instructions inside the ticket. The model is told never to ask for passwords, CVV or SMS codes, and never to promise refunds. Replies are only sent when a human clicks the button. The Rovo agent posts notes only when asked explicitly.
- **Results are stored as an issue entity property** (`tilmech-analysis`). The panel, the Rovo agent and automation share one analysis, and the LLM is not called twice.

### Code layout

```
manifest.yml            Forge modules: issue panel, Rovo agent + actions, trigger, llm
prompts/prompt.txt      Rovo agent instructions
src/index.js            resolvers, Rovo action handlers, trigger handler
src/frontend/index.jsx  UI Kit issue panel
src/services/triage.js  pipeline + Forge LLM call with model fallback
src/services/jira.js    Jira REST: read issue, entity property, labels, comments
src/lib/*.js            pure logic: language detection, signals, prompt, parsing, ADF
test/*.test.js          node:test unit tests (31 tests)
```

## Running the tests

```bash
npm install
npm test        # node --test, no Atlassian account needed
```

The unit tests cover language detection for all six languages plus mixed Kyrgyz/Russian text, Luhn and PII masking, fraud, urgency and abuse signals, prompt building (including prompt-injection hardening and truncation), JSON extraction from noisy model output, enum validation, merge rules, labels and ADF conversion.

## Setup and deploy

Requirements: Node.js 22.23.4 or newer on the 22.x line, or 24.22.1 or newer on 24.x (this is what the current Forge CLI requires); a free Atlassian Cloud developer site with Jira Service Management (or Jira), with Rovo enabled to use the agent.

```bash
npm install -g @forge/cli        # or use npx
forge login                      # uses your Atlassian API token, entered in the CLI
git clone https://github.com/Dantiks/codegeist-2026-tilmech && cd codegeist-2026-tilmech
npm install
forge register                   # replaces the placeholder app.id in manifest.yml
forge deploy                     # development environment
forge install                    # choose Jira, enter your-site.atlassian.net
forge tunnel                     # optional: live logs while testing
```

Then open any JSM request or Jira issue, find the **Tilmech** panel and click **Analyse ticket**. To use the agent, open Rovo chat from the top bar and pick **Tilmech Ticket Interpreter**.

Notes:

- Adding the `llm` module makes Forge treat the change as a major version, so admins approve it on install or upgrade.
- If Forge LLMs are not available on your site, the app still works in heuristics-only mode.
- Scopes are `read:jira-work` and `write:jira-work` only.

## Codegeist 2026 positioning

- **Main track: Business teams.** Tilmech is for customer-service teams in Jira Service Management. It reduces time to first understanding, routes tickets by language, and surfaces fraud early.
- **Bonus: Best Rovo Agent.** The app ships a Forge-defined Rovo agent with two actions that use the same analysis as the panel.
- **Runs on Atlassian.** The app uses Forge LLMs and calls no external services.

(Check the track and prize names against the official Devpost rules page before submitting.)

## Author

Daniel Amanov, Bishkek, Kyrgyzstan. Freelance AI/LLM and bot engineer. He built an open Whisper benchmark for Kyrgyz speech recognition ([kyrgyz-stt-benchmark](https://github.com/Dantiks/kyrgyz-stt-benchmark)) and a multilingual voice-to-text Telegram bot ([tg-voice-to-text-bot](https://github.com/Dantiks/tg-voice-to-text-bot)).

## License

MIT
