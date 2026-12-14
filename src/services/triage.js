import { chat } from '@forge/llm';
import { detectLanguage } from '../lib/langDetect.js';
import { maskPII, scanSignals } from '../lib/signals.js';
import { buildTriageMessages } from '../lib/prompt.js';
import {
  extractJson, responseText, normaliseAnalysis, mergeAnalysis, heuristicAnalysis,
} from '../lib/analysis.js';

// Sonnet-class for translation quality in lower-resource languages;
// Haiku as a cheaper fallback. IDs from the Forge LLMs models page.
export const MODELS = ['claude-sonnet-5-5', 'claude-haiku-5-5'];

/**
 * Full triage pipeline: heuristics -> PII masking -> Forge LLM -> parse -> merge.
 * Never throws because of the LLM: falls back to heuristics-only output.
 */
export async function triage({ summary, description }) {
  const raw = `${summary || ''}\n${description || ''}`;
  const detected = detectLanguage(raw);
  const signals = scanSignals(raw);
  const masked = {
    summary: maskPII(summary).text,
    description: maskPII(description).text,
  };
  const messages = buildTriageMessages({ ...masked, detected, signals });

  let lastError = 'no model attempted';
  for (const model of MODELS) {
    try {
      const resp = await chat({ model, messages, max_completion_tokens: 2000 });
      const parsed = normaliseAnalysis(extractJson(responseText(resp)));
      const merged = mergeAnalysis(parsed, detected, signals);
      merged.model = model;
      return merged;
    } catch (err) {
      lastError = err?.message || String(err);
      console.warn(`Tilmech: model ${model} failed: ${lastError}`);
    }
  }
  return heuristicAnalysis(detected, signals, lastError.slice(0, 120));
}
