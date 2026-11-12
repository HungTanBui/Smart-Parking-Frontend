import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import './Navi.css';

export type NaviState = 'idle' | 'wave' | 'talk' | 'think' | 'confused' | 'point' | 'happy' | 'walk' | 'dance';

export type NaviFacing = 'left' | 'right' | 'front' | 'back';

// Body turn while walking; the yaw easing below already takes the shortest way round
const WALK_YAW: Record<NaviFacing, number> = { left: -Math.PI / 2, right: Math.PI / 2, front: 0, back: Math.PI };

interface Props {
  state?: NaviState;
  size?: number;
  mouth?: number;
  gaze?: [number, number] | null;
  /** front / back: walking towards / away from the viewer (a vertical stretch of the 2D map) */
  facing?: NaviFacing;
  fidget?: boolean;
  className?: string;
  /** Image shown until the first 3D frame is drawn (the WebGL start-up is spread over several tasks). */
  placeholder?: string;
}

const ASPECT = 276 / 244;
const GREEN = 0x1f9e4a, GREEN_D = 0x167a39, INK = 0x3a4048, WHITE = 0xf3f5f4, EYE = 0x5ce8e0;
const S = Math.sin, C = Math.cos, PI = Math.PI, TAU = PI * 2;

const KEYS = ['y', 'legsY', 'sq', 'tz', 'tx', 'yaw', 'aLz', 'aLx', 'eLz', 'eLx', 'aRz', 'aRx', 'eRz', 'eRx',
  'hLx', 'hLz', 'kL', 'hRx', 'hRz', 'kR', 'ex', 'ey'] as const;
type Pose = Record<(typeof KEYS)[number], number>;
type PoseFn = (t: number) => Partial<Pose>;

const REST: Partial<Pose> = { aLz: -0.15, aRz: 0.15, eLz: 0.2, eRz: -0.2 };
const pulse = (x: number) => 0.5 + 0.5 * S(x);

const POSES: Record<NaviState, PoseFn> = {
  idle: (t) => ({
    y: 0.03 * S(t * 2.1), sq: 0.012 * S(t * 2.1), tz: 0.035 * S(t * 1.05),
    aLz: -0.15 - 0.1 * pulse(t * 2.1), eLz: 0.2 + 0.15 * pulse(t * 2.1),
    aRz: 0.15 + 0.1 * pulse(t * 2.1 + 0.6), eRz: -0.2 - 0.15 * pulse(t * 2.1 + 0.6),
  }),
  walk: (t) => {
    const f = (t * TAU) / 0.6;
    return {
      y: 0.06 * Math.abs(S(f)), tx: 0.14,
      hLx: -0.55 * S(f), hRx: 0.55 * S(f),
      kL: 0.1 + 0.9 * Math.max(0, C(f)), kR: 0.1 + 0.9 * Math.max(0, -C(f)),
      aLx: 0.55 * S(f), aRx: -0.55 * S(f), eLx: -0.5, eRx: -0.5, aLz: -0.1, aRz: 0.1, eLz: 0, eRz: 0,
    };
  },
  wave: (t) => ({
    y: 0.03 * S(t * 4), tz: -0.06 + 0.04 * S(t * 4),
    aRz: 2.3 + 0.08 * S(t * 4), aRx: -0.2, eRz: 0.5 + 0.45 * S(t * 14),
    aLz: -0.2, eLz: 0.3, hLz: -0.12 * pulse(t * 4), kL: 0.3 * pulse(t * 4),
  }),
  talk: (t) => ({
    y: 0.025 * S(t * 5.7), tz: 0.04 * S(t * 2.8),
    aRz: 0.35 + 0.25 * S(t * 2.9), aRx: -0.3, eRx: -0.7 - 0.5 * pulse(t * 2.9 + 1), eRz: -0.2,
    aLz: -0.35 - 0.25 * S(t * 2.9 + 1.7), aLx: -0.3, eLx: -0.7 - 0.5 * pulse(t * 2.9 + 2.7), eLz: 0.2,
    kR: 0.25 * pulse(t * 5.8),
  }),
  think: (t) => ({
    yaw: 0.45 * S(t * 2.4), tz: 0.06 * S(t * 2.4), ex: 0.12 * S(t * 2.4), ey: 0.07,
    aRz: 2.5, aRx: -0.3, eRz: 1.3 + 0.1 * S(t * 9),
    aLz: -0.5, eLz: 1.9, kL: 0.2 * pulse(t * 5), kR: 0.2 * pulse(t * 5 + PI),
  }),
  confused: (t) => ({
    tz: -0.13, ex: -0.08, ey: 0.05,
    aLz: -2.55, eLz: -(0.7 + 0.35 * S(t * 22)),
    aRz: 0.7 + 0.15 * S(t * 4.5), aRx: -0.4, eRz: 0.6,
    kR: 0.3 * pulse(t * 18),
  }),
  point: (t) => ({
    yaw: 0.3, tz: -0.07, ex: 0.12,
    aRz: PI / 2 + 0.05 * S(t * 9), eRz: 0,
    aLz: -0.45, eLz: 1.9, hLx: 0.15, kL: 0.3,
  }),
  happy: (t) => {
    const p = (t % 0.9) / 0.9;
    const h = p < 0.6 ? S((p / 0.6) * PI) : 0;
    const land = p >= 0.6 ? S(((p - 0.6) / 0.4) * PI) : 0;
    return {
      y: 0.5 * h, legsY: 0.5 * h, sq: 0.06 * h - 0.1 * land, yaw: 0.25 * S(t * 3.5),
      aLz: -2.5 - 0.2 * S(t * 14), aRz: 2.5 + 0.2 * S(t * 14), eLz: -0.3, eRz: 0.3,
      hLx: -0.5 * h, hRx: -0.5 * h, kL: 1.1 * h + 0.4 * land, kR: 1.1 * h + 0.4 * land,
    };
  },
  dance: (t) => {
    const f = (t * TAU) / 0.9;
    const b = S(2 * f);
    return {
      y: 0.1 * Math.abs(b), legsY: 0.05 * Math.abs(b), tz: 0.16 * S(f), yaw: 0.5 * S(f),
      aLz: -1.7 - 1.0 * b, aRz: 1.7 - 1.0 * b, eLz: -0.5 * b, eRz: 0.5 * b,
      hLz: -0.35 * Math.max(0, b), hRz: 0.35 * Math.max(0, -b), kL: 0.5 * Math.max(0, b), kR: 0.5 * Math.max(0, -b),
    };
  },
};

const ACTS: Record<string, [number, PoseFn]> = {
  hop: [1, (τ) => {
    const h = Math.max(0, S(τ * TAU * 2));
    return { y: 0.3 * h, legsY: 0.3 * h, sq: 0.05 * h, kL: 0.8 * h, kR: 0.8 * h, hLx: -0.4 * h, hRx: -0.4 * h, aLz: -0.2 - 0.7 * h, aRz: 0.2 + 0.7 * h };
  }],
  look: [2.2, (τ) => {
    const w = S((τ / 2.2) * PI);
    return { yaw: 0.8 * S((τ * TAU) / 2.2), aRz: 2.4 * w, eRz: 1.4 * w, ey: 0.05 * w };
  }],
  spin: [1.2, (τ) => {
    const p = τ / 1.2;
    const e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
    return { yaw: e * TAU, y: 0.15 * S(p * PI), legsY: 0.15 * S(p * PI), aLz: -1.0 * S(p * PI), aRz: 1.0 * S(p * PI) };
  }],
  stretch: [1.6, (τ) => {
    const w = S((τ / 1.6) * PI);
    return { aLz: -2.9 * w, aRz: 2.9 * w, eLz: 0, eRz: 0, sq: 0.09 * w, y: 0.06 * w };
  }],
  wave: [1.4, (τ) => {
    const w = Math.min(1, S((τ / 1.4) * PI) * 1.6);
    return { aRz: 2.3 * w, eRz: w * (0.5 + 0.45 * S(τ * 14)), tz: -0.05 * w };
  }],
  tap: [1.6, (τ) => {
    const w = Math.min(1, S((τ / 1.6) * PI) * 2);
    return { aRz: 0.5 * w, eRz: -1.9 * w, kR: w * (0.15 + 0.35 * pulse(τ * 24)), hRx: -0.1 * w, tz: 0.03 * S(τ * 12) };
  }],
  wiggle: [1.4, (τ) => {
    const w = S((τ / 1.4) * PI);
    return { tz: 0.14 * S(τ * 14) * w, yaw: 0.3 * S(τ * 7) * w, aLz: -(0.4 + 0.8 * pulse(τ * 14)) * w, aRz: (0.4 + 0.8 * pulse(τ * 14 + PI)) * w };
  }],
};
const ACT_NAMES = Object.keys(ACTS);

function letterTexture(badge: boolean) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  if (badge) {
    g.fillStyle = '#2B2F36'; g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fill();
    g.fillStyle = '#1F9E4A'; g.beginPath(); g.arc(64, 64, 56, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 46, 0, TAU); g.fill();
  }
  g.fillStyle = badge ? '#1F9E4A' : '#fff';
  g.font = `800 ${badge ? 78 : 96}px "Be Vietnam Pro", system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('P', 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Egg profile: horizontal scale at height y (unit body), big end at the bottom near the feet */
const egg = (y: number) => 1 - 0.14 * y;
const onSphere = (phi: number, theta: number, r = 1) => {
  const k = egg(C(theta));
  return new THREE.Vector3(-C(phi) * S(theta) * r * k, C(theta) * r, S(phi) * S(theta) * r * k);
};
/** Bends a geometry built on the unit sphere into the egg shape. */
function eggify<T extends THREE.BufferGeometry>(geo: T, radius = 1): T {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = egg(p.getY(i) / radius);
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}
const Z = new THREE.Vector3(0, 0, 1);
function stick(obj: THREE.Object3D, phi: number, theta: number, r: number) {
  const p = onSphere(phi, theta, r);
  obj.position.copy(p);
  obj.quaternion.setFromUnitVectors(Z, p.clone().normalize());
}

function buildNavi() {
  // Glossy molded plastic: soft diffuse + clear coat that picks up the environment reflections
  const plastic = (color: number, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.2, ...extra });
  const basic = (color: number, extra: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material) => new THREE.Mesh(geo, mat);
  const white = plastic(WHITE), green = plastic(GREEN), greenD = plastic(GREEN_D);

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = -1.2;
  root.add(body);
  const inner = new THREE.Group();
  inner.position.y = 1.2;
  body.add(inner);
  const shell = new THREE.Group();
  shell.scale.set(1, 1.22, 0.95);
  inner.add(shell);

  const SEAM = Math.acos(-0.45);
  shell.add(new THREE.Mesh(eggify(new THREE.SphereGeometry(1, 64, 40, 0, TAU, 0, SEAM)), white));
  shell.add(new THREE.Mesh(eggify(new THREE.SphereGeometry(1, 64, 40, 0, TAU, SEAM, PI - SEAM)), green));
  const band = (y: number, tube: number) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.sqrt(1 - y * y) * egg(y) + 0.005, tube, 8, 64), plastic(INK, { clearcoat: 0 }));
    ring.rotation.x = PI / 2;
    ring.position.y = y;
    shell.add(ring);
  };
  band(-0.45, 0.022);

  band(-0.16, 0.016); // neck line under the face

  // Face screen: a rounded rectangle laid out flat in x/y, then wrapped onto the body so it reads as a rectangle, not a trapezoid
  const FACE = { x: 0.64, y0: -0.04, y1: 0.5, r: 0.16 };
  const faceTex = (() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!;
    const rr = (inset: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(inset, inset, c.width - inset * 2, c.height - inset * 2, (FACE.r / (FACE.y1 - FACE.y0)) * c.height - inset);
      g.fill();
    };
    rr(1, '#8f98a3');
    rr(6, '#1c2027');
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const faceGeo = new THREE.PlaneGeometry(FACE.x * 2, FACE.y1 - FACE.y0, 32, 16);
  const fp = faceGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const t = (fp.getY(i) + (FACE.y1 - FACE.y0) / 2) / (FACE.y1 - FACE.y0); // 0 bottom → 1 top
    const x = fp.getX(i) * (1 - 0.12 * t), y = fp.getY(i) + (FACE.y0 + FACE.y1) / 2; // slightly wider at the bottom
    const R = Math.sqrt(1 - y * y) * egg(y); // body radius at this height
    fp.setXYZ(i, x * 1.012, y * 1.012, Math.sqrt(Math.max(0, R * R - x * x)) * 1.012);
  }
  faceGeo.computeVertexNormals();
  shell.add(new THREE.Mesh(faceGeo, plastic(WHITE, { map: faceTex, alphaTest: 0.5, roughness: 0.6, clearcoat: 0, envMapIntensity: 0.1 })));

  const front = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
  const eyeMat = basic(EYE, front);
  const glowMat = basic(EYE, { transparent: true, opacity: 0.25, depthWrite: false, ...front });
  const makeEye = () => {
    const g = new THREE.Group();
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.065, 8, 24, PI), glowMat);
    const e = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 24, PI), eyeMat);
    e.position.z = 0.004;
    g.add(glow, e);
    shell.add(g);
    return g;
  };
  const eyes = [makeEye(), makeEye()];
  const happyEyes = [0, 1].map((i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.027, 8, 20, PI), eyeMat);
    stick(m, PI / 2 + (i ? 0.25 : -0.25), 1.33, 1.02);
    shell.add(m);
    return m;
  });
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 20, PI), eyeMat);
  stick(smile, PI / 2, 1.43, 1.03);
  smile.rotateZ(PI);
  shell.add(smile);
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), eyeMat);
  stick(mouth, PI / 2, 1.42, 1.03);
  mouth.scale.set(1, 0.7, 0.3);
  shell.add(mouth);
  const cheeks = [0, 1].map((i) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), basic(0xff8fb1, { transparent: true, opacity: 0.75 }));
    stick(m, PI / 2 + (i ? 0.45 : -0.45), 1.4, 1.025);
    shell.add(m);
    return m;
  });

  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), plastic(WHITE, { map: letterTexture(true), transparent: true, ...front }));
  stick(badge, PI / 2 + 0.42, 1.8, 1.01);
  shell.add(badge);

  // Cap: cotton baseball cap, crown seated on the top of the head, worn straight
  const fabricTex = (seams: boolean) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    // weave: fine random speckle reads as cloth up close and as a soft matte tone from afar
    for (let i = 0; i < 9000; i++) {
      const v = 215 + Math.floor(Math.random() * 40);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 1);
    }
    if (seams) {
      // six crown panels: a stitched seam on every meridian
      for (let k = 0; k < 6; k++) {
        const x = (k * c.width) / 6 + c.width / 12;
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(x - 1.5, 0, 3, c.height);
        g.fillStyle = 'rgba(255,255,255,0.5)';
        for (let y = 0; y < c.height; y += 9) {
          g.fillRect(x - 6, y, 2, 5);
          g.fillRect(x + 4, y, 2, 5);
        }
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const fabric = (color: number, seams: boolean) => {
    const map = fabricTex(seams);
    return new THREE.MeshPhysicalMaterial({
      color, map, bumpMap: map, bumpScale: 0.6,
      roughness: 0.95, metalness: 0, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(0x4fae6e),
    });
  };
  const CAP_COLOR = 0x157a37;
  const CROWN = 0.5;
  const cap = new THREE.Group();
  cap.position.y = 0.82; // head radius here ≈ CROWN, so the rim sits on the head
  shell.add(cap);
  const crown = part(new THREE.SphereGeometry(CROWN, 48, 24, 0, TAU, 0, PI / 2), fabric(CAP_COLOR, true));
  crown.scale.y = 0.85;
  cap.add(crown);
  // Bill: front half-ellipse, flat where it joins the crown and curving down toward the tip like a worn-in cap
  const billGeo = new THREE.CylinderGeometry(1, 1, 0.045, 48, 1, false, -PI / 2, PI);
  const bp = billGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i) * 0.48, z = bp.getZ(i) * 0.82;
    bp.setXYZ(i, x, bp.getY(i) - 0.6 * x * x * (z / 0.82), z);
  }
  billGeo.computeVertexNormals();
  const brim = part(billGeo, fabric(CAP_COLOR, false));
  brim.position.set(0, 0.0, 0.24);
  brim.rotation.x = 0.12;
  cap.add(brim);
  const button = part(new THREE.SphereGeometry(0.06, 16, 10), fabric(CAP_COLOR, false));
  button.position.y = CROWN * 0.85;
  cap.add(button);
  const letter = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), basic(WHITE, { map: letterTexture(false), transparent: true, depthWrite: false }));
  letter.position.set(0, 0.22, 0.445);
  letter.rotation.x = -0.62;
  cap.add(letter);

  const makeArm = (side: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.97 * side, -0.02, 0);
    const upper = part(new THREE.CapsuleGeometry(0.14, 0.3, 4, 12), white);
    upper.position.y = -0.2;
    const elbow = new THREE.Group();
    elbow.position.y = -0.42;
    const fore = part(new THREE.CapsuleGeometry(0.13, 0.26, 4, 12), white);
    fore.position.y = -0.18;
    const hand = part(new THREE.SphereGeometry(0.19, 16, 12), green);
    hand.position.y = -0.42;
    const finger = part(new THREE.CapsuleGeometry(0.06, 0.16, 4, 8), green);
    finger.position.set(0, -0.62, 0.04);
    elbow.add(fore, hand, finger);
    shoulder.add(upper, elbow);
    inner.add(shoulder);
    return { shoulder, elbow, finger };
  };
  const armL = makeArm(-1), armR = makeArm(1);
  armL.finger.visible = false;

  const legs = new THREE.Group();
  root.add(legs);
  const makeLeg = (side: 1 | -1) => {
    const hip = new THREE.Group();
    hip.position.set(0.4 * side, -0.95, 0);
    const thigh = part(new THREE.CapsuleGeometry(0.17, 0.12, 4, 12), green);
    thigh.position.y = -0.12;
    const knee = new THREE.Group();
    knee.position.y = -0.26;
    const shin = part(new THREE.CapsuleGeometry(0.16, 0.1, 4, 12), green);
    shin.position.y = -0.1;
    const foot = part(new THREE.SphereGeometry(0.21, 16, 12), greenD);
    foot.scale.set(1.05, 0.6, 1.45);
    foot.position.set(0, -0.28, 0.1);
    knee.add(shin, foot);
    hip.add(thigh, knee);
    legs.add(hip);
    return { hip, knee };
  };
  const legL = makeLeg(-1), legR = makeLeg(1);

  const sc = document.createElement('canvas');
  sc.width = sc.height = 64;
  const sg = sc.getContext('2d')!;
  const rg = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(0,0,0,0.28)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = rg;
  sg.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -PI / 2;
  shadow.position.y = -1.62;

  return { root, body, shell, eyes, happyEyes, smile, mouth, cheeks, armL, armR, legs, legL, legR, shadow };
}

export default function Navi({
  state = 'idle', size = 200, mouth = 0, gaze = null, facing = 'right', fidget = true, className = '', placeholder,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  // Ready per size: a size change rebuilds the scene, and the placeholder covers that gap too
  const [readySize, setReadySize] = useState<number | null>(null);
  const ready = readySize === size;
  const live = useRef({ state, mouth, gaze, facing, fidget });
  live.current = { state, mouth, gaze, facing, fidget };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let raf = 0;
    let teardown = () => {};
    // Start-up (context, env map, model, shaders) ran as one 1–4 s task; yielding between steps and linking shaders
    // with compileAsync (KHR_parallel_shader_compile) keeps the page responsive while Navi loads.
    const yieldTask = () => new Promise<void>((r) => setTimeout(r, 0));

    const init = async () => {
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        return;
      }
      // Release the GL context now: Chrome keeps only ~16 live contexts and GC frees them late
      const release = () => {
        renderer.dispose();
        renderer.forceContextLoss();
      };
      teardown = release;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.toneMapping = THREE.NeutralToneMapping; // keeps the brand green saturated, ACES washes it out
      renderer.setSize(size, size * ASPECT, false);
      renderer.domElement.className = 'navi-canvas';
      await yieldTask();
      if (cancelled) return;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(30, 1 / ASPECT, 0.1, 50);
      camera.position.set(0, 1.1, 9.5);
      camera.lookAt(0, 0.2, 0);
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      teardown = () => {
        envMap.dispose();
        pmrem.dispose();
        release();
      };
      await yieldTask();
      if (cancelled) return;
      scene.environment = envMap;
      scene.environmentIntensity = 0.55;
      scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 0.6));
      const sun = new THREE.DirectionalLight(0xffffff, 1.6);
      sun.position.set(-3, 5, 6);
      scene.add(sun);

      const m = buildNavi();
      scene.add(m.root, m.shadow);
      await yieldTask();
      if (cancelled) return;
      await renderer.compileAsync(scene, camera);
      if (cancelled) return;
      host.prepend(renderer.domElement);

      const pose = { ...Object.fromEntries(KEYS.map((k) => [k, 0])), ...REST } as Pose;
      let cursorX = 0, cursorY = 0;
      const onMove = (e: MouseEvent) => {
        const r = host.getBoundingClientRect();
        cursorX = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 300));
        cursorY = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height * 0.4)) / 300));
      };
      window.addEventListener('mousemove', onMove);

      let act: { name: string; start: number } | null = null;
      let nextAct = 1.5 + Math.random() * 2;
      let blinkAt = 2 + Math.random() * 3, blinkEnd = 0;
      const t0 = performance.now();
      let last = 0;
      // Reduced motion: one still pose per state/facing, redrawn only when the props change (WCAG 2.3.3)
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      let drawn = '';

      const frame = () => {
        raf = requestAnimationFrame(frame);
        const { state: st, mouth: mo, gaze: gz, facing: fc, fidget: fd } = live.current;
        if (reduced) {
          const key = `${st}|${fc}|${mo}|${gz}`;
          if (key === drawn) return;
          drawn = key;
        }
        const t = reduced ? 0 : (performance.now() - t0) / 1000;
        const dt = Math.min(0.05, t - last);
        last = t;

        // The walk cycle has no neutral frame, so a reduced-motion walker just stands, still turned the right way
        const still = reduced && st === 'walk' ? {} : POSES[st](t);
        const target = { ...pose, ...Object.fromEntries(KEYS.map((k) => [k, 0])), ...REST, ...still } as Pose;

        if (st === 'idle' && fd && !reduced) {
          if (!act && t > nextAct) act = { name: ACT_NAMES[Math.floor(Math.random() * ACT_NAMES.length)], start: t };
          if (act) {
            const [dur, fn] = ACTS[act.name];
            const τ = t - act.start;
            if (τ > dur) { act = null; nextAct = t + 1.2 + Math.random() * 2.6; } else Object.assign(target, fn(τ));
          }
        } else {
          act = null;
          nextAct = t + 2;
        }

        const walking = st === 'walk';
        target.yaw += walking ? WALK_YAW[fc] : fc === 'left' ? -0.35 : 0.22;
        if (gz) { target.ex += gz[0] / 40; target.ey -= gz[1] / 60; }
        else if (!walking && !reduced && st !== 'think' && st !== 'point') {
          target.ex += 0.14 * cursorX;
          target.ey -= 0.08 * cursorY;
          if (!act) target.yaw += 0.25 * cursorX;
        }

        const kFast = reduced ? 1 : 1 - Math.exp(-dt * 16), kYaw = reduced ? 1 : 1 - Math.exp(-dt * 7);
        while (pose.yaw - target.yaw > PI) pose.yaw -= TAU;
        while (pose.yaw - target.yaw < -PI) pose.yaw += TAU;
        for (const k of KEYS) pose[k] += (target[k] - pose[k]) * (k === 'yaw' ? kYaw : kFast);

        m.root.rotation.y = pose.yaw;
        m.body.position.y = -1.2 + pose.y;
        m.body.rotation.set(pose.tx, 0, pose.tz);
        m.shell.scale.set(1 - pose.sq * 0.5, 1.22 * (1 + pose.sq), 0.95 * (1 - pose.sq * 0.5));
        m.shell.position.y = 1.22 * pose.sq;
        m.legs.position.y = pose.legsY;
        m.armL.shoulder.rotation.set(pose.aLx, 0, pose.aLz);
        m.armL.elbow.rotation.set(pose.eLx, 0, pose.eLz);
        m.armR.shoulder.rotation.set(pose.aRx, 0, pose.aRz);
        m.armR.elbow.rotation.set(pose.eRx, 0, pose.eRz);
        m.legL.hip.rotation.set(pose.hLx, 0, pose.hLz);
        m.legL.knee.rotation.x = pose.kL;
        m.legR.hip.rotation.set(pose.hRx, 0, pose.hRz);
        m.legR.knee.rotation.x = pose.kR;
        m.shadow.scale.setScalar(1 - 0.5 * Math.max(pose.y, pose.legsY));

        if (!reduced && t > blinkAt) { blinkEnd = t + 0.13; blinkAt = t + 2.2 + Math.random() * 3.8; }
        const blink = t < blinkEnd ? 0.1 : 1;
        m.eyes.forEach((e, i) => {
          stick(e, PI / 2 + (i ? 0.26 : -0.26) + pose.ex, 1.33 - pose.ey, 1.025);
          e.scale.y = blink;
        });
        const joyful = st === 'happy' || st === 'dance' || act?.name === 'stretch';
        const smiling = joyful || st === 'wave' || act?.name === 'wave';
        m.eyes.forEach((e) => (e.visible = !joyful));
        m.happyEyes.forEach((e) => (e.visible = joyful));
        m.cheeks.forEach((c) => (c.visible = smiling));
        m.smile.visible = st !== 'talk' && st !== 'confused';
        m.mouth.visible = st === 'talk';
        m.mouth.scale.y = 0.15 + 0.85 * Math.max(0, Math.min(1, mo));
        m.armR.finger.visible = st === 'point';

        renderer.render(scene, camera);
      };
      frame();
      setReadySize(size);

      teardown = () => {
        window.removeEventListener('mousemove', onMove);
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            const mat = o.material as THREE.MeshBasicMaterial;
            mat.map?.dispose();
            mat.dispose();
          }
        });
        envMap.dispose();
        pmrem.dispose();
        release();
        renderer.domElement.remove();
      };
    };
    init().catch(() => {});

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      teardown();
    };
  }, [size]);

  return (
    <div ref={hostRef} className={`navi s-${state} ${className}`} style={{ width: size, height: size * ASPECT }}>
      {!ready && placeholder && <img src={placeholder} alt="" style={{ width: size * 0.8 }} />}
      <svg className="navi-fx-layer" viewBox="-12 -16 244 276" aria-label={`Navi: ${state}`} role="img">
        <g className="navi-fx navi-fx-think">
          <circle cx="156" cy="40" r="4" fill="#fff" stroke="#2B2F36" strokeWidth="2.5" />
          <circle cx="167" cy="25" r="6" fill="#fff" stroke="#2B2F36" strokeWidth="2.5" />
          <rect x="172" y="-12" width="54" height="28" rx="14" fill="#fff" stroke="#2B2F36" strokeWidth="3" />
          {[187, 199, 211].map((cx, i) => (
            <circle key={cx} className="navi-dot" cx={cx} cy="2" r="3.5" fill="#2B2F36" style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </g>
        <g className="navi-fx navi-fx-confused" fontWeight="800">
          <text className="navi-q" x="12" y="44" fontSize="30" fill="#2F8CFF">?</text>
          <text className="navi-q" x="176" y="22" fontSize="36" fill="#2B2F36">?</text>
          <text className="navi-q" x="198" y="66" fontSize="22" fill="#2F8CFF">?</text>
        </g>
        <g className="navi-fx navi-fx-happy" fill="#FFC83D" stroke="#2B2F36" strokeWidth="2" strokeLinejoin="round">
          {[[16, 80, 10], [206, 84, 8], [196, 10, 11], [26, 10, 7]].map(([x, y, r]) => (
            <path key={x} className="navi-spark" d={`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`} />
          ))}
        </g>
      </svg>
    </div>
  );
}
