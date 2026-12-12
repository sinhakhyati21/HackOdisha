// Builds the ISL knowledge base for sign recognition from HamNoSys sign files (SiGML).
// Source: text_to_isl (https://github.com/shoebham/text_to_isl), static/SignFiles/*.sigml, GPL-2.0.
// Each sign's notation (handshape, palm, location, movement) is converted into the same fixed
// phrases the feature extractor writes (client/src/lib/features.js), so live signs can be matched.
// The conversion is approximate: HamNoSys is far more detailed than our phrases.
//
// Usage (from the repo root):
//   git clone --depth 1 https://github.com/shoebham/text_to_isl /tmp/text_to_isl
//   node server/scripts/build-isl-kb.mjs /tmp/text_to_isl/static/SignFiles
// Writes client/src/data/isl-kb-notation.json
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDescription } from '../src/featherless/describe.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'client', 'src', 'data', 'isl-kb-notation.json');

const cleanGloss = (g) => String(g).toUpperCase().trim().replace(/[\s-]+/g, '_').replace(/[^A-Z0-9_]/g, '');

// ---- HamNoSys tag → our phrases ----

const LOCATIONS = {
  hamheadtop: 'above head',
  hamhead: 'at forehead',
  hamforehead: 'at forehead',
  hameyes: 'at face', hamnose: 'at face', hamnostrils: 'at face', hamcheek: 'at face', hamear: 'at face',
  hamearlobe: 'at face', hamlips: 'at face', hamteeth: 'at face', hamtongue: 'at face',
  hamchin: 'at chin', hamunderchin: 'at chin', hamneck: 'at chin',
  hamshouldertop: 'at chest', hamshoulders: 'at chest', hamchest: 'at chest',
  hamstomach: 'at stomach', hambelowstomach: 'at stomach',
};
// Locations on the other hand: the hands touch.
const HAND_PARTS = new Set([
  'hampalm', 'hamhandback', 'hamfingertip', 'hamfingerpad', 'hamfingernail', 'hamfingermidjoint', 'hamfingerbase',
  'hamfingerside', 'hamthumbside', 'hampinkyside', 'hamthumbball', 'hamwristback', 'hamthumb', 'hamindexfinger',
  'hammiddlefinger', 'hamringfinger', 'hampinky',
]);
const BASE_SHAPES = new Set([
  'hamflathand', 'hamfist', 'hamfinger2', 'hamfinger23', 'hamfinger23spread', 'hamfinger2345',
  'hampinch12', 'hampinch12open', 'hampinchall', 'hampinchopen', 'hamcee12', 'hamceeall', 'hamceeopen',
]);

function shapeOf(base, mods) {
  const thumbOut = mods.has('hamthumboutmod') || mods.has('hamthumbopenmod');
  switch (base) {
    case 'hamflathand':
    case 'hamfinger2345':
    case 'hamcee12':
    case 'hamceeall':
    case 'hamceeopen':
      return thumbOut || base.startsWith('hamcee') ? 'flat hand, all fingers open' : 'flat hand, thumb in';
    case 'hamfist':
      return thumbOut ? 'fist, thumb out' : 'fist';
    case 'hamfinger2':
      return thumbOut ? 'thumb+index open' : 'index open';
    case 'hamfinger23':
    case 'hamfinger23spread':
      return thumbOut ? 'thumb+index+middle open' : 'index+middle open';
    default: // pinches: fingers curled onto the thumb
      return 'fist, thumb out';
  }
}

/** Palm direction in our words. HamNoSys palm symbols are relative to the finger direction:
 *  with fingers pointing up/down, "palm down" means facing away from the signer (the camera). */
function palmOf(palmTag, fingerTag) {
  if (!palmTag) return 'palm facing camera';
  const p = palmTag.replace('hampalm', '');
  const f = (fingerTag || 'hamextfingeru').replace('hamextfinger', '');
  const vertical = f.startsWith('u') || f.startsWith('d');
  if (p.startsWith('l')) return 'palm facing inward'; // toward the signer's left = midline for the right hand
  if (p.startsWith('r')) return 'palm facing outward';
  if (vertical) return p.startsWith('d') ? 'palm facing camera' : 'palm facing body';
  return p.startsWith('d') ? 'palm down' : 'palm up';
}

/** Direction letters (u d l r o i) → our movement phrase, for the right hand. */
function moveOf(dir) {
  const v = dir.includes('u') ? 'up' : dir.includes('d') ? 'down' : '';
  const h = dir.includes('l') ? 'inward' : dir.includes('r') ? 'outward' : '';
  if (v && h) return `moves ${v} and ${h}`;
  if (v) return `moves ${v}`;
  if (h) return `moves ${h}`;
  if (dir.includes('o')) return 'moves toward camera';
  if (dir.includes('i')) return 'moves toward body';
  return 'held still';
}

function parseSign(tags) {
  const has = (t) => tags.includes(t);
  const symmetric = has('hamsymmlr') || has('hamsymmpar');
  // A two-handed sign with different hands starts with ( shape1 + shape2 )
  const firstReal = tags.find((t) => !['hamsymmlr', 'hamsymmpar', 'hamnondominant'].includes(t));
  const pairStart = firstReal === 'hamparbegin';

  // Handshape(s), finger direction and palm, in order of appearance
  const shapes = [];
  const palms = [];
  const fingers = [];
  let mods = new Set();
  let base = null;
  let changeTo = null;
  let afterReplace = false;
  for (const t of tags) {
    if (t === 'hamreplace') afterReplace = true;
    if (BASE_SHAPES.has(t)) {
      if (base) shapes.push(shapeOf(base, mods));
      base = t;
      mods = new Set();
      if (afterReplace && !changeTo) changeTo = { base: t, mods };
    } else if (t.endsWith('mod')) mods.add(t);
    else if (t.startsWith('hampalm') && t !== 'hampalm') palms.push(t);
    else if (t.startsWith('hamextfinger')) fingers.push(t);
  }
  if (base) shapes.push(shapeOf(base, mods));
  if (!shapes.length) return null;

  const placeTag = tags.find((t) => LOCATIONS[t]);
  let place = placeTag ? LOCATIONS[placeTag] : 'at chest'; // no location = neutral space in front
  const side = has('hamlrbeside') ? 'to the side' : '';
  const touchesHand = tags.some((t) => HAND_PARTS.has(t)) && (has('hamtouch') || has('hamclose'));

  // First movement
  let move = 'held still';
  let repeat = has('hamrepeatfromstartseveral') || has('hamrepeatcontinueseveral') ? 3 : has('hamrepeatfromstart') || has('hamrepeatcontinue') ? 2 : 1;
  const back = has('hamrepeatreverse');
  for (const t of tags) {
    if (/^ham(move|arc)[udlroi]+$/.test(t)) {
      move = moveOf(t.replace(/^ham(move|arc)/, ''));
      break;
    }
    if (/^ham(circle|stir|clock)/.test(t)) {
      move = 'moves in a circle';
      break;
    }
    if (t === 'hamnodding') {
      move = 'moves down';
      repeat = Math.max(repeat, 2);
      break;
    }
    if (t === 'hamswinging' || t === 'hamwavy' || t === 'hamzigzag' || t === 'hamfingerplay' || t === 'hamtwisting') {
      move = 'moves outward';
      repeat = Math.max(repeat, 2);
      break;
    }
  }

  const right = {
    shape: shapes[0],
    changeTo: changeTo ? shapeOf(changeTo.base, changeTo.mods) : '',
    palm: palmOf(palms[0], fingers[0]),
    place,
    side,
    move,
    repeat,
    back,
    small: has('hamsmallmod') && repeat < 2,
  };
  if (symmetric) {
    return { right, left: { ...right }, symmetric: move !== 'held still', touching: has('hamtouch') || has('hamclose') };
  }
  if (pairStart && shapes.length > 1) {
    const left = { shape: shapes[1], palm: palmOf(palms[1], fingers[1]), place, side: '', move: 'held still', repeat: 1 };
    return { right, left, symmetric: false, touching: touchesHand || has('hamtouch') };
  }
  return { right, left: null };
}

async function main() {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Usage: node server/scripts/build-isl-kb.mjs <path to text_to_isl/static/SignFiles>');
    process.exit(1);
  }
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sigml')).sort();
  const kb = {};
  let skipped = 0;
  for (const file of files) {
    const xml = await readFile(join(dir, file), 'utf8');
    const gloss = cleanGloss(xml.match(/gloss="([^"]+)"/)?.[1] || file.replace(/\.sigml$/, ''));
    const manual = xml.match(/<hamnosys_manual>([\s\S]*?)<\/hamnosys_manual>/)?.[1];
    // Skip letters, digits as symbols and handshape-name entries (we recognise words).
    if (!manual || gloss.length < 2 || /FINGER|HAND$|^[A-Z]_[A-Z]$/.test(gloss)) {
      skipped++;
      continue;
    }
    const tags = [...manual.matchAll(/<(ham[a-z0-9]+)\s*\/>/g)].map((m) => m[1]);
    const sign = parseSign(tags);
    const text = sign && buildDescription(sign);
    if (!text) {
      skipped++;
      continue;
    }
    (kb[gloss] ||= []);
    if (!kb[gloss].includes(text)) kb[gloss].push(text);
  }
  const sorted = Object.fromEntries(Object.keys(kb).sort().map((k) => [k, kb[k].slice(0, 3)]));
  await writeFile(OUT, `${JSON.stringify(sorted, null, 1)}\n`);
  console.log(`Wrote ${Object.keys(sorted).length} signs to ${OUT} (skipped ${skipped})`);
}

main();
