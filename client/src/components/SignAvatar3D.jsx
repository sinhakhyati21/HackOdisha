import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

// Procedural ISL pose library (angles in radians for R/L shoulder, elbow, wrist, head)
// Idle pose: relaxed hands near waist
const IDLE_POSE = {
  rShoulder: [0.22, 0.0, -0.18],
  rElbow: [-0.45, 0.0, 0.0],
  rWrist: [0, 0, 0],
  lShoulder: [0.22, 0.0, 0.18],
  lElbow: [-0.45, 0.0, 0.0],
  lWrist: [0, 0, 0],
  head: [0, 0, 0],
  rFingers: 0.25,
  lFingers: 0.25,
};

const SIGN_POSES = {
  HELLO: [
    { rShoulder: [-1.15, 0.25, -0.75], rElbow: [-1.45, 0, 0], rWrist: [0, 0, 0.35], head: [0, 0, 0.05], rFingers: 0 },
    { rShoulder: [-1.15, 0.25, -0.95], rElbow: [-1.25, 0, 0], rWrist: [0, 0, -0.25], head: [0, 0, -0.04], rFingers: 0 },
  ],
  NAMASKAR: [
    {
      rShoulder: [-0.72, -0.55, -0.12],
      rElbow: [-1.55, 0, 0],
      rWrist: [0.2, 0, 0.3],
      lShoulder: [-0.72, 0.55, 0.12],
      lElbow: [-1.55, 0, 0],
      lWrist: [0.2, 0, -0.3],
      head: [0.16, 0, 0],
      rFingers: 0,
      lFingers: 0,
    },
  ],
  I: [
    { rShoulder: [-0.6, -0.65, -0.05], rElbow: [-1.75, 0, 0], rWrist: [0.2, 0, 0], head: [0.05, 0, 0], rFingers: 0.85 },
  ],
  YOU: [
    { rShoulder: [-0.85, 0.05, -0.1], rElbow: [-0.35, 0, 0], rWrist: [0, 0, 0], head: [0, 0, 0], rFingers: 0.75 },
  ],
  WELL: [
    {
      rShoulder: [-0.75, -0.2, -0.35],
      rElbow: [-1.2, 0, 0],
      rWrist: [0, 0, 0.2],
      lShoulder: [-0.75, 0.2, 0.35],
      lElbow: [-1.2, 0, 0],
      lWrist: [0, 0, -0.2],
      head: [0.08, 0, 0],
      rFingers: 0.1,
      lFingers: 0.1,
    },
  ],
  'THANK YOU': [
    { rShoulder: [-1.05, -0.35, -0.1], rElbow: [-1.65, 0, 0], rWrist: [0.1, 0, 0], head: [0.1, 0, 0], rFingers: 0 },
    { rShoulder: [-0.72, -0.1, -0.25], rElbow: [-0.65, 0, 0], rWrist: [-0.2, 0, 0], head: [0.18, 0, 0], rFingers: 0 },
  ],
  SICK: [
    { rShoulder: [-1.15, -0.25, -0.15], rElbow: [-1.85, 0, 0], rWrist: [0.2, 0, 0], head: [0.18, 0, 0.08], rFingers: 0.4 },
  ],
  YESTERDAY: [
    { rShoulder: [-0.8, 0.25, -0.4], rElbow: [-1.4, 0, 0], rWrist: [0, 0.4, 0], head: [0, -0.14, 0], rFingers: 0.3 },
    { rShoulder: [-0.95, 0.45, -0.55], rElbow: [-1.6, 0, 0], rWrist: [0, 0.6, 0], head: [0, -0.18, 0], rFingers: 0.3 },
  ],
  TODAY: [
    {
      rShoulder: [-0.65, -0.15, -0.25],
      rElbow: [-1.1, 0, 0],
      lShoulder: [-0.65, 0.15, 0.25],
      lElbow: [-1.1, 0, 0],
      head: [0.08, 0, 0],
      rFingers: 0.1,
      lFingers: 0.1,
    },
  ],
  WAIT: [
    {
      rShoulder: [-0.7, 0.1, -0.35],
      rElbow: [-1.05, 0, 0],
      rWrist: [-0.4, 0, 0],
      lShoulder: [-0.7, -0.1, 0.35],
      lElbow: [-1.05, 0, 0],
      lWrist: [-0.4, 0, 0],
      rFingers: 0,
      lFingers: 0,
    },
  ],
  PLEASE: [
    { rShoulder: [-0.65, -0.55, -0.1], rElbow: [-1.6, 0, 0], rWrist: [0.1, 0, 0], head: [0.1, 0, 0], rFingers: 0 },
    { rShoulder: [-0.72, -0.4, -0.2], rElbow: [-1.45, 0, 0], rWrist: [0.1, 0, 0.2], head: [0.1, 0, 0], rFingers: 0 },
  ],
  HELP: [
    {
      rShoulder: [-0.65, -0.2, -0.15],
      rElbow: [-1.25, 0, 0],
      lShoulder: [-0.65, 0.2, 0.15],
      lElbow: [-1.25, 0, 0],
      head: [0.08, 0, 0],
      rFingers: 0.7,
      lFingers: 0.1,
    },
    {
      rShoulder: [-0.88, -0.2, -0.15],
      rElbow: [-1.35, 0, 0],
      lShoulder: [-0.88, 0.2, 0.15],
      lElbow: [-1.35, 0, 0],
      head: [0.04, 0, 0],
      rFingers: 0.7,
      lFingers: 0.1,
    },
  ],
  YES: [
    { rShoulder: [-0.8, 0.05, -0.25], rElbow: [-1.3, 0, 0], rWrist: [0.35, 0, 0], head: [0.18, 0, 0], rFingers: 0.9 },
    { rShoulder: [-0.8, 0.05, -0.25], rElbow: [-1.3, 0, 0], rWrist: [-0.25, 0, 0], head: [0, 0, 0], rFingers: 0.9 },
  ],
  NO: [
    { rShoulder: [-0.85, 0.15, -0.35], rElbow: [-1.25, 0, 0], rWrist: [0, 0.3, 0.3], head: [0, -0.22, 0], rFingers: 0.4 },
    { rShoulder: [-0.85, 0.15, -0.35], rElbow: [-1.25, 0, 0], rWrist: [0, -0.3, -0.3], head: [0, 0.22, 0], rFingers: 0.4 },
  ],
  DOCTOR: [
    {
      rShoulder: [-0.7, -0.35, -0.15],
      rElbow: [-1.45, 0, 0],
      lShoulder: [-0.55, 0.3, 0.1],
      lElbow: [-1.3, 0, 0],
      rFingers: 0.5,
      lFingers: 0.1,
    },
  ],
  HOSPITAL: [
    { rShoulder: [-1.0, 0.1, -0.45], rElbow: [-1.2, 0, 0], head: [0, 0, 0], rFingers: 0.5 },
    { rShoulder: [-0.7, 0.1, -0.45], rElbow: [-1.2, 0, 0], head: [0, 0, 0], rFingers: 0.5 },
  ],
  WATER: [
    { rShoulder: [-1.05, -0.3, -0.1], rElbow: [-1.7, 0, 0], head: [0.06, 0, 0], rFingers: 0.35 },
  ],
  WHERE: [
    { rShoulder: [-0.9, 0.2, -0.4], rElbow: [-1.2, 0, 0], rWrist: [0, 0, 0.4], head: [0.05, 0.12, 0.08], rFingers: 0.7 },
    { rShoulder: [-0.9, 0.2, -0.4], rElbow: [-1.2, 0, 0], rWrist: [0, 0, -0.4], head: [0.05, -0.12, -0.08], rFingers: 0.7 },
  ],
  WHEN: [
    {
      rShoulder: [-0.75, -0.15, -0.2],
      rElbow: [-1.35, 0, 0],
      lShoulder: [-0.75, 0.15, 0.2],
      lElbow: [-1.35, 0, 0],
      head: [0.06, 0.1, 0],
      rFingers: 0.7,
      lFingers: 0.7,
    },
  ],
};

// Generate deterministic fingerspelling pose for any letter A-Z / 0-9
function getLetterPose(char) {
  const code = char.toUpperCase().charCodeAt(0);
  const norm = ((code % 26) / 26) * 0.5;
  return {
    rShoulder: [-0.92, 0.08 + norm * 0.25, -0.35 - norm * 0.2],
    rElbow: [-1.35 - norm * 0.2, 0, 0],
    rWrist: [(norm - 0.25) * 0.6, (norm - 0.25) * 0.5, (norm - 0.25) * 0.7],
    lShoulder: IDLE_POSE.lShoulder,
    lElbow: IDLE_POSE.lElbow,
    lWrist: IDLE_POSE.lWrist,
    head: [0.04, 0, 0],
    rFingers: 0.2 + norm * 1.2,
    lFingers: 0.25,
  };
}

function buildAnimationTimeline(glosses) {
  const steps = [];
  for (let gi = 0; gi < glosses.length; gi++) {
    const raw = String(glosses[gi] || '').trim().toUpperCase();
    if (!raw) continue;
    const known = SIGN_POSES[raw];
    if (known) {
      known.forEach((pose) => {
        steps.push({
          glossIndex: gi,
          gloss: raw,
          letter: null,
          pose: { ...IDLE_POSE, ...pose },
          durationMs: 650,
        });
      });
    } else {
      // Fingerspell letter-by-letter fallback (plan.md §3 & check.md §B)
      const letters = raw.replace(/[^A-Z0-9]/g, '').split('');
      const capped = letters.slice(0, 12);
      capped.forEach((ch) => {
        steps.push({
          glossIndex: gi,
          gloss: raw,
          letter: ch,
          pose: getLetterPose(ch),
          durationMs: 320,
        });
      });
    }
  }
  return steps;
}

export default function SignAvatar3D({
  glosses = [],
  speed = 1,
  replayKey = 0,
  onActiveStepChange,
}) {
  const mountRef = useRef(null);
  const timelineRef = useRef([]);
  const playbackRef = useRef({ index: 0, elapsed: 0, playing: false, speed: 1 });
  const [activeCaption, setActiveCaption] = useState({ gloss: '', letter: null });

  // Rebuild timeline whenever glosses or replayKey changes
  useEffect(() => {
    const steps = buildAnimationTimeline(glosses);
    timelineRef.current = steps;
    playbackRef.current = {
      index: 0,
      elapsed: 0,
      playing: steps.length > 0,
      speed,
    };
    if (steps.length > 0) {
      setActiveCaption({ gloss: steps[0].gloss, letter: steps[0].letter });
      if (onActiveStepChange) onActiveStepChange(steps[0].glossIndex, steps[0].letter);
    } else {
      setActiveCaption({ gloss: '', letter: null });
      if (onActiveStepChange) onActiveStepChange(-1, null);
    }
  }, [glosses, replayKey]);

  useEffect(() => {
    playbackRef.current.speed = speed;
  }, [speed]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 460;
    const height = container.clientHeight || 290;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 1.38, 2.75);
    camera.lookAt(0, 1.25, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Warm studio lighting
    const hemi = new THREE.HemisphereLight(0xfff9f0, 0xd9cbb8, 1.15);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.1);
    keyLight.position.set(1.8, 2.8, 2.5);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xffe8d6, 0.45);
    rimLight.position.set(-2, 1.8, -1.5);
    scene.add(rimLight);

    // Materials
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc98a63, roughness: 0.55 });
    const kurtaMat = new THREE.MeshStandardMaterial({ color: 0xf4ece1, roughness: 0.72 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xc44d34, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x2a211d, roughness: 0.75 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1d1917, roughness: 0.3 });

    const root = new THREE.Group();
    scene.add(root);

    // Torso (stylized kurta)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.72, 24), kurtaMat);
    torso.position.set(0, 1.02, 0);
    root.add(torso);

    // Terracotta Odisha collar trim
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 12, 24), collarMat);
    collar.rotation.x = Math.PI / 2 + 0.12;
    collar.position.set(0, 1.37, 0.03);
    root.add(collar);

    // Neck + Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.068, 0.14, 16), skinMat);
    neck.position.set(0, 1.44, 0);
    root.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.62, 0);
    root.add(headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 28, 28), skinMat);
    head.scale.set(0.92, 1.06, 0.95);
    headGroup.add(head);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 24, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hair.position.set(0, 0.02, -0.01);
    hair.rotation.x = -0.18;
    headGroup.add(hair);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 12), eyeMat);
    eyeL.position.set(-0.055, 0.015, 0.142);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.055;
    headGroup.add(eyeL, eyeR);

    // Helper to build articulated arm (Shoulder -> UpperArm -> Elbow -> Forearm -> Wrist -> Hand + Fingers)
    function createArm(side) {
      const sign = side === 'R' ? 1 : -1;
      const shoulder = new THREE.Group();
      shoulder.position.set(sign * 0.27, 1.32, 0);
      root.add(shoulder);

      const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.24, 8, 14), kurtaMat);
      upperArm.position.set(0, -0.14, 0);
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.28, 0);
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.22, 8, 14), skinMat);
      forearm.position.set(0, -0.13, 0);
      elbow.add(forearm);

      const wrist = new THREE.Group();
      wrist.position.set(0, -0.27, 0);
      elbow.add(wrist);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.095, 0.032), skinMat);
      palm.position.set(0, -0.05, 0);
      wrist.add(palm);

      const fingersGroup = new THREE.Group();
      fingersGroup.position.set(0, -0.095, 0);
      wrist.add(fingersGroup);

      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.055, 6, 8), skinMat);
        finger.position.set((f - 1.5) * 0.019, -0.03, 0);
        fingersGroup.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.045, 6, 8), skinMat);
      thumb.position.set(-sign * 0.048, -0.055, 0.015);
      thumb.rotation.z = sign * 0.55;
      wrist.add(thumb);

      return { shoulder, elbow, wrist, fingersGroup };
    }

    const rightArm = createArm('R');
    const leftArm = createArm('L');

    // Current interpolated state
    const current = {
      rShoulder: [...IDLE_POSE.rShoulder],
      rElbow: [...IDLE_POSE.rElbow],
      rWrist: [...IDLE_POSE.rWrist],
      lShoulder: [...IDLE_POSE.lShoulder],
      lElbow: [...IDLE_POSE.lElbow],
      lWrist: [...IDLE_POSE.lWrist],
      head: [...IDLE_POSE.head],
      rFingers: IDLE_POSE.rFingers,
      lFingers: IDLE_POSE.lFingers,
    };

    const lerp = (a, b, t) => a + (b - a) * t;
    const lerpVec = (arr, target, t) => {
      arr[0] = lerp(arr[0], target[0], t);
      arr[1] = lerp(arr[1], target[1], t);
      arr[2] = lerp(arr[2], target[2], t);
    };

    let rafId = 0;
    let lastTime = performance.now();

    function animate(now) {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(now - lastTime, 60);
      lastTime = now;

      const pb = playbackRef.current;
      const steps = timelineRef.current;
      let targetPose = IDLE_POSE;

      if (pb.playing && steps.length > 0) {
        const step = steps[pb.index];
        targetPose = step.pose;
        pb.elapsed += dt * pb.speed;

        if (pb.elapsed >= step.durationMs) {
          pb.elapsed = 0;
          if (pb.index + 1 < steps.length) {
            pb.index += 1;
            const nextStep = steps[pb.index];
            setActiveCaption({ gloss: nextStep.gloss, letter: nextStep.letter });
            if (onActiveStepChange) onActiveStepChange(nextStep.glossIndex, nextStep.letter);
          } else {
            pb.playing = false;
            setActiveCaption({ gloss: '', letter: null });
            if (onActiveStepChange) onActiveStepChange(-1, null);
          }
        }
      } else {
        // Gentle breathing idle motion
        const breath = Math.sin(now * 0.002) * 0.02;
        root.position.y = breath * 0.35;
      }

      const smooth = Math.min(1, dt * 0.014);
      lerpVec(current.rShoulder, targetPose.rShoulder, smooth);
      lerpVec(current.rElbow, targetPose.rElbow, smooth);
      lerpVec(current.rWrist, targetPose.rWrist, smooth);
      lerpVec(current.lShoulder, targetPose.lShoulder, smooth);
      lerpVec(current.lElbow, targetPose.lElbow, smooth);
      lerpVec(current.lWrist, targetPose.lWrist, smooth);
      lerpVec(current.head, targetPose.head, smooth);
      current.rFingers = lerp(current.rFingers, targetPose.rFingers ?? 0.25, smooth);
      current.lFingers = lerp(current.lFingers, targetPose.lFingers ?? 0.25, smooth);

      rightArm.shoulder.rotation.set(...current.rShoulder);
      rightArm.elbow.rotation.set(...current.rElbow);
      rightArm.wrist.rotation.set(...current.rWrist);
      rightArm.fingersGroup.rotation.x = current.rFingers;

      leftArm.shoulder.rotation.set(...current.lShoulder);
      leftArm.elbow.rotation.set(...current.lElbow);
      leftArm.wrist.rotation.set(...current.lWrist);
      leftArm.fingersGroup.rotation.x = current.lFingers;

      headGroup.rotation.set(...current.head);

      renderer.render(scene, camera);
    }

    rafId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 460;
      const h = container.clientHeight || 290;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    };
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />
      {activeCaption.gloss && (
        <div
          style={{
            position: 'absolute',
            top: 10,
            left: 12,
            background: 'rgba(255,255,255,0.92)',
            border: '1px solid #d6cbb9',
            borderRadius: 999,
            padding: '3px 10px',
            fontSize: '0.74rem',
            fontWeight: 600,
            color: '#1b6b68',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span>Signing: {activeCaption.gloss}</span>
          {activeCaption.letter && (
            <span
              style={{
                background: '#fdf1ee',
                color: '#c44d34',
                padding: '1px 6px',
                borderRadius: 999,
              }}
            >
              Letter {activeCaption.letter}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
