import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
const origin = 'https://hwahyemok-busan-culture.vercel.app/';
const blocks = [...html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)];
assert.equal(blocks.length, 1, 'Keep one authoritative, static JSON-LD block.');
assert.ok(html.indexOf(blocks[0][0]) < html.indexOf('</head>'), 'JSON-LD must be in the initial HTML head.');
const data = JSON.parse(blocks[0][1]);
assert.equal(data['@context'], 'https://schema.org');
assert.ok(Array.isArray(data['@graph']), 'The JSON-LD graph must be an array.');
assert.equal(data['@graph'].length, 2, 'Only describe the site and its collection page.');
const graph = new Map(data['@graph'].map(node => [node['@id'], node]));
assert.equal(graph.size, data['@graph'].length, 'Graph IDs must be unique.');
assert.equal(graph.get(origin + '#website')?.['@type'], 'WebSite');
assert.equal(graph.get(origin + '#webpage')?.['@type'], 'CollectionPage');
assert.equal(graph.get(origin + '#webpage').isPartOf['@id'], origin + '#website');

// This strict allowlist is intentional: adding events, offers, reservations,
// performers or sample dates requires an explicit policy change and real data.
const allowedTypes = new Set(['WebSite', 'CollectionPage']);
const forbiddenProperties = new Set([
  'event', 'events', 'startDate', 'endDate', 'doorTime', 'eventStatus',
  'eventSchedule', 'eventAttendanceMode', 'location', 'organizer', 'performer',
  'offers', 'price', 'priceCurrency', 'availability', 'maximumAttendeeCapacity',
  'remainingAttendeeCapacity', 'potentialAction', 'reservationFor', 'bookingTime'
]);
function walk(value) {
  if (Array.isArray(value)) { value.forEach(walk); return; }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    assert.ok(!forbiddenProperties.has(key), `Demo/transaction property is forbidden: ${key}`);
    if (key === '@type') {
      for (const type of [child].flat()) assert.ok(allowedTypes.has(type), `Unapproved structured type: ${type}`);
    }
    if (key === '@id' || key === 'url') {
      const parsed = new URL(child);
      assert.equal(parsed.protocol, 'https:');
      assert.equal(parsed.origin, new URL(origin).origin);
      if (key === '@id') assert.ok(graph.has(child), `Unresolved graph reference: ${child}`);
    }
    walk(child);
  }
}
walk(data);
for (const node of graph.values()) {
  assert.ok(node.name?.trim());
  assert.equal(node.url, origin);
  assert.equal(node.inLanguage, 'ko-KR');
  assert.match(node.description, /시연/);
  assert.match(node.description, /기획 예시/);
  assert.match(node.description, /실제/);
}
assert.ok(html.includes(graph.get(origin + '#website').name));
assert.ok(html.includes(`<title>${graph.get(origin + '#webpage').name}</title>`));
assert.match(html, /화혜목 컨셉 사이트/);
assert.match(html, /신청은 이 브라우저에만 저장되는 시연/);
assert.ok(html.includes(`rel="canonical" href="${origin}"`));
assert.ok(html.includes(`property="og:url" content="${origin}"`));
for (const field of ['og:image','twitter:image']) {
  const match = html.match(new RegExp(`(?:property|name)="${field}" content="([^"]+)"`));
  assert.ok(match, `${field} is required`);
  assert.equal(new URL(match[1]).origin, new URL(origin).origin);
}
assert.doesNotMatch(html, /skp-k-2881\.chatgpt\.site/);

// Reject hidden event markup and client-side JSON-LD injection as well.
assert.doesNotMatch(html, /\b(?:itemscope|itemtype|itemprop|typeof|vocab)\s*=/i);
assert.doesNotMatch(app, /application\/ld\+json|site-structured-data|schema\.org/i);
const programSection = app.match(/const programs = ([\s\S]*?\n\]);/);
assert.ok(programSection, 'Find demo program data to audit its exclusion.');
const demoTitles = [...programSection[1].matchAll(/\btitle:'([^']+)'/g)].map(match => match[1]);
assert.equal(demoTitles.length, 3);
for (const title of demoTitles) assert.ok(!blocks[0][1].includes(title), `Demo program leaked into JSON-LD: ${title}`);
assert.doesNotMatch(blocks[0][1], /\b\d{4}-\d{2}-\d{2}\b/, 'Do not publish sample program dates as metadata.');

console.log('PASS: initial HTML JSON-LD parses; WebSite + CollectionPage, stable HTTPS IDs, references and Korean descriptions checked.');
console.log('PASS: no Event/subtype, Offer, reservation action, program title, date, price or location metadata; no runtime injection or parallel microdata.');
console.log('Scope: local regression checks; not a Google rich-result eligibility certification.');
