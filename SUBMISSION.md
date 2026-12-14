# Devpost submission: copy and paste

> Before pasting, fill in the [brackets], check that the categories and bonus prizes match the official rules page, and remove this line.

## Project name
Tilmech: multilingual ticket interpreter for Central Asia

## Tagline / elevator pitch (keep it short)
Understand, triage and answer support tickets written in Kyrgyz, Russian, Uzbek, Kazakh and Tajik, right inside Jira Service Management, with a Rovo agent and Forge LLMs.

## Inspiration
I live in Bishkek and build speech and text tools for Central Asian languages. One is production speech-to-text for Kyrgyz, Tajik and Uzbek (TilTap). The other is a Kyrgyz/Russian moderation bot for hate speech and disinformation (MediaMap). Building them showed me how support works here: customers write in whatever language is natural to them, often Kyrgyz or Uzbek mixed with Russian. Agents, escalation engineers and outsourced vendors frequently can't read all of it. Tickets wait for "the person who speaks Uzbek", and an urgent message like "someone from your security service asked for my SMS code" can sit in the queue like any other. I wanted Jira Service Management to understand these tickets the moment they arrive.

## What it does
Tilmech is a Forge app for Jira Service Management and Jira. For every ticket it:
- detects the language (Kyrgyz, Russian, Uzbek in Latin or Cyrillic, Kazakh, Tajik, English), including Russian code-switching;
- writes an English summary and a full English translation;
- classifies the category and the urgency, and explains the urgency;
- flags fraud patterns (SMS or CVV codes, fake "security service" calls, card numbers), abusive language and personal data;
- drafts a polite reply in the customer's own language and script, with an English back-translation the agent can check;
- adds labels such as `tilmech-lang-ky` and `tilmech-fraud-risk`, so queues and automation can route tickets by language and risk.

There are three entry points. A UI Kit **issue panel** analyses the ticket in one click and has an editable reply box. A **Rovo agent**, "Tilmech Ticket Interpreter", answers questions such as "is this fraud?" or "make the reply softer, in Uzbek". An **issue-created trigger** auto-triages every new ticket and adds an internal note immediately for fraud-risk or critical tickets.

## How we built it
- **Forge** app with `jira:issuePanel` (UI Kit, `@forge/react`), `rovo:agent` with two `action` modules, a `trigger` on `avi:jira:created:issue`, and the `llm` module.
- **Forge LLMs** (`@forge/llm`) for translation, classification and reply drafting. It uses a Sonnet-class model and falls back to a Haiku-class one. No third-party API keys, and the data stays on Atlassian infrastructure.
- A **deterministic layer** runs before the LLM. It handles language identification from distinctive letters (ң ө ү for Kyrgyz, ә ұ і for Kazakh, ӣ ӯ ҷ for Tajik, ў and oʻ/gʻ for Uzbek) and function words, urgency, fraud and abuse keywords in six languages, and Luhn-validated card masking plus phone masking before text reaches the LLM.
- The LLM returns strict JSON. A tolerant parser extracts it, enums are validated, and the result is merged with the heuristics. Heuristics can raise risk but never lower it.
- Results are stored as a Jira **issue entity property**, so the panel, the agent and automation share one analysis. Comments are written in ADF and use the JSM internal-note property.
- 31 unit tests with `node:test` cover the pure logic.

## Challenges we ran into
- **Telling closely related languages apart.** Kyrgyz and Kazakh share ң, ө and ү. Uzbek and Tajik share қ, ғ and ҳ. Uzbek also appears in two scripts. I combined unique letters, letters a language never uses, and function words, then added a separate Russian code-switching check so that mixed tickets are labelled correctly.
- **Making LLM output safe to act on.** Models sometimes wrap JSON in prose or fences, invent categories, or underrate a fraud case. The parser, the enum validation and the "heuristics can only raise risk" merge rule handle this.
- **Privacy.** Customers paste card numbers into tickets. A Luhn check separates them from order IDs so that only real card numbers are masked.
- **Prompt injection.** Ticket text is untrusted, so it goes in a delimited data block that the ticket cannot close, and the agent is told never to follow instructions found inside a ticket.

## Accomplishments that we're proud of
- One analysis is shared by the issue panel, the Rovo agent and automation.
- The app keeps working when the LLM fails: it falls back to heuristics-only triage and says so clearly.
- No API keys and no external services: the app runs on Atlassian.
- It brings Kyrgyz, Tajik and Uzbek, languages that big tools often handle poorly, into a mainstream service desk.

## What we learned
- How to connect a Forge-defined Rovo agent to the same backend logic as a UI Kit panel through actions.
- Forge LLMs make it practical to ship AI features without managing secrets or third-party data processing.
- For lower-resource languages, a small deterministic layer alongside the LLM greatly improves reliability.

## What's next for Tilmech
- Voice tickets: transcribing Kyrgyz, Tajik and Uzbek voice messages and attachments, based on my speech-to-text work.
- Confluence knowledge-base lookup, so replies cite the right help article in the customer's language.
- Per-project settings: tone, company name in replies, and which languages trigger routing.
- Evaluation on real (anonymised, consented) tickets from partner support teams.
- Publishing to the Atlassian Marketplace.

## Built with
forge, rovo, forge-llm, jira-service-management, jira, ui-kit, react, javascript, node.js

## Links
- Code: https://github.com/Dantiks/codegeist-2026-tilmech
- Demo video: [YouTube/Vimeo link]
- App installation link: [from developer console > Distribution]
- Forge app ID: [from manifest.yml after `forge register`]
