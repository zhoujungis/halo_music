// 标准 ISO/IEC 18004 QR Code 生成器（Byte 模式，ECC-M，支持 Version 1–5）。

const ECC_M_SPEC = [
  null,
  { version: 1, size: 21, dataCodewords: 16, blocks: 1, blockData: 16, ecPerBlock: 10, align: [] },
  { version: 2, size: 25, dataCodewords: 28, blocks: 1, blockData: 28, ecPerBlock: 16, align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, blocks: 1, blockData: 44, ecPerBlock: 26, align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, blocks: 2, blockData: 32, ecPerBlock: 18, align: [6, 26] },
  { version: 5, size: 37, dataCodewords: 86, blocks: 2, blockData: 43, ecPerBlock: 24, align: [6, 30] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data, 0);
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i];
    if (coef === 0) continue;
    for (let j = 1; j < gen.length; j += 1) {
      res[i + j] ^= gfMul(gen[j], coef);
    }
  }
  return res.slice(data.length);
}

function pushBits(bits, value, count) {
  for (let i = count - 1; i >= 0; i -= 1) {
    bits.push((value >>> i) & 1);
  }
}

function encodeDataBytes(text) {
  const bytes = new TextEncoder().encode(String(text || ""));
  const spec = ECC_M_SPEC.find((s) => s && bytes.length <= s.dataCodewords - 2);
  if (!spec) throw new RangeError("QR payload exceeds supported Version 1-5 ECC-M capacity");

  const bits = [];
  pushBits(bits, 0b0100, 4); // Byte mode
  pushBits(bits, bytes.length, 8);
  for (const b of bytes) pushBits(bits, b, 8);

  const maxBits = spec.dataCodewords * 8;
  const termBits = Math.min(4, maxBits - bits.length);
  pushBits(bits, 0, termBits);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    codewords.push(byte);
  }
  const pads = [0xec, 0x11];
  for (let p = 0; codewords.length < spec.dataCodewords; p ^= 1) {
    codewords.push(pads[p]);
  }

  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < spec.blocks; b += 1) {
    const start = b * spec.blockData;
    const block = Uint8Array.from(codewords.slice(start, start + spec.blockData));
    dataBlocks.push(block);
    ecBlocks.push(rsComputeEc(block, spec.ecPerBlock));
  }

  const interleaved = [];
  for (let i = 0; i < spec.blockData; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) interleaved.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) interleaved.push(ecBlocks[b][i]);
  }
  return { spec, codewords: interleaved };
}

function createEmptyGrid(size) {
  return {
    size,
    modules: Array.from({ length: size }, () => new Uint8Array(size)),
    isFunc: Array.from({ length: size }, () => new Uint8Array(size)),
  };
}

function setFunc(grid, x, y, dark) {
  grid.modules[y][x] = dark ? 1 : 0;
  grid.isFunc[y][x] = 1;
}

function placeFinder(grid, cx, cy) {
  for (let dy = -4; dy <= 4; dy += 1) {
    for (let dx = -4; dx <= 4; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= grid.size || y >= grid.size) continue;
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      const dark = dist !== 2 && dist !== 4;
      setFunc(grid, x, y, dark);
    }
  }
}

function placeAlignment(grid, cx, cy) {
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      setFunc(grid, cx + dx, cy + dy, dist !== 1);
    }
  }
}

function setupFunctionPatterns(grid, spec) {
  const s = grid.size;
  placeFinder(grid, 3, 3);
  placeFinder(grid, s - 4, 3);
  placeFinder(grid, 3, s - 4);

  for (let i = 8; i < s - 8; i += 1) {
    const dark = i % 2 === 0;
    if (!grid.isFunc[6][i]) setFunc(grid, i, 6, dark);
    if (!grid.isFunc[i][6]) setFunc(grid, 6, i, dark);
  }

  for (const ry of spec.align) {
    for (const rx of spec.align) {
      if (grid.isFunc[ry][rx]) continue;
      placeAlignment(grid, rx, ry);
    }
  }

  // Dark module & reserve format areas
  setFunc(grid, 8, 4 * spec.version + 9, true);
  for (let i = 0; i < 9; i += 1) {
    if (!grid.isFunc[8][i]) setFunc(grid, i, 8, false);
    if (!grid.isFunc[i][8]) setFunc(grid, 8, i, false);
  }
  for (let i = 0; i < 8; i += 1) {
    if (!grid.isFunc[8][s - 1 - i]) setFunc(grid, s - 1 - i, 8, false);
    if (!grid.isFunc[s - 1 - i][8]) setFunc(grid, 8, s - 1 - i, false);
  }
}

function formatInfoBits(mask) {
  const data = (0b00 << 3) | (mask & 7); // ECC-M = 00
  let rem = data << 10;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function writeFormatInfo(grid, mask) {
  const bits = formatInfoBits(mask);
  const s = grid.size;
  for (let i = 0; i < 15; i += 1) {
    // bit 14 (MSB) -> (0, 8) and (8, s - 1); bit 0 (LSB) -> (8, 0) and (s - 1, 8)
    const bitIndex = 14 - i;
    const dark = Boolean((bits >>> bitIndex) & 1);

    // Copy 1 (top-left around finder)
    if (i < 6) grid.modules[8][i] = dark ? 1 : 0;
    else if (i < 8) grid.modules[8][i + 1] = dark ? 1 : 0;
    else if (i === 8) grid.modules[7][8] = dark ? 1 : 0;
    else grid.modules[14 - i][8] = dark ? 1 : 0;

    // Copy 2 (bottom-left vertical 7 bits + top-right horizontal 8 bits)
    if (i < 7) grid.modules[s - 1 - i][8] = dark ? 1 : 0;
    else grid.modules[8][s - 15 + i] = dark ? 1 : 0;
  }
}

function placeDataBits(grid, codewords, mask) {
  const s = grid.size;
  const bits = [];
  for (const byte of codewords) pushBits(bits, byte, 8);
  let bitIdx = 0;
  let up = true;

  for (let right = s - 1; right >= 1; right -= 2) {
    if (right === 6) right -= 1;
    for (let step = 0; step < s; step += 1) {
      const y = up ? s - 1 - step : step;
      for (let colOffset = 0; colOffset < 2; colOffset += 1) {
        const x = right - colOffset;
        if (grid.isFunc[y][x]) continue;
        const bit = bitIdx < bits.length ? bits[bitIdx++] : 0;
        const flip = shouldInvertMask(mask, x, y);
        grid.modules[y][x] = bit ^ (flip ? 1 : 0);
      }
    }
    up = !up;
  }
}

function shouldInvertMask(mask, x, y) {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

function penaltyScore(grid) {
  const s = grid.size;
  const m = grid.modules;
  let score = 0;

  // Rule 1: 5+ consecutive same-color modules
  for (let y = 0; y < s; y += 1) {
    let runColor = m[y][0];
    let runLen = 1;
    for (let x = 1; x < s; x += 1) {
      if (m[y][x] === runColor) runLen += 1;
      else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = m[y][x];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let x = 0; x < s; x += 1) {
    let runColor = m[0][x];
    let runLen = 1;
    for (let y = 1; y < s; y += 1) {
      if (m[y][x] === runColor) runLen += 1;
      else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = m[y][x];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks
  for (let y = 0; y < s - 1; y += 1) {
    for (let x = 0; x < s - 1; x += 1) {
      const sum = m[y][x] + m[y][x + 1] + m[y + 1][x] + m[y + 1][x + 1];
      if (sum === 0 || sum === 4) score += 3;
    }
  }

  // Rule 3: 1:1:3:1:1 with quiet patterns
  const matchPattern = (arr) => {
    for (let i = 0; i <= arr.length - 11; i += 1) {
      const slice = arr.slice(i, i + 11);
      const p1 = "10111010000";
      const p2 = "00001011101";
      const str = slice.join("");
      if (str === p1 || str === p2) score += 40;
    }
  };
  for (let y = 0; y < s; y += 1) matchPattern(Array.from(m[y]));
  for (let x = 0; x < s; x += 1) {
    const col = [];
    for (let y = 0; y < s; y += 1) col.push(m[y][x]);
    matchPattern(col);
  }

  // Rule 4: dark ratio balance
  let dark = 0;
  for (let y = 0; y < s; y += 1) {
    for (let x = 0; x < s; x += 1) dark += m[y][x];
  }
  const pct = (dark * 100) / (s * s);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;

  return score;
}

export function encodeQrMatrix(text) {
  const { spec, codewords } = encodeDataBytes(text);
  let bestGrid = null;
  let bestScore = Infinity;

  for (let mask = 0; mask < 8; mask += 1) {
    const grid = createEmptyGrid(spec.size);
    setupFunctionPatterns(grid, spec);
    placeDataBits(grid, codewords, mask);
    writeFormatInfo(grid, mask);
    const score = penaltyScore(grid);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = grid;
    }
  }
  return bestGrid.modules.map((row) => Array.from(row, (v) => v === 1));
}
