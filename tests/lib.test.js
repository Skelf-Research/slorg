import assert from 'node:assert/strict';
import test from 'node:test';
import LorgSearch from '../dist/index.js';

for (const [name, usage, expected] of [
  ['counts the reported prompt and completion only once',
    { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }, 15],
  ['keeps the answer when usage is missing', undefined, 0],
]) {
  test(name, async () => {
    const search = new LorgSearch('test');
    search.countTokens = () => 5;
    search.openai.chat.completions.create = async () => ({
      usage,
      choices: [{ message: { content: '{"answer":"ok"}' } }],
    });

    const result = await search.callOpenAI('Return JSON', 'Hello');
    assert.deepEqual(result, { content: '{"answer":"ok"}', tokens: expected });
  });
}
