// Runs the trained GRU sign classifier (Keras, exported by client/scripts/export-gru-weights.py)
// in plain JavaScript: no TensorFlow.js. Input: 40 frames × 258 numbers (see lib/gruFeatures.js).
// Matches Keras 3 GRU (reset_after=True, gates z, r, h; sigmoid + tanh).

function decode({ shape, data }) {
  const bin = typeof atob === 'function' ? atob(data) : Buffer.from(data, 'base64').toString('binary');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { shape, data: new Float32Array(bytes.buffer) };
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

// out[j] = bias[j] + sum_i v[i] * W[i][j]   (W stored row-major, shape [n, m])
function matVec(v, W, m, bias, biasOffset = 0) {
  const out = new Float32Array(m);
  for (let j = 0; j < m; j++) out[j] = bias ? bias[biasOffset + j] : 0;
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    if (x === 0) continue;
    const row = i * m;
    for (let j = 0; j < m; j++) out[j] += x * W[row + j];
  }
  return out;
}

function runGru(layer, seq) {
  const u = layer.units;
  const W = layer.kernel.data;
  const U = layer.recurrent.data;
  const b = layer.bias.data; // [2, 3u]: input bias, then recurrent bias
  let h = new Float32Array(u);
  const outputs = [];
  for (const x of seq) {
    const xi = matVec(x, W, 3 * u, b, 0);
    const hi = matVec(h, U, 3 * u, b, 3 * u);
    const next = new Float32Array(u);
    for (let k = 0; k < u; k++) {
      const z = sigmoid(xi[k] + hi[k]);
      const r = sigmoid(xi[u + k] + hi[u + k]);
      const cand = Math.tanh(xi[2 * u + k] + r * hi[2 * u + k]);
      next[k] = z * h[k] + (1 - z) * cand;
    }
    h = next;
    outputs.push(h);
  }
  return layer.returnSequences ? outputs : h;
}

function runDense(layer, v) {
  const out = matVec(v, layer.kernel.data, layer.units, layer.bias.data);
  if (layer.activation === 'relu') return out.map((x) => Math.max(0, x));
  if (layer.activation === 'softmax') {
    const max = Math.max(...out);
    const e = out.map((x) => Math.exp(x - max));
    const s = e.reduce((a, c) => a + c, 0);
    return e.map((x) => x / s);
  }
  return out;
}

/** Build a model from the exported JSON (already parsed). */
export function createGru(json) {
  const layers = json.layers.map((l) =>
    l.type === 'gru'
      ? { ...l, kernel: decode(l.kernel), recurrent: decode(l.recurrent), bias: decode(l.bias) }
      : { ...l, kernel: decode(l.kernel), bias: decode(l.bias) },
  );
  const labels = json.labels || null;
  const [frames, size] = json.input;
  return {
    frames,
    size,
    labels,
    /** @param {Float32Array[]|number[][]} seq exactly `frames` rows of `size` numbers -> probabilities */
    predict(seq) {
      if (seq.length !== frames || seq[0].length !== size) throw new Error(`GRU expects ${frames}×${size}, got ${seq.length}×${seq[0]?.length}`);
      let x = seq;
      for (const l of layers) x = l.type === 'gru' ? runGru(l, x) : runDense(l, x);
      return Array.from(x);
    },
    /** Top `k` classes: [{ label, index, confidence }] */
    top(seq, k = 3) {
      return this.predict(seq)
        .map((p, i) => ({ index: i, label: labels ? labels[String(i)] : String(i), confidence: p }))
        .sort((a, b) => b.confidence - a.confidence)
        .slice(0, k);
    },
  };
}

let loading = null;
/**
 * Fetch the model once. Sign names come from /models/gru/labels.json ({ "0": "40. I", … }, the
 * notebook's id_to_label) when present, else from the labels saved inside model.json.
 */
export function loadGru(url = '/models/gru/model.json', labelsUrl = '/models/gru/labels.json') {
  if (!loading) {
    const getJson = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${u}: ${r.status}`))));
    loading = Promise.all([getJson(url), getJson(labelsUrl).catch(() => null)]).then(([json, labels]) =>
      createGru(labels && typeof labels === 'object' ? { ...json, labels } : json),
    );
  }
  return loading;
}
