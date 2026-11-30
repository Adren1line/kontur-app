/**
 * io/dwg-bits.js
 *
 * Bit-level primitives of the DWG format (R13–R2000): bit stream writer and reader,
 * bit-coded numbers (BS, BL, BD, DD), modular chars/shorts, handle references, CRC-16.
 * Bits run most significant first inside each byte; multi-byte raw values are little-endian.
 */
/** CRC-16 used all over DWG (reflected polynomial 0xA001); seed 0xC0C1 for sections and objects. */
const DWG_CRC_T = (() => {
  const t = new Uint16Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xa001 : c >>> 1;
    t[i] = c;
  }
  return t;
})();
export function dwgCrc(seed, bytes, from = 0, to = bytes.length) {
  let dx = seed & 0xffff;
  for (let i = from; i < to; i++) dx = (dx >>> 8) ^ DWG_CRC_T[(bytes[i] ^ dx) & 0xff];
  return dx & 0xffff;
}

const F64 = new Float64Array(1),
  F64B = new Uint8Array(F64.buffer);

/** Growable bit stream writer. */
export class BitW {
  constructor(n = 4096) {
    this.b = new Uint8Array(n);
    this.p = 0; // bit position
  }
  grow(bits) {
    const need = (this.p + bits + 7) >> 3;
    if (need <= this.b.length) return;
    let n = this.b.length * 2;
    while (n < need) n *= 2;
    const nb = new Uint8Array(n);
    nb.set(this.b);
    this.b = nb;
  }
  get byte() {
    return this.p >> 3;
  }
  bit(v) {
    this.grow(1);
    const i = this.p >> 3,
      k = 7 - (this.p & 7);
    if (v) this.b[i] |= 1 << k;
    else this.b[i] &= ~(1 << k);
    this.p++;
  }
  bits(v, n) {
    for (let k = n - 1; k >= 0; k--) this.bit((v >>> k) & 1);
  }
  B(v) {
    this.bit(v ? 1 : 0);
  }
  BB(v) {
    this.bits(v & 3, 2);
  }
  RC(v) {
    if ((this.p & 7) === 0) {
      this.grow(8);
      this.b[this.p >> 3] = v & 255;
      this.p += 8;
    } else this.bits(v & 255, 8);
  }
  RS(v) {
    this.RC(v & 255);
    this.RC((v >>> 8) & 255);
  }
  RL(v) {
    v = v >>> 0;
    this.RC(v & 255);
    this.RC((v >>> 8) & 255);
    this.RC((v >>> 16) & 255);
    this.RC((v >>> 24) & 255);
  }
  RD(v) {
    F64[0] = +v || 0;
    for (let i = 0; i < 8; i++) this.RC(F64B[i]);
  }
  bytes(a) {
    for (const x of a) this.RC(x);
  }
  BS(v) {
    v &= 0xffff;
    if (v === 0) this.BB(2);
    else if (v === 256) this.BB(3);
    else if (v < 256) {
      this.BB(1);
      this.RC(v);
    } else {
      this.BB(0);
      this.RS(v);
    }
  }
  BL(v) {
    v = v >>> 0;
    if (v === 0) this.BB(2);
    else if (v < 256) {
      this.BB(1);
      this.RC(v);
    } else {
      this.BB(0);
      this.RL(v);
    }
  }
  BD(v) {
    v = +v || 0;
    if (v === 0 && !Object.is(v, -0)) this.BB(2);
    else if (v === 1) this.BB(1);
    else {
      this.BB(0);
      this.RD(v);
    }
  }
  /** Bit double with default: equal → 00, otherwise a full double (11). */
  DD(v, def) {
    v = +v || 0;
    if (v === def) this.BB(0);
    else {
      this.BB(3);
      this.RD(v);
    }
  }
  RD2(p) {
    this.RD(p[0]);
    this.RD(p[1]);
  }
  BD2(p) {
    this.BD(p[0]);
    this.BD(p[1]);
  }
  BD3(p) {
    this.BD(p[0]);
    this.BD(p[1]);
    this.BD(p[2] || 0);
  }
  /** Extrusion: R2000 — one bit when it is (0,0,1). */
  BE(x = 0, y = 0, z = 1) {
    if (x === 0 && y === 0 && z === 1) this.B(1);
    else {
      this.B(0);
      this.BD(x);
      this.BD(y);
      this.BD(z);
    }
  }
  /** Thickness: R2000 — one bit when 0. */
  BT(v) {
    if (!v) this.B(1);
    else {
      this.B(0);
      this.BD(v);
    }
  }
  CMC(i) {
    this.BS(i);
  }
  /** Text (R2000): BS length + 8-bit characters (no terminator). */
  TV(bytes) {
    this.BS(bytes.length);
    this.bytes(bytes);
  }
  /** Handle reference: code (4 bits), byte count (4 bits), value bytes big-endian. */
  H(code, v) {
    v = Math.max(0, Math.floor(v || 0));
    const bs = [];
    while (v > 0) {
      bs.unshift(v % 256);
      v = Math.floor(v / 256);
    }
    this.RC(((code & 15) << 4) | bs.length);
    this.bytes(bs);
  }
  /** Modular char (signed, little-endian 7-bit groups, 0x40 sign bit in the last byte). */
  MC(v) {
    const neg = v < 0;
    v = Math.abs(v);
    const g = [];
    do {
      g.push(v & 0x7f);
      v = Math.floor(v / 128);
    } while (v > 0);
    if (g[g.length - 1] & 0x40) g.push(0);
    if (neg) g[g.length - 1] |= 0x40;
    for (let i = 0; i < g.length; i++) this.RC(g[i] | (i < g.length - 1 ? 0x80 : 0));
  }
  /** Unsigned modular char (written so that a signed reader reads the same value). */
  UMC(v) {
    this.MC(Math.max(0, v));
  }
  /** Modular short (object sizes). */
  MS(v) {
    if (v > 0x7fff) {
      this.RS((v & 0x7fff) | 0x8000);
      this.RS(v >>> 15);
    } else this.RS(v);
  }
  align() {
    this.p = (this.p + 7) & ~7;
  }
  /** Writes v at a byte-aligned bit position without moving the cursor. */
  patchRL(bytePos, v) {
    const keep = this.p;
    this.p = bytePos * 8;
    this.RL(v);
    this.p = keep;
  }
  patchRLbits(bitPos, v) {
    const keep = this.p;
    this.p = bitPos;
    this.RL(v);
    this.p = keep;
  }
  out() {
    return this.b.slice(0, (this.p + 7) >> 3);
  }
}

/** Bit stream reader. */
export class BitR {
  constructor(bytes, bytePos = 0) {
    this.b = bytes;
    this.p = bytePos * 8;
  }
  get byte() {
    return this.p >> 3;
  }
  bit() {
    const i = this.p >> 3;
    if (i >= this.b.length) throw new Error('DWG: чтение за концом данных');
    const v = (this.b[i] >> (7 - (this.p & 7))) & 1;
    this.p++;
    return v;
  }
  bits(n) {
    let v = 0;
    for (let k = 0; k < n; k++) v = v * 2 + this.bit();
    return v;
  }
  B() {
    return this.bit();
  }
  BB() {
    return this.bits(2);
  }
  RC() {
    if ((this.p & 7) === 0) {
      const i = this.p >> 3;
      if (i >= this.b.length) throw new Error('DWG: чтение за концом данных');
      this.p += 8;
      return this.b[i];
    }
    return this.bits(8);
  }
  RS() {
    return this.RC() | (this.RC() << 8);
  }
  RSs() {
    const v = this.RS();
    return v & 0x8000 ? v - 0x10000 : v;
  }
  RL() {
    return (this.RC() | (this.RC() << 8) | (this.RC() << 16) | (this.RC() << 24)) >>> 0;
  }
  RD() {
    for (let i = 0; i < 8; i++) F64B[i] = this.RC();
    return F64[0];
  }
  BS() {
    switch (this.BB()) {
      case 0:
        return this.RS();
      case 1:
        return this.RC();
      case 2:
        return 0;
      default:
        return 256;
    }
  }
  BSs() {
    const v = this.BS();
    return v & 0x8000 ? v - 0x10000 : v;
  }
  BL() {
    switch (this.BB()) {
      case 0:
        return this.RL();
      case 1:
        return this.RC();
      case 2:
        return 0;
      default:
        throw new Error('DWG: неверный BL');
    }
  }
  BD() {
    switch (this.BB()) {
      case 0:
        return this.RD();
      case 1:
        return 1;
      case 2:
        return 0;
      default:
        throw new Error('DWG: неверный BD');
    }
  }
  DD(def) {
    const c = this.BB();
    if (c === 0) return def;
    if (c === 3) return this.RD();
    F64[0] = def;
    if (c === 1) for (let i = 0; i < 4; i++) F64B[i] = this.RC();
    else {
      F64B[4] = this.RC();
      F64B[5] = this.RC();
      for (let i = 0; i < 4; i++) F64B[i] = this.RC();
    }
    return F64[0];
  }
  RD2() {
    return [this.RD(), this.RD()];
  }
  BD2() {
    return [this.BD(), this.BD()];
  }
  BD3() {
    return [this.BD(), this.BD(), this.BD()];
  }
  BE() {
    return this.B() ? [0, 0, 1] : this.BD3();
  }
  BT() {
    return this.B() ? 0 : this.BD();
  }
  CMC() {
    return this.BSs();
  }
  TV() {
    const n = this.BS();
    const a = new Uint8Array(n);
    for (let i = 0; i < n; i++) a[i] = this.RC();
    return a;
  }
  H() {
    const c = this.RC();
    const code = c >> 4,
      n = c & 15;
    let v = 0;
    for (let i = 0; i < n; i++) v = v * 256 + this.RC();
    return { code, v };
  }
  MC() {
    let v = 0,
      sh = 1;
    for (let i = 0; i < 5; i++) {
      const c = this.RC();
      if (c & 0x80) {
        v += (c & 0x7f) * sh;
        sh *= 128;
      } else {
        const neg = c & 0x40;
        v += (c & 0x3f) * sh;
        return neg ? -v : v;
      }
    }
    return v;
  }
  UMC() {
    let v = 0,
      sh = 1;
    for (let i = 0; i < 8; i++) {
      const c = this.RC();
      v += (c & 0x7f) * sh;
      sh *= 128;
      if (!(c & 0x80)) break;
    }
    return v;
  }
  MS() {
    let v = 0,
      sh = 0;
    for (let i = 0; i < 4; i++) {
      const w = this.RS();
      v += (w & 0x7fff) * 2 ** sh;
      sh += 15;
      if (!(w & 0x8000)) break;
    }
    return v;
  }
  align() {
    this.p = (this.p + 7) & ~7;
  }
}

/** DWG lineweight index (0…23, 29 ByLayer, 30 ByBlock, 31 Default) ↔ 1/100 mm. */
const DWG_LW = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211];
export function lwIndex(v) {
  if (v == null || v === -1) return 29;
  if (v === -2) return 30;
  if (v === -3) return 31;
  const i = DWG_LW.indexOf(v);
  return i < 0 ? 31 : i;
}
export function lwValue(i) {
  i &= 31;
  if (i < 24) return DWG_LW[i];
  return i === 29 ? -1 : i === 30 ? -2 : -3;
}

/** Sentinels of the R13–R2000 file layout. */
export const DWG_SENT = {
  hdrEnd: [0x95, 0xa0, 0x4e, 0x28, 0x99, 0x82, 0x1a, 0xe5, 0x5e, 0x41, 0xe0, 0x5f, 0x9d, 0x3a, 0x4d, 0x00],
  thumbBeg: [0x1f, 0x25, 0x6d, 0x07, 0xd4, 0x36, 0x28, 0x28, 0x9d, 0x57, 0xca, 0x3f, 0x9d, 0x44, 0x10, 0x2b],
  thumbEnd: [0xe0, 0xda, 0x92, 0xf8, 0x2b, 0xc9, 0xd7, 0xd7, 0x62, 0xa8, 0x35, 0xc0, 0x62, 0xbb, 0xef, 0xd4],
  varBeg: [0xcf, 0x7b, 0x1f, 0x23, 0xfd, 0xde, 0x38, 0xa9, 0x5f, 0x7c, 0x68, 0xb8, 0x4e, 0x6d, 0x33, 0x5f],
  varEnd: [0x30, 0x84, 0xe0, 0xdc, 0x02, 0x21, 0xc7, 0x56, 0xa0, 0x83, 0x97, 0x47, 0xb1, 0x92, 0xcc, 0xa0],
  clsBeg: [0x8d, 0xa1, 0xc4, 0xb8, 0xc4, 0xa9, 0xf8, 0xc5, 0xc0, 0xdc, 0xf4, 0x5f, 0xe7, 0xcf, 0xb6, 0x8a],
  clsEnd: [0x72, 0x5e, 0x3b, 0x47, 0x3b, 0x56, 0x07, 0x3a, 0x3f, 0x23, 0x0b, 0xa0, 0x18, 0x30, 0x49, 0x75]
};

