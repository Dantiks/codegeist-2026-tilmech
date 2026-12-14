import Resolver from '@forge/resolver';
import { triage } from './services/triage.js';
import {
  getIssueText, saveAnalysis, loadAnalysis, addLabels, addComment,
} from './services/jira.js';
import { analysisToAdf, labelsFor } from './lib/analysis.js';
import { textToAdf } from './lib/adf.js';

const ISSUE_KEY_RE = /^[A-Z][A-Z0-9_]+-\d+$/;

function requireKey(key) {
  const k = String(key || '').trim().toUpperCase();
  if (!ISSUE_KEY_RE.test(k)) throw new Error(`Invalid issue key: ${key}`);
  return k;
}

async function analyseIssue(issueKey, opts = {}) {
  const issue = await getIssueText(issueKey, opts);
  const analysis = await triage(issue);
  await saveAnalysis(issueKey, analysis, opts);
  return analysis;
}

/* ---------- UI Kit issue panel resolvers (run as the viewing user) ---------- */

const resolver = new Resolver();

resolver.define('getAnalysis', async ({ context }) => {
  const key = requireKey(context.extension?.issue?.key);
  return { issueKey: key, analysis: await loadAnalysis(key) };
});

resolver.define('analyse', async ({ context }) => {
  const key = requireKey(context.extension?.issue?.key);
  const analysis = await analyseIssue(key);
  try {
    await addLabels(key, labelsFor(analysis));
  } catch (e) {
    console.warn(`Tilmech: could not add labels: ${e.message}`);
  }
  return { issueKey: key, analysis };
});

resolver.define('postInternalNote', async ({ context }) => {
  const key = requireKey(context.extension?.issue?.key);
  const analysis = await loadAnalysis(key);
  if (!analysis) throw new Error('Run the analysis first.');
  await addComment(key, analysisToAdf(analysis), { internal: true });
  return { ok: true };
});

// Sends the (possibly edited) reply to the customer. Only ever called from an
// explicit button click by the agent; never automatically.
resolver.define('postReply', async ({ payload, context }) => {
  const key = requireKey(context.extension?.issue?.key);
  const text = String(payload?.text || '').trim();
  if (!text) throw new Error('Reply text is empty.');
  await addComment(key, textToAdf(text), { internal: false });
  return { ok: true };
});

export const handler = resolver.getDefinitions();

/* ---------- Rovo agent actions (run as the user chatting with the agent) ---------- */

function keyFromAction(payload) {
  return requireKey(payload?.issueKey || payload?.context?.jira?.issueKey);
}

export async function analyseTicketAction(payload) {
  const key = keyFromAction(payload);
  const cached = payload?.refresh ? null : await loadAnalysis(key);
  const analysis = cached || await analyseIssue(key);
  return { issueKey: key, cached: Boolean(cached), ...analysis };
}

export async function postTriageNoteAction(payload) {
  const key = keyFromAction(payload);
  const analysis = (await loadAnalysis(key)) || await analyseIssue(key);
  await addComment(key, analysisToAdf(analysis), { internal: true });
  return `Internal triage note added to ${key} (language: ${analysis.language.name}, urgency: ${analysis.urgency}).`;
}

/* ---------- Product event trigger: auto-triage new tickets (runs as app) ---------- */

export async function onIssueCreated(event) {
  const key = event?.issue?.key;
  if (!key) return;
  try {
    const analysis = await analyseIssue(key, { asApp: true });
    await addLabels(key, labelsFor(analysis), { asApp: true });
    if (analysis.flags.fraudRisk || analysis.urgency === 'critical') {
      await addComment(key, analysisToAdf(analysis), { internal: true, asApp: true });
    }
  } catch (e) {
    console.error(`Tilmech: auto-triage failed for ${key}: ${e.message}`);
  }
}
