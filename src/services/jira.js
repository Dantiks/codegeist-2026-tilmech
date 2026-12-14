import api, { route } from '@forge/api';
import { adfToText, cleanText } from '../lib/adf.js';

export const PROPERTY_KEY = 'tilmech-analysis';

const client = (asApp) => (asApp ? api.asApp() : api.asUser());

async function ok(res, what) {
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${what} failed: ${res.status} ${body.slice(0, 200)}`);
  }
  return res.status === 204 ? null : res.json().catch(() => null);
}

export async function getIssueText(issueKey, { asApp = false } = {}) {
  const res = await client(asApp).requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description`,
    { headers: { Accept: 'application/json' } },
  );
  const issue = await ok(res, 'Read issue');
  return {
    key: issue.key,
    summary: issue.fields?.summary || '',
    description: cleanText(adfToText(issue.fields?.description)),
  };
}

export async function saveAnalysis(issueKey, analysis, { asApp = false } = {}) {
  const res = await client(asApp).requestJira(
    route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...analysis, analysedAt: new Date().toISOString() }),
    },
  );
  await ok(res, 'Save analysis');
}

export async function loadAnalysis(issueKey, { asApp = false } = {}) {
  const res = await client(asApp).requestJira(
    route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`,
    { headers: { Accept: 'application/json' } },
  );
  if (res.status === 404) return null;
  const body = await ok(res, 'Load analysis');
  return body?.value || null;
}

export async function addLabels(issueKey, labels, { asApp = false } = {}) {
  const res = await client(asApp).requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ update: { labels: labels.map((l) => ({ add: l })) } }),
  });
  await ok(res, 'Add labels');
}

/**
 * Add a comment. With internal=true on a Jira Service Management issue the
 * comment is an internal note (not visible to the customer); on plain Jira
 * the property is ignored and a normal comment is created.
 */
export async function addComment(issueKey, adfBody, { internal = true, asApp = false } = {}) {
  const payload = { body: adfBody };
  if (internal) payload.properties = [{ key: 'sd.public.comment', value: { internal: true } }];
  const res = await client(asApp).requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  return ok(res, 'Add comment');
}
