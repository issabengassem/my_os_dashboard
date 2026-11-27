const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadRenderMarkdown() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'dashboard-helpers.js'), 'utf8');
  const ctx = {
    window: { addEventListener() {}, storePreviewOrigin: 'http://localhost' },
    document: {
      addEventListener() {},
      querySelectorAll: () => [],
      querySelector: () => null,
      body: {},
    },
    MutationObserver: class { observe() {} },
    location: { origin: 'http://localhost', pathname: '/' },
    localStorage: { getItem: () => '' },
    esc: s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    $: () => null,
    toast: () => {},
  };
  vm.runInNewContext(src, ctx, { filename: 'dashboard-helpers.js' });
  return ctx.window.renderMarkdown;
}

const renderMarkdown = loadRenderMarkdown();

test('renders GFM tables including blank leading headers and alignments', () => {
  const md = [
    '| | Data analysis | Data mining |',
    '|:---|:---:|---:|',
    '| **Starting point** | A hypothesis | No predefined hypothesis |',
    '| **Goal** | *Explain & interpret* | Discover patterns |',
  ].join('\n');
  const html = renderMarkdown(md);
  assert.match(html, /<div class="md-table-wrap"><table class="md-table">/);
  assert.match(html, /<th style="text-align:center">Data analysis<\/th>/);
  assert.match(html, /<th style="text-align:right">Data mining<\/th>/);
  assert.match(html, /<strong>Starting point<\/strong>/);
  assert.match(html, /<em>Explain &amp; interpret<\/em>/);
});

test('renders emphasis, lists, tasks, blockquotes, callouts, headings and keeps URLs intact', () => {
  const md = [
    '## Key Takeaways',
    '',
    'Focused on *discovering patterns you didn\'t know to look for* (*within* limits) and `snake_case_name`.',
    '',
    '- Parent bullet',
    '  - Nested item with ~~old~~ **new**',
    '- [x] Completed check',
    '',
    '1. First step',
    '2. Second step',
    '',
    '> [!TIP] Prefer mermaid for schemas',
    '> Keep nodes concise.',
    '',
    'See https://example.com/path_with_underscores/doc and [Guide](https://example.com/guide).',
  ].join('\n');
  const html = renderMarkdown(md);
  assert.match(html, /<h3>Key Takeaways<\/h3>/);
  assert.match(html, /<em>discovering patterns you didn&#39;t know to look for<\/em>/);
  assert.match(html, /\(<em>within<\/em> limits\)/);
  assert.match(html, /<code>snake_case_name<\/code>/);
  assert.match(html, /<ul class="md-list">/);
  assert.match(html, /<ol class="md-list">/);
  assert.match(html, /class="md-task-item".*checked/);
  assert.match(html, /<del>old<\/del> <strong>new<\/strong>/);
  assert.match(html, /class="md-callout md-callout-tip"/);
  assert.match(html, /href="https:\/\/example\.com\/path_with_underscores\/doc"/);
  assert.match(html, /href="https:\/\/example\.com\/guide"[^>]*>Guide<\/a>/);
});

test('renders code headers, mermaid diagram cards, streaming fences and blocks XSS', () => {
  const closedDiagram = renderMarkdown('```mermaid\nflowchart LR\n  A[Start] --> B[End]\n```');
  assert.match(closedDiagram, /class="md-diagram-card"/);
  assert.match(closedDiagram, /data-mermaid-closed="1"/);
  assert.match(closedDiagram, /◇ Flowchart/);

  const streamingDiagram = renderMarkdown('```mermaid\nsequenceDiagram\n  User->>Bot: Hi');
  assert.match(streamingDiagram, /data-mermaid-closed="0"/);
  assert.match(streamingDiagram, /Building diagram/);

  const code = renderMarkdown('```python\nprint("hi")\n```');
  assert.match(code, /class="md-code-wrap"/);
  assert.match(code, /class="md-code-lang">python<\/span>/);
  assert.match(code, /<pre><code>print\(&quot;hi&quot;\)<\/code><\/pre>/);

  const unsafe = renderMarkdown('<script>alert(1)</script> [bad](javascript:alert(1)) <img src=x onerror=alert(1)>');
  assert.doesNotMatch(unsafe, /<script|<img|href="javascript:/i);
  assert.match(unsafe, /&lt;script&gt;/);
});
