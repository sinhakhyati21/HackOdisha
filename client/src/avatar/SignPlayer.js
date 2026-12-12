import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { REST_POSE, WORDS, LETTERS } from './signs.js';
import { ALIASES } from './moreSigns.js'; // also adds the extra words to WORDS

const MODEL_URL = '/models/ybot.glb';

// Turns glosses into a play list. Known words use their own sign, then `extra` signs
// (e.g. made by AI analyze: { GLOSS: frames }), anything else is fingerspelled.
// `unit` numbers the signs: a fingerspelled word is one unit however many letters it has.
export function planSigns(glosses, extra = {}) {
  const items = [];
  let unit = 0;
  for (let i = 0; i < glosses.length; i++) {
    const gloss = toSign(glosses[i]);
    // "THANK YOU" can arrive as two words (THANK -> THANK_YOU): don't sign the YOU again.
    if (gloss === 'THANK_YOU' && toSign(glosses[i + 1] || '') === 'YOU') i++;
    const frames = WORDS[gloss] || extra[gloss];
    if (frames) {
      items.push({ gloss, letter: null, frames, ai: !WORDS[gloss], unit: unit++ });
      continue;
    }
    const letters = gloss.replace(/[^A-Z]/g, '');
    for (const ch of letters) items.push({ gloss, letter: ch, frames: LETTERS[ch], unit });
    if (letters) unit++;
  }
  return items;
}

/** The glosses in the order they are signed, one per unit (see planSigns): I -> ME, THANK YOU -> THANK_YOU. */
export function signUnits(glosses, extra = {}) {
  const units = [];
  for (const it of planSigns(glosses, extra)) if (units.length === it.unit) units.push(it.gloss);
  return units;
}

// Gloss -> the WORDS key that signs it (aliases like I -> ME), or the gloss itself.
function toSign(raw) {
  const gloss = raw.toUpperCase().replace(/\s+/g, '_');
  return ALIASES[gloss] || gloss;
}

export const hasSign = (gloss) => Boolean(WORDS[toSign(gloss)]);

/**
 * Three.js scene with the Sign-Kit "ybot" character.
 * Each keyframe step rotates one bone axis towards a target; when every step in a keyframe
 * has arrived, the player waits `pauseMs` and moves to the next keyframe (Sign-Kit's model).
 */
export class SignPlayer {
  constructor(container, { onReady, onError, onSign } = {}) {
    this.container = container;
    this.onSign = onSign;
    this.speed = 0.1; // radians per frame at 60 fps
    this.pauseMs = 450;
    this.queue = []; // [{ gloss, letter, frames: [[step...], ...] }]
    this.current = null;
    this.waitUntil = 0;
    this.bones = {};

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    this.camera.position.set(0, 1.42, 1.75);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a96a8, 2.2));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(1, 2.5, 3);
    this.scene.add(key);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.resize = this.resize.bind(this);
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(container);
    this.resize();

    new GLTFLoader().load(
      MODEL_URL,
      (gltf) => {
        if (this.disposed) return;
        gltf.scene.traverse((o) => {
          if (o.isSkinnedMesh) o.frustumCulled = false;
          if (o.isBone) this.bones[o.name] = o;
        });
        this.avatar = gltf.scene;
        this.scene.add(this.avatar);
        for (const [bone, axis, target] of REST_POSE) this.bones[bone].rotation[axis] = target;
        onReady?.();
      },
      undefined,
      () => onError?.('The 3D avatar could not be loaded. Check that /models/ybot.glb exists.')
    );

    this.last = performance.now();
    this.tick = this.tick.bind(this);
    this.raf = requestAnimationFrame(this.tick);
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  play(items) {
    // Deep copy: steps are removed as they finish.
    this.queue = items.map((it) => ({ ...it, frames: it.frames.map((f) => f.map((s) => [...s])) }));
    this.current = null;
    this.waitUntil = 0;
  }

  stop() {
    this.queue = [];
    this.current = null;
    this.onSign?.(null);
  }

  tick(now) {
    this.raf = requestAnimationFrame(this.tick);
    // Frames elapsed at 60 fps, so slow devices keep the same timing (steps are clamped to targets).
    const dt = Math.min((now - this.last) / (1000 / 60), 15);
    this.last = now;
    if (this.avatar && now >= this.waitUntil) this.step(this.speed * dt, now);
    this.renderer.render(this.scene, this.camera);
  }

  step(amount, now) {
    if (!this.current) {
      if (!this.queue.length) return;
      this.current = this.queue.shift();
      this.onSign?.({ gloss: this.current.gloss, letter: this.current.letter, ai: this.current.ai, unit: this.current.unit });
    }
    const frame = this.current.frames[0];
    for (let i = 0; i < frame.length; ) {
      const [name, axis, target, dir] = frame[i];
      const bone = this.bones[name];
      const value = bone?.rotation[axis];
      if (bone && dir > 0 && value < target) {
        bone.rotation[axis] = Math.min(value + amount, target);
        i++;
      } else if (bone && dir < 0 && value > target) {
        bone.rotation[axis] = Math.max(value - amount, target);
        i++;
      } else frame.splice(i, 1);
    }
    if (frame.length) return;

    this.current.frames.shift();
    this.waitUntil = now + this.pauseMs;
    if (!this.current.frames.length) {
      this.current = null;
      if (!this.queue.length) setTimeout(() => !this.current && !this.queue.length && this.onSign?.(null), this.pauseMs);
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
