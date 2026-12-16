/* Adapted from AnticPan/mini-pixel-art at
 * b0ba29f8994082ab1af89351bcce9f2d86919269, copyright 2026 AnticPan (MIT).
 * Distributed license and attribution: ./sprite-assets/LICENSE and NOTICE.
 * Telemetry, demo UI, and external requests are not part of this module.
 */
const MODEL_REV='b0ba29f8994082ab1af89351bcce9f2d86919269';
let VOCAB, PALETTE, PAL_RGB;
const PAD=0, UNK=1, NULL=2;
const assetPromises=new Map();
async function assetBin(name) {
  const url=new URL('./sprite-assets/'+name,import.meta.url);
  url.searchParams.set('v',MODEL_REV);
  if(assetPromises.has(name))return assetPromises.get(name);
  const promise=(async()=>{
    let cache;
    try{cache=await globalThis.caches?.open('don-sprite-'+MODEL_REV);}catch{}
    const hit=await cache?.match(url.href);
    if(hit)return hit.arrayBuffer();
    const res=await fetch(url, {redirect:'error'});
    if(!res.ok)throw Error('Don could not download its sprite model.');
    if(cache)await cache.put(url.href,res.clone()).catch(()=>{});
    return res.arrayBuffer();
  })();
  assetPromises.set(name,promise);
  try{return await promise;}catch(err){assetPromises.delete(name);throw err;}
}
const assetJSON=async name=>JSON.parse(new TextDecoder().decode(await assetBin(name)));
function tokenize(caption, textLen) {
  const words = caption.toLowerCase().match(/[a-z0-9]+(?:[-'][a-z0-9]+)*/g) || [];
  const ids = words.map(w => (Object.hasOwn(VOCAB, w) ? VOCAB[w] : UNK)).slice(0, textLen);
  while (ids.length < textLen) ids.push(PAD);
  return { ids, unknown: words.filter(w => !(Object.hasOwn(VOCAB, w))), truncated: words.length > textLen };
}
const nullIds = n => { const a = new Array(n).fill(PAD); a[0] = NULL; return a; };

// ---------- 权重 ----------
async function loadModel(name) {
  const meta = await assetJSON(name + ".json"), buf = await assetBin(name + ".bin");
  const raw = {}, P = {};
  for (const t of meta.tensors) raw[t.name] = t;
  for (const t of meta.tensors) {
    if (t.name.endsWith(".scale")) continue;
    const n = t.shape.reduce((a, b) => a * b, 1);
    if (t.dtype === "int8") {
      const q = new Int8Array(buf, t.offset, n), s = raw[t.name + ".scale"];
      const sc = new Float32Array(buf, s.offset, t.shape[0]), cols = n / t.shape[0], w = new Float32Array(n);
      for (let r = 0; r < t.shape[0]; r++) for (let c = 0; c < cols; c++) w[r * cols + c] = q[r * cols + c] * sc[r];
      P[t.name] = w;
    } else P[t.name] = new Float32Array(buf, t.offset, n).slice();
  }
  const c = meta.config;
  const m = { meta, P, D: c.width, depth: c.depth, H: c.heads, p: c.patch, G: 16 / c.patch, mlp: c.mlp_ratio, textLen: c.text_len };
  m.pd = 4 * m.p * m.p; m.Npix = m.G * m.G; m.N = 1 + m.textLen + m.Npix; m.hd = m.D / m.H;
  m.pixPos = sincos2d(m.G, m.D);
  return m;
}

function sincos2d(grid, dim) {
  const q = dim / 4, out = new Float32Array(grid * grid * dim);
  for (let y = 0; y < grid; y++) for (let x = 0; x < grid; x++) {
    const r = (y * grid + x) * dim;
    for (let i = 0; i < q; i++) {
      const om = 1 / Math.pow(10000, i / q);
      out[r + i] = Math.sin(y * om); out[r + q + i] = Math.cos(y * om);
      out[r + 2 * q + i] = Math.sin(x * om); out[r + 3 * q + i] = Math.cos(x * om);
    }
  }
  return out;
}

// ---------- CPU 基本算子 ----------
function linear(X, rows, K, W, b, M, out, accumulate, relu) {
  const Y = out || new Float32Array(rows * M);
  for (let r = 0; r < rows; r++) {
    const xo = r * K, yo = r * M;
    for (let o = 0; o < M; o++) {
      const wo = o * K; let s = b ? b[o] : 0;
      for (let k = 0; k < K; k++) s += X[xo + k] * W[wo + k];
      if (relu && s < 0) s = 0;
      Y[yo + o] = accumulate ? Y[yo + o] + s : s;
    }
  }
  return Y;
}
function layerNorm(X, rows, D, g, b, out) {
  const Y = out || new Float32Array(rows * D);
  for (let r = 0; r < rows; r++) {
    const o = r * D; let mu = 0, v = 0;
    for (let i = 0; i < D; i++) mu += X[o + i];
    mu /= D;
    for (let i = 0; i < D; i++) { const d = X[o + i] - mu; v += d * d; }
    const inv = 1 / Math.sqrt(v / D + 1e-5);
    for (let i = 0; i < D; i++) Y[o + i] = (X[o + i] - mu) * inv * g[i] + b[i];
  }
  return Y;
}
const silu = v => v / (1 + Math.exp(-v));

// ---------- 嵌入（CPU，量很小） ----------
function textTokens(m, ids) {             // [textLen, D]
  const P = m.P, td = m.meta.config.text_dim, E = new Float32Array(m.textLen * td);
  ids.forEach((id, i) => E.set(P["text_emb.weight"].subarray(id * td, id * td + td), i * td));
  const T = linear(E, m.textLen, td, P["text_proj.weight"], P["text_proj.bias"], m.D);
  for (let i = 0; i < T.length; i++) T[i] += P["text_pos"][i];
  return T;
}
function timeToken(m, t) {                // [D]
  const D = m.D, half = D / 2, f = new Float32Array(D);
  for (let i = 0; i < half; i++) { const a = t * 1000 * Math.exp(-Math.log(10000) * i / half); f[i] = Math.sin(a); f[half + i] = Math.cos(a); }
  const h = linear(f, 1, D, m.P["time_mlp.0.0.weight"], m.P["time_mlp.0.0.bias"], D);
  for (let i = 0; i < D; i++) h[i] = silu(h[i]);
  return linear(h, 1, D, m.P["time_mlp.0.2.weight"], m.P["time_mlp.0.2.bias"], D);
}
function patchify(m, z) {                 // z [4*256] -> [Npix, pd]
  const { p, G, pd } = m, out = new Float32Array(m.Npix * pd);
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) for (let c = 0; c < 4; c++) for (let py = 0; py < p; py++) for (let px = 0; px < p; px++)
    out[(gy * G + gx) * pd + c * p * p + py * p + px] = z[c * 256 + (gy * p + py) * 16 + gx * p + px];
  return out;
}
function unpatchifyInto(m, y, out) {      // y [Npix, pd] -> out [4*256]
  const { p, G, pd } = m;
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) for (let c = 0; c < 4; c++) for (let py = 0; py < p; py++) for (let px = 0; px < p; px++)
    out[c * 256 + (gy * p + py) * 16 + gx * p + px] = y[(gy * G + gx) * pd + c * p * p + py * p + px];
}
// 组装 B 个样本的输入序列 [B*N, D]
function assemble(m, zs, t, txts) {
  const { D, N, Npix } = m, B = zs.length, X = new Float32Array(B * N * D), tt = timeToken(m, t);
  for (let b = 0; b < B; b++) {
    const o = b * N * D;
    X.set(tt, o);
    X.set(txts[b], o + D);
    const pix = linear(patchify(m, zs[b]), Npix, m.pd, m.P["pix_in.weight"], m.P["pix_in.bias"], D);
    for (let i = 0; i < Npix * D; i++) pix[i] += m.pixPos[i];
    X.set(pix, o + (1 + m.textLen) * D);
  }
  return X;
}
// 输出头（CPU）：norm_out + pix_out，只取像素 token
function head(m, X, B) {
  const { D, N, Npix, pd } = m, outs = [];
  for (let b = 0; b < B; b++) {
    const sl = X.subarray((b * N + 1 + m.textLen) * D, (b + 1) * N * D);
    const h = layerNorm(sl, Npix, D, m.P["norm_out.weight"], m.P["norm_out.bias"]);
    const y = linear(h, Npix, D, m.P["pix_out.weight"], m.P["pix_out.bias"], pd);
    const z = new Float32Array(1024); unpatchifyInto(m, y, z); outs.push(z);
  }
  return outs;
}

// ---------- 主干：CPU 版 ----------
function blocksCPU(m, X, B) {
  const { D, N, H, hd, P } = m, R = B * N, F = m.mlp * D;
  const h = new Float32Array(R * D), qkv = new Float32Array(R * 3 * D), att = new Float32Array(R * D), f = new Float32Array(R * F);
  const sc = 1 / Math.sqrt(hd), s = new Float32Array(N);
  for (let l = 0; l < m.depth; l++) {
    const pre = "blocks." + l + ".";
    layerNorm(X, R, D, P[pre + "norm1.weight"], P[pre + "norm1.bias"], h);
    linear(h, R, D, P[pre + "qkv.weight"], P[pre + "qkv.bias"], 3 * D, qkv);
    for (let b = 0; b < B; b++) for (let hh = 0; hh < H; hh++) for (let i = 0; i < N; i++) {
      const qo = (b * N + i) * 3 * D + hh * hd; let mx = -Infinity;
      for (let j = 0; j < N; j++) {
        const ko = (b * N + j) * 3 * D + D + hh * hd; let d = 0;
        for (let c = 0; c < hd; c++) d += qkv[qo + c] * qkv[ko + c];
        s[j] = d * sc; if (s[j] > mx) mx = s[j];
      }
      let sum = 0; for (let j = 0; j < N; j++) { s[j] = Math.exp(s[j] - mx); sum += s[j]; }
      const oo = (b * N + i) * D + hh * hd;
      for (let c = 0; c < hd; c++) att[oo + c] = 0;
      for (let j = 0; j < N; j++) { const vo = (b * N + j) * 3 * D + 2 * D + hh * hd, w = s[j] / sum; for (let c = 0; c < hd; c++) att[oo + c] += w * qkv[vo + c]; }
    }
    linear(att, R, D, P[pre + "proj.weight"], P[pre + "proj.bias"], D, X, true);
    layerNorm(X, R, D, P[pre + "norm2.weight"], P[pre + "norm2.bias"], h);
    linear(h, R, D, P[pre + "fc1.weight"], P[pre + "fc1.bias"], F, f, false, true);
    linear(f, R, F, P[pre + "fc2.weight"], P[pre + "fc2.bias"], D, X, true);
  }
  return X;
}

// ---------- 主干：WebGPU 版 ----------
// 通用批量矩阵乘：Y[z][r,o] = scale·Σ_k X[z][r,k]·W[z][o,k]（flags&8 时 W 按 [k,o] 取），可加偏置、ReLU、累加。
// z = b·H + h，各操作数的起点 = 常数偏移 + b·(…B) + h·(…H)。每个工作组算 64×64 的输出块，每个线程 4×4。
const WGSL_MM = `
struct P { rows: u32, K: u32, M: u32, flags: u32, sx: u32, sw: u32, sy: u32, H: u32,
           xO: u32, xB: u32, xH: u32, wO: u32, wB: u32, wH: u32, yO: u32, yB: u32, yH: u32, scale: f32, p0: u32, p1: u32 };
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var<storage, read> X: array<f32>;
@group(0) @binding(2) var<storage, read> W: array<f32>;
@group(0) @binding(3) var<storage, read> Bv: array<f32>;
@group(0) @binding(4) var<storage, read_write> Y: array<f32>;
var<workgroup> As: array<f32, 1024>;
var<workgroup> Bs: array<f32, 1024>;
@compute @workgroup_size(16, 16)
fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_id) l: vec3u) {
  let b = wg.z / p.H; let h = wg.z % p.H;
  let xo = p.xO + b * p.xB + h * p.xH; let wo = p.wO + b * p.wB + h * p.wH; let yo = p.yO + b * p.yB + h * p.yH;
  let r0 = wg.y * 64u; let o0 = wg.x * 64u; let tid = l.y * 16u + l.x;
  let tw = (p.flags & 8u) != 0u;
  var acc: array<f32, 16>;
  for (var k0 = 0u; k0 < p.K; k0 += 16u) {
    for (var e = 0u; e < 4u; e++) {
      let idx = tid + e * 256u; let rr = idx / 16u; let kk = idx % 16u; let gk = k0 + kk;
      var v = 0.0; let gr = r0 + rr; if (gr < p.rows && gk < p.K) { v = X[xo + gr * p.sx + gk]; }
      As[idx] = v;
      var w = 0.0; let gc = o0 + rr;
      if (gc < p.M && gk < p.K) { if (tw) { w = W[wo + gk * p.sw + gc]; } else { w = W[wo + gc * p.sw + gk]; } }
      Bs[idx] = w;
    }
    workgroupBarrier();
    for (var kk = 0u; kk < 16u; kk++) {
      let a0 = As[(l.y * 4u) * 16u + kk]; let a1 = As[(l.y * 4u + 1u) * 16u + kk];
      let a2 = As[(l.y * 4u + 2u) * 16u + kk]; let a3 = As[(l.y * 4u + 3u) * 16u + kk];
      let b0 = Bs[(l.x * 4u) * 16u + kk]; let b1 = Bs[(l.x * 4u + 1u) * 16u + kk];
      let b2 = Bs[(l.x * 4u + 2u) * 16u + kk]; let b3 = Bs[(l.x * 4u + 3u) * 16u + kk];
      acc[0] += a0 * b0; acc[1] += a0 * b1; acc[2] += a0 * b2; acc[3] += a0 * b3;
      acc[4] += a1 * b0; acc[5] += a1 * b1; acc[6] += a1 * b2; acc[7] += a1 * b3;
      acc[8] += a2 * b0; acc[9] += a2 * b1; acc[10] += a2 * b2; acc[11] += a2 * b3;
      acc[12] += a3 * b0; acc[13] += a3 * b1; acc[14] += a3 * b2; acc[15] += a3 * b3;
    }
    workgroupBarrier();
  }
  for (var i = 0u; i < 4u; i++) {
    let r = r0 + l.y * 4u + i;
    if (r >= p.rows) { continue; }
    for (var j = 0u; j < 4u; j++) {
      let o = o0 + l.x * 4u + j;
      if (o >= p.M) { continue; }
      var y = acc[i * 4u + j] * p.scale;
      if ((p.flags & 4u) != 0u) { y += Bv[o]; }
      if ((p.flags & 1u) != 0u) { y = max(y, 0.0); }
      let idx = yo + r * p.sy + o;
      if ((p.flags & 2u) != 0u) { Y[idx] = Y[idx] + y; } else { Y[idx] = y; }
    }
  }
}`;
// 按行 softmax（原地），一行一个线程。
const WGSL_SOFTMAX = `
struct P { rows: u32, N: u32, a: u32, b: u32 };
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(4) var<storage, read_write> S: array<f32>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) g: vec3u) {
  let r = g.y * 65535u * 64u + g.x; if (r >= p.rows) { return; }
  let o = r * p.N;
  var m = -1e30; for (var j = 0u; j < p.N; j++) { m = max(m, S[o + j]); }
  var s = 0.0; for (var j = 0u; j < p.N; j++) { let e = exp(S[o + j] - m); S[o + j] = e; s += e; }
  let inv = 1.0 / s; for (var j = 0u; j < p.N; j++) { S[o + j] = S[o + j] * inv; }
}`;
const WGSL_LN = `
struct P { rows: u32, D: u32, a: u32, b: u32 };
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var<storage, read> X: array<f32>;
@group(0) @binding(2) var<storage, read> G: array<f32>;
@group(0) @binding(3) var<storage, read> Bt: array<f32>;
@group(0) @binding(4) var<storage, read_write> Y: array<f32>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) g: vec3u) {
  let r = g.x; if (r >= p.rows) { return; }
  let o = r * p.D;
  var mu = 0.0; for (var i = 0u; i < p.D; i++) { mu += X[o + i]; }
  mu = mu / f32(p.D);
  var v = 0.0; for (var i = 0u; i < p.D; i++) { let d = X[o + i] - mu; v += d * d; }
  let inv = 1.0 / sqrt(v / f32(p.D) + 1e-5);
  for (var i = 0u; i < p.D; i++) { Y[o + i] = (X[o + i] - mu) * inv * G[i] + Bt[i]; }
}`;
class GPUBackbone {
  static async create(m) {
    if (!navigator.gpu) return null;
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return null;
    const dev = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: Math.min(adapter.limits.maxStorageBufferBindingSize, 1 << 30), maxBufferSize: Math.min(adapter.limits.maxBufferSize, 1 << 30) } });
    return new GPUBackbone(dev, m);
  }
  constructor(dev, m) {
    this.dev = dev; this.m = m; this.cache = new Map();
    const mk = code => dev.createComputePipeline({ layout: "auto", compute: { module: dev.createShaderModule({ code }), entryPoint: "main" } });
    this.pMM = mk(WGSL_MM); this.pLN = mk(WGSL_LN); this.pSM = mk(WGSL_SOFTMAX);
    this.dummy = this.buf(new Float32Array(4), GPUBufferUsage.STORAGE);
    this.W = {};
    for (const [k, v] of Object.entries(m.P)) if (k.startsWith("blocks.")) this.W[k] = this.buf(v, GPUBufferUsage.STORAGE);
  }
  buf(data, usage) {
    const b = this.dev.createBuffer({ size: Math.max(16, data.byteLength), usage: usage | GPUBufferUsage.COPY_DST });
    this.dev.queue.writeBuffer(b, 0, data); return b;
  }
  uni(a) { return this.buf(new Uint32Array(a), GPUBufferUsage.UNIFORM); }
  plan(B) {                       // 每种 batch 大小建一次缓冲和 bind group
    if (this.cache.has(B)) return this.cache.get(B);
    const m = this.m, { D, N, H, hd } = m, R = B * N, F = m.mlp * D, dev = this.dev, S = GPUBufferUsage.STORAGE;
    const mkb = n => dev.createBuffer({ size: n * 4, usage: S | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
    const x = mkb(R * D), h = mkb(R * D), qkv = mkb(R * 3 * D), att = mkb(R * D), f = mkb(R * F), sc = mkb(B * H * N * N);
    const read = dev.createBuffer({ size: R * D * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const bg = (pipe, entries) => dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: entries.map(([binding, buffer]) => ({ binding, resource: { buffer } })) });
    // mm(X, W, bias, Y, 形状与步长)
    const mm = (X, W, bias, Y, o) => {
      const u = new ArrayBuffer(80), U = new Uint32Array(u), Fv = new Float32Array(u);
      const flags = (o.relu ? 1 : 0) | (o.acc ? 2 : 0) | (bias ? 4 : 0) | (o.tw ? 8 : 0);
      U.set([o.rows, o.K, o.M, flags, o.sx, o.sw, o.sy, o.H || 1, o.xO || 0, o.xB || 0, o.xH || 0, o.wO || 0, o.wB || 0, o.wH || 0, o.yO || 0, o.yB || 0, o.yH || 0]);
      Fv[17] = o.scale || 1;
      return { pipe: this.pMM, bg: bg(this.pMM, [[0, this.buf(u, GPUBufferUsage.UNIFORM)], [1, X], [2, W], [3, bias || this.dummy], [4, Y]]),
               wg: [Math.ceil(o.M / 64), Math.ceil(o.rows / 64), o.Z || 1] };
    };
    const lin = (X, W, b, Y, K, M, extra) => mm(X, W, b, Y, { rows: R, K, M, sx: K, sw: K, sy: M, ...extra });
    const ln = (X, g, b, Y) => ({ pipe: this.pLN, bg: bg(this.pLN, [[0, this.uni([R, D, 0, 0])], [1, X], [2, g], [3, b], [4, Y]]), wg: [Math.ceil(R / 64), 1, 1] });
    const smRows = B * H * N;
    const softmax = { pipe: this.pSM, bg: bg(this.pSM, [[0, this.uni([smRows, N, 0, 0])], [4, sc]]), wg: [Math.min(65535, Math.ceil(smRows / 64)), Math.ceil(smRows / 64 / 65535), 1] };
    // 注意力：S = (Q·Kᵀ)/√hd → softmax → O = S·V
    const qk = mm(qkv, qkv, null, sc, { rows: N, K: hd, M: N, sx: 3 * D, sw: 3 * D, sy: N, H, Z: B * H, xB: N * 3 * D, xH: hd,
                                        wO: D, wB: N * 3 * D, wH: hd, yB: H * N * N, yH: N * N, scale: 1 / Math.sqrt(hd) });
    const pv = mm(sc, qkv, null, att, { rows: N, K: N, M: hd, sx: N, sw: 3 * D, sy: D, H, Z: B * H, tw: true, xB: H * N * N, xH: N * N,
                                        wO: 2 * D, wB: N * 3 * D, wH: hd, yB: N * D, yH: hd });
    const ops = [], W = this.W;
    for (let l = 0; l < m.depth; l++) {
      const p = n => W["blocks." + l + "." + n];
      ops.push(ln(x, p("norm1.weight"), p("norm1.bias"), h));
      ops.push(lin(h, p("qkv.weight"), p("qkv.bias"), qkv, D, 3 * D));
      ops.push(qk, softmax, pv);
      ops.push(lin(att, p("proj.weight"), p("proj.bias"), x, D, D, { acc: true }));
      ops.push(ln(x, p("norm2.weight"), p("norm2.bias"), h));
      ops.push(lin(h, p("fc1.weight"), p("fc1.bias"), f, D, F, { relu: true }));
      ops.push(lin(f, p("fc2.weight"), p("fc2.bias"), x, F, D, { acc: true }));
    }
    const pl = { x, read, ops, bytes: R * D * 4 };
    this.cache.set(B, pl); return pl;
  }
  async run(X, B) {
    const pl = this.plan(B), dev = this.dev;
    dev.queue.writeBuffer(pl.x, 0, X);
    const enc = dev.createCommandEncoder(), pass = enc.beginComputePass();
    for (const op of pl.ops) { pass.setPipeline(op.pipe); pass.setBindGroup(0, op.bg); pass.dispatchWorkgroups(op.wg[0], op.wg[1], op.wg[2]); }
    pass.end();
    enc.copyBufferToBuffer(pl.x, 0, pl.read, 0, pl.bytes);
    dev.queue.submit([enc.finish()]);
    await pl.read.mapAsync(GPUMapMode.READ);
    const out = new Float32Array(pl.read.getMappedRange().slice(0));
    pl.read.unmap();
    return out;
  }
}

// ---------- 前向与采样 ----------
async function forward(m, gpu, zs, t, txts) {
  const B = zs.length, X = assemble(m, zs, t, txts);
  const Y = gpu ? await gpu.run(X, B) : blocksCPU(m, X, B);
  return head(m, Y, B);
}
function grid(steps, tStop) {
  if (tStop > 0) {
    if (steps === 1) return [1, 0];
    const a = []; for (let i = 0; i < steps; i++) a.push(1 + (tStop - 1) * i / (steps - 1)); a.push(0); return a;
  }
  const a = []; for (let i = 0; i <= steps; i++) a.push(1 - i / steps); return a;
}
// cfg 作用于 RGB 三个通道，cfgA 作用于 alpha 通道（z 的排布是 [4,16,16]，第 768 个数之后是 alpha）
async function generate(m, gpu, idsList, noises, steps, cfg, cfgA, tStop, onStep) {
  const n = idsList.length, useCfg = cfg !== 1 || cfgA !== 1;
  const condT = idsList.map(ids => textTokens(m, ids)), nullT = textTokens(m, nullIds(m.textLen));
  const txts = useCfg ? condT.concat(new Array(n).fill(nullT)) : condT;
  const zs = noises.map(z => Float32Array.from(z));
  const ts = grid(steps, tStop);
  for (let s = 0; s < ts.length - 1; s++) {
    const t = ts[s], tn = ts[s + 1];
    const out = await forward(m, gpu, useCfg ? zs.concat(zs) : zs, t, txts);
    for (let b = 0; b < n; b++) {
      const xc = out[b], z = zs[b], xu = useCfg ? out[n + b] : null, r = tn / t;
      for (let i = 0; i < 1024; i++) {
        const x0 = useCfg ? xu[i] + (i < 768 ? cfg : cfgA) * (xc[i] - xu[i]) : xc[i];
        z[i] = r * z[i] + (1 - r) * x0;
      }
    }
    if (onStep) await onStep(s + 1, ts.length - 1);
  }
  return zs.map(decode);
}
function decode(z) {                       // [4*256] -> 256 个调色板索引（0 透明）
  const tok = new Int32Array(256);
  for (let i = 0; i < 256; i++) {
    if (z[768 + i] < 0) { tok[i] = 0; continue; }
    const r = z[i], g = z[256 + i], b = z[512 + i]; let best = 1e9, bi = 0;
    for (let k = 0; k < 4096; k++) {
      const dr = r - PALETTE[3 * k], dg = g - PALETTE[3 * k + 1], db = b - PALETTE[3 * k + 2], d = dr * dr + dg * dg + db * db;
      if (d < best) { best = d; bi = k; }
    }
    tok[i] = bi + 1;
  }
  return tok;
}
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussNoise(seed, n) {
  const rnd = mulberry32(seed), out = [];
  for (let k = 0; k < n; k++) {
    const z = new Float32Array(1024);
    for (let i = 0; i < 1024; i += 2) { const u = Math.max(rnd(), 1e-12), v = rnd(), r = Math.sqrt(-2 * Math.log(u)); z[i] = r * Math.cos(2 * Math.PI * v); z[i + 1] = r * Math.sin(2 * Math.PI * v); }
    out.push(z);
  }
  return out;
}


let assets, model, gpu;
const BASIC_WORDS=new Set(['a','an','the','of','to','and','or','with','in','on','for','from','is','please','me','it','some','draw','show','pixel','art','sprite','image','make']);
export async function makeDonSprite(caption,seed,progress=()=>{}) {
  const words=caption.toLowerCase().match(/[a-z0-9]+(?:[-'][a-z0-9]+)*/g)||[];
  if(!words.length||words.length>12)throw Error('Use a short English sprite description, up to 12 words.');
  if(!assets)assets=Promise.all([assetJSON('vocab.json'),assetBin('palette.bin')]).then(([v,p])=>{
    VOCAB=v;PAL_RGB=new Uint8Array(p);
    if(PAL_RGB.length!==12291)throw Error('Don’s sprite palette could not be read.');
    PALETTE=Float32Array.from(PAL_RGB.subarray(3),n=>n/127.5-1);
  }).catch(e=>{assets=null;throw e;});
  await assets;
  const {ids,unknown}=tokenize(caption,12);
  if(!words.some(w=>!BASIC_WORDS.has(w)&&Object.hasOwn(VOCAB,w)))throw Error('I can’t do that.');
  if(!model)model=loadModel('m-p2').catch(e=>{model=null;throw e;});
  const m=await model;
  if(gpu===undefined)gpu=await GPUBackbone.create(m).catch(()=>null);
  const settings=m.meta.sampler;
  const run=()=>generate(m,gpu,[ids],gaussNoise(seed,1),settings.steps??16,settings.cfg,settings.cfg_alpha,settings.t_stop??0.05,
    (done,total)=>progress(done,total));
  let tokens;
  try{[tokens]=await run();}
  catch(e){if(!gpu)throw e;gpu=null;[tokens]=await run();}
  const rgba=new Uint8ClampedArray(1024);
  for(let i=0;i<256;i++){
    const p=tokens[i]*3;
    if(!p)continue;
    rgba.set([PAL_RGB[p],PAL_RGB[p+1],PAL_RGB[p+2],255],i*4);
  }
  return {rgba,ignored:[...new Set(unknown)].filter(w=>!BASIC_WORDS.has(w))};
}
