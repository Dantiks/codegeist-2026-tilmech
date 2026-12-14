import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ButtonGroup, Heading, Inline, Lozenge, SectionMessage, Spinner,
  Stack, Strong, Text, TextArea,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const URGENCY_APPEARANCE = {
  low: 'default', medium: 'inprogress', high: 'moved', critical: 'removed',
};

const App = () => {
  const [analysis, setAnalysis] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [reply, setReply] = useState('');
  const [showTranslation, setShowTranslation] = useState(false);

  const apply = (a) => {
    setAnalysis(a);
    setReply(a?.reply?.text || '');
  };

  const run = async (fn, payload, after) => {
    setBusy(true); setError(null); setNotice(null);
    try {
      const res = await invoke(fn, payload);
      after?.(res);
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => { run('getAnalysis', {}, (r) => apply(r?.analysis)); }, []);

  if (busy && !analysis) return <Spinner label="Tilmech is working" />;

  return (
    <Stack space="space.150">
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {notice && <SectionMessage appearance="success"><Text>{notice}</Text></SectionMessage>}

      {!analysis && (
        <Stack space="space.100">
          <Text>Detect the language, translate to English, classify and draft a reply in the customer's language.</Text>
          <Button appearance="primary" isDisabled={busy} onClick={() => run('analyse', {}, (r) => apply(r.analysis))}>
            Analyse ticket
          </Button>
        </Stack>
      )}

      {analysis && (
        <Stack space="space.150">
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Lozenge appearance="new" isBold>{analysis.language?.name}</Lozenge>
            <Lozenge appearance={URGENCY_APPEARANCE[analysis.urgency] || 'default'} isBold>
              {`urgency: ${analysis.urgency}`}
            </Lozenge>
            <Lozenge>{analysis.category}</Lozenge>
            {analysis.flags?.fraudRisk && <Lozenge appearance="removed" isBold>fraud risk</Lozenge>}
            {analysis.flags?.abusive && <Lozenge appearance="removed">abusive</Lozenge>}
            {analysis.flags?.piiPresent && <Lozenge appearance="moved">personal data</Lozenge>}
          </Inline>

          {analysis.degraded && (
            <SectionMessage appearance="warning">
              <Text>AI was unavailable, showing keyword heuristics only. {analysis.urgencyReason}</Text>
            </SectionMessage>
          )}
          {(analysis.flags?.fraudRisk || analysis.flags?.abusive) && analysis.flags?.notes && (
            <SectionMessage appearance="warning"><Text>{analysis.flags.notes}</Text></SectionMessage>
          )}

          {analysis.summaryEn && (
            <Box>
              <Heading as="h4">Summary (English)</Heading>
              <Text>{analysis.summaryEn}</Text>
              {analysis.urgencyReason && !analysis.degraded && (
                <Text><Strong>Why this urgency: </Strong>{analysis.urgencyReason}</Text>
              )}
            </Box>
          )}

          {analysis.translationEn && (
            <Box>
              <Button appearance="subtle" onClick={() => setShowTranslation(!showTranslation)}>
                {showTranslation ? 'Hide full translation' : 'Show full translation'}
              </Button>
              {showTranslation && <Text>{analysis.translationEn}</Text>}
            </Box>
          )}

          {analysis.reply?.text && (
            <Stack space="space.100">
              <Heading as="h4">{`Suggested reply (${analysis.reply.language})`}</Heading>
              <TextArea value={reply} onChange={(e) => setReply(e.target.value)} />
              {analysis.replyEn && <Text><Strong>EN: </Strong>{analysis.replyEn}</Text>}
            </Stack>
          )}

          <ButtonGroup>
            <Button
              appearance="primary"
              isDisabled={busy || !reply.trim()}
              onClick={() => run('postReply', { text: reply }, () => setNotice('Reply sent to the customer.'))}
            >
              Send reply to customer
            </Button>
            <Button isDisabled={busy} onClick={() => run('postInternalNote', {}, () => setNotice('Internal note added.'))}>
              Add internal note
            </Button>
            <Button appearance="subtle" isDisabled={busy} onClick={() => run('analyse', {}, (r) => apply(r.analysis))}>
              Re-analyse
            </Button>
          </ButtonGroup>
          {busy && <Spinner size="small" />}
          <Text>AI-generated. Review before sending. {analysis.model ? `Model: ${analysis.model}.` : ''}</Text>
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
