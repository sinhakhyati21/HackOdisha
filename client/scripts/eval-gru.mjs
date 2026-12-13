// Measures the browser GRU on the notebook's test set and shows what each confidence threshold gives.
//   In Kaggle: np.save('X_test.npy', X_test); np.save('y_test.npy', y_test)  (and labels.json from id_to_label)
//   Then:      node client/scripts/eval-gru.mjs X_test.npy y_test.npy [client/public/models/gru/labels.json]
import { readFileSync } from 'node:fs';
import { createGru } from '../src/lib/gru.js';

function npy(path) {
  const b = readFileSync(path);
  const headerLen = b.readUInt16LE(8);
  const header = b.slice(10, 10 + headerLen).toString();
  const shape = (header.match(/'shape': \(([^)]*)\)/)[1].match(/\d+/g) || []).map(Number);
  const descr = header.match(/'descr': '([^']+)'/)[1];
  const body = b.buffer.slice(b.byteOffset + 10 + headerLen, b.byteOffset + b.length);
  const data = descr.endsWith('f4') ? new Float32Array(body) : descr.endsWith('f8') ? Float64Array.from(new Float64Array(body)) : descr.endsWith('i8') ? Array.from(new BigInt64Array(body), Number) : new Int32Array(body);
  return { shape, data };
}

const [xPath, yPath, labelsPath] = process.argv.slice(2);
if (!xPath || !yPath) {
  console.error('usage: node client/scripts/eval-gru.mjs X_test.npy y_test.npy [labels.json]');
  process.exit(1);
}
const json = JSON.parse(readFileSync(new URL('../public/models/gru/model.json', import.meta.url), 'utf8'));
const labels = labelsPath ? JSON.parse(readFileSync(labelsPath, 'utf8')) : json.labels;
const model = createGru({ ...json, labels });
const X = npy(xPath);
const y = npy(yPath).data;
const [n, frames, size] = X.shape;

const results = [];
for (let s = 0; s < n; s++) {
  const seq = Array.from({ length: frames }, (_, f) => X.data.slice((s * frames + f) * size, (s * frames + f + 1) * size));
  const p = model.predict(seq);
  const order = p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
  results.push({ truth: Number(y[s]), pred: order[0][1], conf: order[0][0], margin: order[0][0] - order[1][0], top3: order.slice(0, 3).map((o) => o[1]) });
}
const acc = results.filter((r) => r.pred === r.truth).length / n;
const top3 = results.filter((r) => r.top3.includes(r.truth)).length / n;
console.log(`Test clips: ${n}   accuracy: ${(acc * 100).toFixed(1)}%   top-3: ${(top3 * 100).toFixed(1)}%`);

console.log('\nIf the app only trusts confident answers (the rest go to the AI path):');
console.log('trust  margin  used   correct-when-used');
for (const trust of [0.5, 0.6, 0.7, 0.75, 0.8, 0.9]) {
  for (const margin of [0, 0.25]) {
    const used = results.filter((r) => r.conf >= trust && r.margin >= margin);
    const ok = used.filter((r) => r.pred === r.truth).length;
    console.log(`${trust.toFixed(2)}   ${margin.toFixed(2)}    ${((used.length / n) * 100).toFixed(0).padStart(3)}%   ${used.length ? ((ok / used.length) * 100).toFixed(1) : '-'}%`);
  }
}

console.log('\nPer sign (recall):');
const name = (i) => (labels ? labels[String(i)] : String(i));
for (const c of [...new Set(results.map((r) => r.truth))].sort((a, b) => a - b)) {
  const mine = results.filter((r) => r.truth === c);
  const ok = mine.filter((r) => r.pred === c).length;
  const confusedWith = mine.filter((r) => r.pred !== c).map((r) => name(r.pred));
  console.log(`${String(name(c)).padEnd(22)} ${ok}/${mine.length}${confusedWith.length ? '   mistaken for: ' + confusedWith.join(', ') : ''}`);
}
