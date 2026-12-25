import assert from "node:assert/strict";
import LorgSearch from '../dist/index.js';

// This is just a simple test to make sure the module can be imported
console.log('Lorg library imported successfully!');
console.log('LorgSearch class is available:', typeof LorgSearch);
const search = new LorgSearch('offline-test');
const pages = [
  { matchScore: '0.8' },
  { matchScore: 7, extractedContent: 'x' },
  {},
  { matchScore: 'invalid', extractedContent: null },
  { matchScore: -1, extractedContent: 42 },
];
search.generateAnswerAndGraph = async () => ({ result: { answer: 'test', knowledge_graph: {} }, tokens: 0 });
search.extractKeywords = async () => ({ result: ['test'], tokens: 0 });
search.searchSearxNG = async () => pages.map((_, i) => ({ url: String(i) }));
search.fetchHtml = async url => url;
search.processHtmlContent = async html => ({ result: pages[Number(html)], tokens: 0 });

const { results } = await search.search('test');
assert.deepEqual(results.map(({ score, content }) => [score, content]), [
  [1, 'x'], [0.8, ''], [0, ''], [0, ''], [0, '42'],
]);
for (const result of results) {
  result.score.toFixed(2);
  result.content.substring(0, 200);
}
