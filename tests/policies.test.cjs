const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const appSrc = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const indexSrc = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const calcSrc = fs.readFileSync(path.join(root, 'calculators.js'), 'utf8');
const cname = fs.readFileSync(path.join(root, 'CNAME'), 'utf8');

const startMark = '/* hub-policy:start */';
const endMark = '/* hub-policy:end */';
const start = appSrc.indexOf(startMark);
const end = appSrc.indexOf(endMark);
assert.ok(start >= 0 && end > start, 'policy helper markers');
const chunk = appSrc.slice(start, end + endMark.length);
const sandbox = { module: { exports: {} }, exports: {}, console: console };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.runInNewContext(chunk, sandbox, { filename: 'app.js' });
const HubPolicy = sandbox.module.exports;
assert.strictEqual(typeof HubPolicy.assemble, 'function');
assert.strictEqual(sandbox.HubPolicy, HubPolicy);

function apply(rows, prev) {
  const box = { policies: prev === undefined ? undefined : prev, C: {} };
  HubPolicy.applyTo(rows, box);
  return box;
}

// Single policies row is unchanged. No separator, no extra key on C.
{
  const html = '<p class="tag">UNDERPROMISE &amp; OVERDELIVER</p><h1>Manual</h1>';
  const box = apply({
    policies: html,
    policiesDocId: '18Zclurji3sVfhAbXlJQUT5QswNleJrQ2CLRtzh9C67o',
    'site.compliance': [{ t: 'Checklists' }]
  });
  assert.strictEqual(box.policies, html);
  assert.strictEqual(box.C.policiesDocId, '18Zclurji3sVfhAbXlJQUT5QswNleJrQ2CLRtzh9C67o');
  assert.deepStrictEqual(box.C.site.compliance, [{ t: 'Checklists' }]);
  assert.ok(!Object.prototype.hasOwnProperty.call(box.C, 'policies'));
  assert.strictEqual(HubPolicy.present(box.policies, box.C), html);
}

// Parts join in numeric order even when the payload is not sorted.
// Lexicographic sort would emit policies, policies10, policies2.
{
  const box = apply({
    policies10: 'TEN',
    policies2: 'TWO',
    policies: 'ONE',
    policies3: 'THREE'
  });
  assert.strictEqual(box.policies, 'ONETWOTHREETEN');
}

// A split can land in the middle of a tag. Nothing is inserted between parts.
{
  assert.strictEqual(HubPolicy.assemble({ policies2: 'lo</p>', policies: '<p>Hel' }), '<p>Hello</p>');
}

// policies1 sits between policies and policies2. policies0 follows policies.
{
  assert.strictEqual(
    HubPolicy.assemble({ policies2: 'C', policies0: 'B', policies1: 'A2', policies: 'A' }),
    'ABA2C'
  );
}

// A later payload replaces parts. It does not keep a policies2 from the previous payload.
{
  const first = apply({ policies: 'A', policies2: 'B' });
  assert.strictEqual(first.policies, 'AB');
  const second = apply({ policies: 'C' }, first.policies);
  assert.strictEqual(second.policies, 'C');
  const third = apply({ policiesDocId: 'x' }, second.policies);
  assert.strictEqual(third.policies, 'C');
  assert.strictEqual(third.C.policiesDocId, 'x');
}

// Omitting every policy key leaves the manual already on the page.
{
  const box = { policies: 'keep', C: { events: [] } };
  HubPolicy.applyTo({ 'site.home': [{ t: 'Home' }] }, box);
  assert.strictEqual(box.policies, 'keep');
  assert.deepStrictEqual(box.C.site.home, [{ t: 'Home' }]);
  assert.deepStrictEqual(box.C.events, []);
}

// Empty parts still count, so a blank policies row matches the old missing-page check.
{
  const box = apply({ policies: '' });
  assert.strictEqual(box.policies, '');
  const withTail = apply({ policies: '', policies2: 'Tail' });
  assert.strictEqual(withTail.policies, 'Tail');
}

// Non-string policies stays a direct assignment when no string part exists.
{
  const box = apply({ policies: { html: 'nope' } }, 'keep');
  assert.deepStrictEqual(box.policies, { html: 'nope' });
}

// String parts win over a non-string policies value. A non-string policies2 is stored, not joined.
{
  const box = apply({ policies: { nope: true }, policies2: 'B' });
  assert.strictEqual(box.policies, 'B');
  assert.ok(!Object.prototype.hasOwnProperty.call(box.C, 'policies'));
  const mixed = apply({ policies: 'A', policies2: { x: 1 }, policies2extra: 'no' });
  assert.strictEqual(mixed.policies, 'A');
  assert.deepStrictEqual(mixed.C.policies2, { x: 1 });
  assert.strictEqual(mixed.C.policies2extra, 'no');
}

// Sheet-sized parts are concatenated in full.
{
  const a = 'A'.repeat(40000);
  const b = 'B'.repeat(20000);
  const joined = HubPolicy.assemble({ policies2: b, policies: a });
  assert.strictEqual(joined.length, 60000);
  assert.strictEqual(joined[0], 'A');
  assert.strictEqual(joined[joined.length - 1], 'B');
}

// The marker can be split across rows. A Doc id alone does not add a download link.
{
  const box = apply({
    policies: '<p class="tag">UNDERPROMISE &amp; OVERDELIVER',
    policies2: '</p><p>Body</p>',
    policiesDocId: '18Zclurji3sVfhAbXlJQUT5QswNleJrQ2CLRtzh9C67o'
  });
  assert.strictEqual(box.policies, '<p class="tag">UNDERPROMISE &amp; OVERDELIVER</p><p>Body</p>');
  const page = HubPolicy.present(box.policies, box.C);
  assert.ok(!page.includes('Download PDF'));
  assert.ok(!page.includes('docs.google.com'));
  assert.ok(page.includes('<p>Body</p>'));
}

// An explicit agent-accessible href is inserted once, after the tagline.
{
  const html = '<p class="tag">UNDERPROMISE &amp; OVERDELIVER</p><h1>Manual</h1>';
  const page = HubPolicy.present(html, { policiesPdfHref: '#/file/policies' });
  const btnAt = page.indexOf('Download PDF');
  assert.ok(btnAt > page.indexOf('UNDERPROMISE'));
  assert.ok(btnAt < page.indexOf('<h1>Manual</h1>'));
  assert.ok(page.includes('href="#/file/policies"'));
  assert.ok(!page.includes('target="_blank"'));
  assert.strictEqual(page.split('Download PDF').length, 2);
}

// Without the tagline, the same href is placed at the top. https links open in a new tab.
{
  const page = HubPolicy.present('<p>Body</p>', { policiesPdfHref: 'https://agent.enesmarealty.com/files/a&b.pdf' });
  assert.ok(page.startsWith('<p class="policy-actions">'));
  assert.ok(page.includes('href="https://agent.enesmarealty.com/files/a&amp;b.pdf"'));
  assert.ok(page.includes('target="_blank" rel="noopener"'));
  assert.ok(page.endsWith('<p>Body</p>'));
}

// A Google Doc export is not an available PDF, including when it is copied into policiesPdfHref.
{
  const html = '<p class="tag">UNDERPROMISE &amp; OVERDELIVER</p><h1>Manual</h1>';
  const href = 'https://docs.google.com/document/d/ABC/export?format=pdf';
  assert.strictEqual(HubPolicy.present(html, { policiesPdfHref: href, policiesDocId: 'ABC' }), html);
  assert.strictEqual(HubPolicy.usablePdfHref({ policiesPdfHref: 'https://docs.google.com/document/u/0/d/ABC/export' }), '');
  assert.strictEqual(HubPolicy.usablePdfHref({ policiesPdfHref: 'javascript:alert(1)' }), '');
  assert.strictEqual(HubPolicy.usablePdfHref({ policiesPdfHref: 'http://example.com/a.pdf' }), '');
  assert.strictEqual(HubPolicy.usablePdfHref({ policiesPdfHref: '   ' }), '');
}

// A Doc-export button already in the HTML is removed. A real href replaces it.
{
  const html = '<p class="tag">UNDERPROMISE &amp; OVERDELIVER</p>' +
    '<p class="policy-actions"><a class="btn gold" href="https://docs.google.com/document/d/ABC/export?format=pdf" target="_blank" rel="noopener">Download PDF</a></p>' +
    '<p>Body</p>';
  const stripped = HubPolicy.present(html, { policiesDocId: 'ABC' });
  assert.ok(!stripped.includes('Download PDF'));
  assert.ok(!stripped.includes('docs.google.com'));
  assert.ok(stripped.includes('<p>Body</p>'));
  const replaced = HubPolicy.present(html, { policiesPdfHref: '#/file/policies' });
  assert.ok(replaced.includes('href="#/file/policies"'));
  assert.ok(!replaced.includes('docs.google.com'));
  assert.strictEqual(replaced.split('Download PDF').length, 2);
}

// An existing non-Doc download control is left alone, and not duplicated.
{
  const html = '<p class="tag">UNDERPROMISE &amp; OVERDELIVER</p>' +
    '<p class="policy-actions"><a href="https://example.com/manual.pdf">Download PDF</a></p>';
  assert.strictEqual(HubPolicy.present(html, { policiesPdfHref: 'https://example.com/other.pdf' }), html);
}

// Policy HTML is not escaped.
{
  assert.strictEqual(HubPolicy.present('<h1>A &amp; B</h1>', {}), '<h1>A &amp; B</h1>');
}

// null payload does not throw or clear an existing manual.
{
  const box = { policies: 'keep', C: {} };
  HubPolicy.applyTo(null, box);
  assert.strictEqual(box.policies, 'keep');
}

// pagePolicies and applyPrivate call the helper. W-9 and calculator downloads are untouched.
{
  const pageFn = appSrc.match(/function pagePolicies\(\) \{[\s\S]*?\n  \}/);
  assert.ok(pageFn, 'pagePolicies');
  assert.ok(pageFn[0].includes('HubPolicy.present(window.HUB_POLICIES, C)'));
  assert.ok(!pageFn[0].includes('docs.google.com'));
  assert.ok(!pageFn[0].includes('policiesDocId'));
  const applyFn = appSrc.match(/function applyPrivate\(c, fromNetwork\) \{[\s\S]*?\n  \}/);
  assert.ok(applyFn, 'applyPrivate');
  assert.ok(applyFn[0].includes('HubPolicy.applyTo(c, box)'));
  assert.ok(appSrc.includes('download="ENESMA-Realty-W9.pdf">Download PDF</a>'));
  assert.ok(calcSrc.includes('id="dlPdf">Download PDF</button>'));
  assert.ok(indexSrc.includes('app.js?v=73'));
  assert.ok(!indexSrc.includes('app.js?v=72'));
  assert.strictEqual(cname.trim(), 'agent.enesmarealty.com');
}

console.log('policies tests ok');
