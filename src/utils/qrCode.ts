/**
 * Pure TypeScript ISO/IEC 18004 QR Code encoder (Byte mode, Error Correction Level M, Versions 1–15).
 * Generates real, scannable QR matrices with standard finder patterns, alignment patterns,
 * timing patterns, Reed-Solomon ECC, BCH format info, and minimum-penalty data masking.
 */

interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  /** Data codewords of each Reed-Solomon block, in order (ISO/IEC 18004 Table 9, level M). */
  blockData: number[];
  /** Row/column centres of alignment patterns (ISO/IEC 18004 Annex E). */
  alignment: number[];
}

// [version, ecPerBlock, group1 blocks, group1 data, group2 blocks, group2 data, alignment centres]
const LEVEL_M: Array<[number, number, number, number, number, number, number[]]> = [
  [1, 10, 1, 16, 0, 0, []],
  [2, 16, 1, 28, 0, 0, [6, 18]],
  [3, 26, 1, 44, 0, 0, [6, 22]],
  [4, 18, 2, 32, 0, 0, [6, 26]],
  [5, 24, 2, 43, 0, 0, [6, 30]],
  [6, 16, 4, 27, 0, 0, [6, 34]],
  [7, 18, 4, 31, 0, 0, [6, 22, 38]],
  [8, 22, 2, 38, 2, 39, [6, 24, 42]],
  [9, 22, 3, 36, 2, 37, [6, 26, 46]],
  [10, 26, 4, 43, 1, 44, [6, 28, 50]],
  [11, 30, 1, 50, 4, 51, [6, 30, 54]],
  [12, 22, 6, 36, 2, 37, [6, 32, 58]],
  [13, 22, 8, 37, 1, 38, [6, 34, 62]],
  [14, 24, 4, 40, 5, 41, [6, 26, 46, 66]],
  [15, 24, 5, 41, 5, 42, [6, 26, 48, 70]],
];

const VERSION_SPECS: QrVersionSpec[] = LEVEL_M.map(([version, ecPerBlock, b1, d1, b2, d2, alignment]) => {
  const blockData = [...new Array<number>(b1).fill(d1), ...new Array<number>(b2).fill(d2)];
  return {
    version,
    size: 17 + version * 4,
    dataCodewords: blockData.reduce((a, b) => a + b, 0),
    ecPerBlock,
    blockData,
    alignment,
  };
});

const charCountBits = (version: number) => (version < 10 ? 8 : 16);

/** 18-bit version information (BCH(18,6), generator 0x1F25), required from version 7. */
export function computeVersionBits(version: number): number {
  let rem = version << 12;
  for (let bit = 17; bit >= 12; bit--) {
    if ((rem >> bit) & 1) rem ^= 0x1f25 << (bit - 12);
  }
  return (version << 12) | rem;
}

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly: number[] = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return Uint8Array.from(poly);
}

function computeReedSolomonEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

export function computeFormatBits(maskPattern: number): number {
  // Error correction level M indicator = 0b00.
  const data = maskPattern & 0x07;
  let rem = data << 10;
  const poly = 0x537;
  for (let bit = 14; bit >= 10; bit--) {
    if ((rem >> bit) & 1) {
      rem ^= poly << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function selectVersion(byteLength: number): QrVersionSpec {
  for (const spec of VERSION_SPECS) {
    // Byte mode header: 4-bit mode indicator + 8-bit (v1-9) or 16-bit (v10+) character count.
    const maxBytes = Math.floor((spec.dataCodewords * 8 - 4 - charCountBits(spec.version)) / 8);
    if (byteLength <= maxBytes) {
      return spec;
    }
  }
  throw new Error(`QR payload (${byteLength} bytes) exceeds Version 15 EC Level M capacity.`);
}

function encodeDataCodewords(payload: Uint8Array, spec: QrVersionSpec): Uint8Array {
  const totalBits = spec.dataCodewords * 8;
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(payload.length, charCountBits(spec.version));
  for (const byte of payload) {
    pushBits(byte, 8);
  }

  // Terminator (up to 4 zero bits)
  const terminator = Math.min(4, totalBits - bits.length);
  for (let i = 0; i < terminator; i++) bits.push(0);

  // Align to 8-bit boundary
  while (bits.length % 8 !== 0) bits.push(0);

  // Pad codewords 0xEC / 0x11
  const out = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    out[i >> 3] = b;
  }
  const padBytes = [0xec, 0x11];
  for (let idx = bits.length >> 3, p = 0; idx < spec.dataCodewords; idx++, p++) {
    out[idx] = padBytes[p & 1];
  }
  return out;
}

function buildCodewordBitStream(payload: Uint8Array, spec: QrVersionSpec): number[] {
  const data = encodeDataCodewords(payload, spec);
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];

  let start = 0;
  for (const len of spec.blockData) {
    const blockData = data.subarray(start, start + len);
    start += len;
    dataBlocks.push(blockData);
    ecBlocks.push(computeReedSolomonEc(blockData, spec.ecPerBlock));
  }

  // Shorter blocks run out first; longer (group 2) blocks contribute their last codeword alone.
  const interleaved: number[] = [];
  const maxData = Math.max(...spec.blockData);
  for (let i = 0; i < maxData; i++) {
    for (const block of dataBlocks) if (i < block.length) interleaved.push(block[i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const block of ecBlocks) interleaved.push(block[i]);
  }

  const bits: number[] = [];
  for (const cw of interleaved) {
    for (let bit = 7; bit >= 0; bit--) {
      bits.push((cw >> bit) & 1);
    }
  }
  return bits;
}

function createFunctionGrid(spec: QrVersionSpec): {
  modules: boolean[][];
  isFunction: boolean[][];
} {
  const { size, alignment } = spec;
  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const isFunction = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));

  const setFn = (r: number, c: number, dark: boolean) => {
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const inBounds = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        setFn(r, c, inBounds && (inOuter || inInner));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  const last = alignment.length - 1;
  alignment.forEach((ar, i) => {
    alignment.forEach((ac, j) => {
      // The three corners that coincide with finder patterns carry no alignment pattern.
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFn(ar + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    });
  });

  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Reserve format info strips & dark module (4*version + 9, 8)
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      isFunction[8][i] = true;
      isFunction[i][8] = true;
    }
  }
  for (let i = size - 8; i < size; i++) {
    isFunction[8][i] = true;
    isFunction[i][8] = true;
  }
  setFn(size - 8, 8, true);

  if (spec.version >= 7) {
    const vbits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const dark = ((vbits >> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFn(b, a, dark);
      setFn(a, b, dark);
    }
  }

  return { modules, isFunction };
}

function shouldMask(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function applyFormatBits(modules: boolean[][], size: number, mask: number) {
  const fmt = computeFormatBits(mask);
  const bit = (idx: number) => ((fmt >> idx) & 1) === 1;

  // Around top-left finder
  const tlCoords: Array<[number, number]> = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  for (let i = 0; i < 15; i++) {
    const [r, c] = tlCoords[i];
    modules[r][c] = bit(14 - i);
  }

  // Split around bottom-left (bits 14..8) and top-right (bits 7..0)
  for (let i = 0; i < 7; i++) {
    modules[size - 1 - i][8] = bit(14 - i);
  }
  for (let i = 0; i < 8; i++) {
    modules[8][size - 8 + i] = bit(7 - i);
  }
}

function evaluatePenalty(modules: boolean[][], size: number): number {
  let penalty = 0;

  // Rule 1: 5+ same-color consecutive modules horizontally/vertically
  for (let r = 0; r < size; r++) {
    let runRow = 1;
    let runCol = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === modules[r][c - 1]) {
        runRow++;
      } else {
        if (runRow >= 5) penalty += 3 + (runRow - 5);
        runRow = 1;
      }
      if (modules[c][r] === modules[c - 1][r]) {
        runCol++;
      } else {
        if (runCol >= 5) penalty += 3 + (runCol - 5);
        runCol = 1;
      }
    }
    if (runRow >= 5) penalty += 3 + (runRow - 5);
    if (runCol >= 5) penalty += 3 + (runCol - 5);
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const color = modules[r][c];
      if (
        modules[r][c + 1] === color &&
        modules[r + 1][c] === color &&
        modules[r + 1][c + 1] === color
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 3: finder-like 1:1:3:1:1 patterns
  const matchPattern = (arr: boolean[], start: number): boolean => {
    const p1 = [true, false, true, true, true, false, true, false, false, false, false];
    const p2 = [false, false, false, false, true, false, true, true, true, false, true];
    let m1 = true;
    let m2 = true;
    for (let k = 0; k < 11; k++) {
      if (arr[start + k] !== p1[k]) m1 = false;
      if (arr[start + k] !== p2[k]) m2 = false;
    }
    return m1 || m2;
  };
  for (let i = 0; i < size; i++) {
    const colArr = modules.map((row) => row[i]);
    for (let j = 0; j <= size - 11; j++) {
      if (matchPattern(modules[i], j)) penalty += 40;
      if (matchPattern(colArr, j)) penalty += 40;
    }
  }

  // Rule 4: dark ratio balance
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const percent = (darkCount * 100) / (size * size);
  const k = Math.floor(Math.abs(percent - 50) / 5);
  penalty += k * 10;

  return penalty;
}

export interface QrMatrixResult {
  version: number;
  size: number;
  mask: number;
  modules: boolean[][];
}

/**
 * Encodes text into a valid ISO/IEC 18004 QR Code boolean matrix (true = dark module).
 */
export function encodeQrMatrix(value: string): QrMatrixResult {
  const payload = new TextEncoder().encode(value);
  const spec = selectVersion(payload.length);
  const bits = buildCodewordBitStream(payload, spec);
  const { modules: baseModules, isFunction } = createFunctionGrid(spec);

  // Place data bits along zig-zag scan before applying candidate masks.
  const dataModules = baseModules.map((row) => [...row]);
  let bitIdx = 0;
  let upward = true;
  for (let rightCol = spec.size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    for (let step = 0; step < spec.size; step++) {
      const r = upward ? spec.size - 1 - step : step;
      for (const c of [rightCol, rightCol - 1]) {
        if (!isFunction[r][c]) {
          dataModules[r][c] = bitIdx < bits.length ? bits[bitIdx] === 1 : false;
          bitIdx++;
        }
      }
    }
    upward = !upward;
  }

  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestMatrix: boolean[][] = dataModules;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = dataModules.map((row, r) =>
      row.map((val, c) => (isFunction[r][c] ? val : val !== shouldMask(mask, r, c)))
    );
    applyFormatBits(candidate, spec.size, mask);
    const score = evaluatePenalty(candidate, spec.size);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestMatrix = candidate;
    }
  }

  return {
    version: spec.version,
    size: spec.size,
    mask: bestMask,
    modules: bestMatrix,
  };
}

/**
 * Builds an SVG path `d` attribute combining all dark modules for sharp rendering.
 */
export function buildQrSvgPath(modules: boolean[][], quietZone = 4): string {
  const segments: string[] = [];
  for (let r = 0; r < modules.length; r++) {
    const row = modules[r];
    for (let c = 0; c < row.length; c++) {
      if (row[c]) {
        segments.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }
  return segments.join('');
}
