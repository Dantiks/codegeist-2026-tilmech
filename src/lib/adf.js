// Atlassian Document Format helpers. Jira REST v3 returns descriptions and
// comments as ADF JSON; the LLM needs plain text, and comments must be ADF.

const BLOCK_TYPES = new Set([
  'paragraph', 'heading', 'blockquote', 'listItem', 'codeBlock', 'panel', 'tableRow', 'rule',
]);

/** Convert an ADF node (or a plain string) to readable plain text. */
export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('');
  switch (node.type) {
    case 'text':
      return node.text || '';
    case 'hardBreak':
      return '\n';
    case 'mention':
      return node.attrs?.text || '@user';
    case 'emoji':
      return node.attrs?.text || node.attrs?.shortName || '';
    case 'inlineCard':
    case 'blockCard':
      return node.attrs?.url || '';
    default: {
      const inner = adfToText(node.content || []);
      if (node.type === 'listItem') return `- ${inner.trim()}\n`;
      if (node.type === 'tableCell' || node.type === 'tableHeader') return `${inner.trim()} | `;
      if (BLOCK_TYPES.has(node.type)) return `${inner.trim()}\n`;
      return inner;
    }
  }
}

/** Collapse whitespace produced by block conversion. */
export function cleanText(s) {
  return String(s || '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const para = (content) => ({ type: 'paragraph', content });
const text = (t, marks) => (marks ? { type: 'text', text: t, marks } : { type: 'text', text: t });
const strong = [{ type: 'strong' }];

/** Plain multi-line text -> ADF doc (one paragraph per blank-line block). */
export function textToAdf(plain) {
  const blocks = String(plain || '').split(/\n{2,}/).filter((b) => b.trim());
  return {
    type: 'doc',
    version: 1,
    content: blocks.length
      ? blocks.map((b) => {
        const lines = b.split('\n');
        const content = [];
        lines.forEach((line, i) => {
          if (i > 0) content.push({ type: 'hardBreak' });
          if (line) content.push(text(line));
        });
        return para(content);
      })
      : [para([])],
  };
}

/** Build an ADF doc from [label, value] rows rendered as "Label: value". */
export function labelledAdf(title, rows) {
  const content = [{ type: 'heading', attrs: { level: 3 }, content: [text(title)] }];
  for (const [label, value] of rows) {
    if (value == null || value === '') continue;
    const lines = String(value).split('\n');
    const inline = [text(`${label}: `, strong)];
    lines.forEach((line, i) => {
      if (i > 0) inline.push({ type: 'hardBreak' });
      if (line) inline.push(text(line));
    });
    content.push(para(inline));
  }
  return { type: 'doc', version: 1, content };
}
