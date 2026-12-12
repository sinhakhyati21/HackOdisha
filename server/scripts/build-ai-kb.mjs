// Asks the LLM (Featherless) to describe common words that the notation knowledge base doesn't
// cover, plus the avatar's words, and saves them to client/src/data/isl-kb-ai.json.
// Commit that file so nobody's browser has to generate it on first use.
//
// Usage (from the repo root, needs FEATHERLESS_API_KEY in server/.env):
//   node --env-file=server/.env server/scripts/build-ai-kb.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeSigns } from '../src/featherless/describe.js';
import { isConfigured } from '../src/featherless/client.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = join(ROOT, 'client', 'src', 'data');

// The avatar's words (client/src/avatar/signs.js + moreSigns.js), so both directions agree.
const AVATAR_WORDS = [
  'HOME', 'PERSON', 'TIME', 'YOU', 'ME', 'HELLO', 'THANK_YOU', 'PLEASE', 'SORRY', 'YES', 'NO', 'HELP', 'WATER',
  'EAT', 'CALL', 'DEAF', 'WRITE', 'WHERE', 'GOOD', 'STOP', 'PAIN', 'COME', 'DOCTOR', 'FEVER',
];

async function main() {
  if (!isConfigured()) {
    console.error('FEATHERLESS_API_KEY is missing. Run: node --env-file=server/.env server/scripts/build-ai-kb.mjs');
    process.exit(1);
  }
  const vocabulary = JSON.parse(await readFile(join(DATA, 'vocabulary.json'), 'utf8'));
  const notation = JSON.parse(await readFile(join(DATA, 'isl-kb-notation.json'), 'utf8'));
  const words = [...new Set([...AVATAR_WORDS, ...vocabulary.filter((w) => !notation[w])])];

  const out = {};
  for (let i = 0; i < words.length; i += 8) {
    const batch = words.slice(i, i + 8);
    try {
      Object.assign(out, await describeSigns(batch));
      console.log(`${Math.min(i + 8, words.length)}/${words.length}`);
    } catch (e) {
      console.warn(`Skipped ${batch.join(', ')}: ${e.message}`);
    }
  }
  const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
  await writeFile(join(DATA, 'isl-kb-ai.json'), `${JSON.stringify(sorted, null, 1)}\n`);
  console.log(`Wrote ${Object.keys(sorted).length} AI-described signs to client/src/data/isl-kb-ai.json`);
}

main();
