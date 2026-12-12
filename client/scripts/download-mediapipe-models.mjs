// Saves the MediaPipe models into public/models/mediapipe/ so the app works without
// reaching Google's servers (e.g. on venue Wi-Fi). tracker.js uses these copies when present.
// Run from client/: npm run models
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'models', 'mediapipe');
const FILES = {
  'hand_landmarker.task':
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  'pose_landmarker_lite.task':
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
};

await mkdir(OUT, { recursive: true });
for (const [name, url] of Object.entries(FILES)) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1_000_000) throw new Error(`${name}: download looks wrong (${buf.length} bytes)`);
  await writeFile(join(OUT, name), buf);
  console.log(`saved ${name} (${(buf.length / 1e6).toFixed(1)} MB)`);
}
