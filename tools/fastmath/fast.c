// The heavy sums of the practice deep learning libraries, for the processor's wide numbers (WebAssembly SIMD).
// It works directly inside Python's memory: every pointer is a numpy array. No stack data, no own memory.
// Build: sh tools/fastmath/build.sh  (writes src/python/fastmath.ts)
#include <wasm_simd128.h>
#define OUT(name) __attribute__((export_name(#name))) name
typedef const float *__restrict In;
typedef float *__restrict Io;

// ---- C += A·B  (m×k · k×n). Any strides, so turned matrices need no copy. w: room of 64 + 4·kc + 8 + kc·(n+8) numbers
#define KC 256
static void pack_b(In b, int rs, int cs, int k, int n, Io w) {
  for (int j = 0; j < n; j += 8) {
    int c = n - j < 8 ? n - j : 8;
    if (c == 8 && cs == 1) { for (int p = 0; p < k; p++, w += 8) { In s = b + p * rs + j; wasm_v128_store(w, wasm_v128_load(s)); wasm_v128_store(w + 4, wasm_v128_load(s + 4)); } }
    else for (int p = 0; p < k; p++, w += 8) { for (int i = 0; i < c; i++) w[i] = b[p * rs + (j + i) * cs]; for (int i = c; i < 8; i++) w[i] = 0; }
  }
}
static inline void kernel4(In a, In b, int k, Io c, int ld, int n) { // a: 4 rows packed together, b: 8 columns
  v128_t x0 = wasm_f32x4_splat(0), x1 = x0, x2 = x0, x3 = x0, x4 = x0, x5 = x0, x6 = x0, x7 = x0;
  for (int p = 0; p < k; p++, a += 4, b += 8) {
    v128_t l = wasm_v128_load(b), h = wasm_v128_load(b + 4), v;
    v = wasm_v128_load32_splat(a); x0 = wasm_f32x4_add(x0, wasm_f32x4_mul(v, l)); x1 = wasm_f32x4_add(x1, wasm_f32x4_mul(v, h));
    v = wasm_v128_load32_splat(a + 1); x2 = wasm_f32x4_add(x2, wasm_f32x4_mul(v, l)); x3 = wasm_f32x4_add(x3, wasm_f32x4_mul(v, h));
    v = wasm_v128_load32_splat(a + 2); x4 = wasm_f32x4_add(x4, wasm_f32x4_mul(v, l)); x5 = wasm_f32x4_add(x5, wasm_f32x4_mul(v, h));
    v = wasm_v128_load32_splat(a + 3); x6 = wasm_f32x4_add(x6, wasm_f32x4_mul(v, l)); x7 = wasm_f32x4_add(x7, wasm_f32x4_mul(v, h));
  }
#define PUT(r, l, h) { Io d = c + r * ld; if (n == 8) { wasm_v128_store(d, wasm_f32x4_add(wasm_v128_load(d), l)); wasm_v128_store(d + 4, wasm_f32x4_add(wasm_v128_load(d + 4), h)); } \
  else { if (n > 0) d[0] += wasm_f32x4_extract_lane(l, 0); if (n > 1) d[1] += wasm_f32x4_extract_lane(l, 1); if (n > 2) d[2] += wasm_f32x4_extract_lane(l, 2); if (n > 3) d[3] += wasm_f32x4_extract_lane(l, 3); \
         if (n > 4) d[4] += wasm_f32x4_extract_lane(h, 0); if (n > 5) d[5] += wasm_f32x4_extract_lane(h, 1); if (n > 6) d[6] += wasm_f32x4_extract_lane(h, 2); } }
  PUT(0, x0, x1) PUT(1, x2, x3) PUT(2, x4, x5) PUT(3, x6, x7)
}
static inline void kernel1(In a, In b, int k, Io c, int n) {
  v128_t x0 = wasm_f32x4_splat(0), x1 = x0;
  for (int p = 0; p < k; p++, b += 8) { v128_t v = wasm_v128_load32_splat(a + p); x0 = wasm_f32x4_add(x0, wasm_f32x4_mul(v, wasm_v128_load(b))); x1 = wasm_f32x4_add(x1, wasm_f32x4_mul(v, wasm_v128_load(b + 4))); }
  { int ld = 0; PUT(0, x0, x1) }
}
static void mul(In a, int ra, int ca, In b, int rb, int cb, int m, int k, int n, Io c, int ld, Io w) {
  for (int p0 = 0; p0 < k; p0 += KC) {
    int kc = k - p0 < KC ? k - p0 : KC;
    float *pa = w, *pb = w + 4 * kc;
    pack_b(b + p0 * rb, rb, cb, kc, n, pb);
    int i = 0;
    for (; i + 4 <= m; i += 4) {
      In s = a + i * ra + p0 * ca;
      for (int p = 0; p < kc; p++) { pa[4 * p] = s[p * ca]; pa[4 * p + 1] = s[ra + p * ca]; pa[4 * p + 2] = s[2 * ra + p * ca]; pa[4 * p + 3] = s[3 * ra + p * ca]; }
      for (int j = 0; j < n; j += 8) kernel4(pa, pb + j * kc, kc, c + i * ld + j, ld, n - j < 8 ? n - j : 8);
    }
    for (; i < m; i++) {
      In s = a + i * ra + p0 * ca;
      for (int p = 0; p < kc; p++) pa[p] = s[p * ca];
      for (int j = 0; j < n; j += 8) kernel1(pa, pb + j * kc, kc, c + i * ld + j, n - j < 8 ? n - j : 8);
    }
  }
}
void OUT(gemm)(In a, int ra, int ca, In b, int rb, int cb, int m, int k, int n, Io c, int ld, Io w) { mul(a, ra, ca, b, rb, cb, m, k, n, c, ld, w); }

// ---- Pictures: every place the filter looks at becomes a column
static void look(In x, int C, int H, int W, int kh, int kw, int s, int pt, int pl, int dl, int oh, int ow, Io o) {
  for (int c = 0; c < C; c++) for (int i = 0; i < kh; i++) for (int j = 0; j < kw; j++) for (int y = 0; y < oh; y++) {
    int r = y * s - pt + i * dl;
    if (r < 0 || r >= H) { for (int q = 0; q < ow; q++) *o++ = 0; continue; }
    In l = x + (c * H + r) * W; int q0 = j * dl - pl;
    for (int q = 0; q < ow; q++) { int z = q0 + q * s; *o++ = z < 0 || z >= W ? 0 : l[z]; }
  }
}
static void back(In o, int C, int H, int W, int kh, int kw, int s, int pt, int pl, int dl, int oh, int ow, Io x) {
  for (int c = 0; c < C; c++) for (int i = 0; i < kh; i++) for (int j = 0; j < kw; j++) for (int y = 0; y < oh; y++, o += ow) {
    int r = y * s - pt + i * dl;
    if (r < 0 || r >= H) continue;
    float *l = x + (c * H + r) * W; int q0 = j * dl - pl;
    for (int q = 0; q < ow; q++) { int z = q0 + q * s; if (z >= 0 && z < W) l[z] += o[q]; }
  }
}
// out must be zero. w: room for the columns (C·kh·kw·oh·ow) and the packing
void OUT(conv)(In x, In f, Io out, int N, int C, int H, int W, int F, int kh, int kw, int s, int pt, int pl, int dl, int oh, int ow, Io w) {
  int K = C * kh * kw, L = oh * ow;
  for (int n = 0; n < N; n++) { look(x + n * C * H * W, C, H, W, kh, kw, s, pt, pl, dl, oh, ow, w); mul(f, K, 1, w, L, 1, F, K, L, out + n * F * L, L, w + K * L); }
}
void OUT(conv_back)(In x, In f, In g, Io gx, Io gf, int N, int C, int H, int W, int F, int kh, int kw, int s, int pt, int pl, int dl, int oh, int ow, Io w) {
  int K = C * kh * kw, L = oh * ow;
  for (int n = 0; n < N; n++) {
    In e = g + n * F * L;
    look(x + n * C * H * W, C, H, W, kh, kw, s, pt, pl, dl, oh, ow, w);
    mul(e, L, 1, w, 1, L, F, L, K, gf, K, w + K * L);
    if (gx) { for (int i = 0; i < K * L; i++) w[i] = 0; mul(f, 1, K, e, L, 1, K, F, L, w, L, w + K * L); back(w, C, H, W, kh, kw, s, pt, pl, dl, oh, ow, gx + n * C * H * W); }
  }
}
void OUT(pool)(In x, Io out, int *__restrict at, int NC, int H, int W, int kh, int kw, int sh, int sw, int oh, int ow) {
  if (kh == 2 && kw == 2) { // the usual one
    for (int n = 0; n < NC; n++, x += H * W) for (int i = 0; i < oh; i++) { In l = x + i * sh * W; int o = n * H * W + i * sh * W; for (int j = 0; j < ow; j++, l += sw, o += sw) {
      float a = l[0], b = l[1], c = l[W], d = l[W + 1]; int p = b > a, q = d > c; float u = p ? b : a, v = q ? d : c; int low = v > u;
      *out++ = low ? v : u; *at++ = o + (low ? W + q : p);
    } }
    return;
  }
  for (int n = 0; n < NC; n++, x += H * W) for (int i = 0; i < oh; i++) for (int j = 0; j < ow; j++) {
    int b = i * sh * W + j * sw; float v = x[b];
    for (int p = 0; p < kh; p++) for (int q = 0; q < kw; q++) { int z = (i * sh + p) * W + j * sw + q; if (x[z] > v) { v = x[z]; b = z; } }
    *out++ = v; *at++ = n * H * W + b;
  }
}
void OUT(pool_back)(In g, const int *__restrict at, int n, Io gx) { for (int i = 0; i < n; i++) gx[at[i]] += g[i]; }

void OUT(relu)(In x, Io o, int n) { int i = 0; v128_t z = wasm_f32x4_splat(0); for (; i + 4 <= n; i += 4) wasm_v128_store(o + i, wasm_f32x4_pmax(z, wasm_v128_load(x + i))); for (; i < n; i++) o[i] = x[i] > 0 ? x[i] : 0; }
void OUT(relu_back)(In x, In g, Io o, int n) { int i = 0; v128_t z = wasm_f32x4_splat(0); for (; i + 4 <= n; i += 4) wasm_v128_store(o + i, wasm_v128_and(wasm_v128_load(g + i), wasm_f32x4_gt(wasm_v128_load(x + i), z))); for (; i < n; i++) o[i] = x[i] > 0 ? g[i] : 0; }

// ---- One Adam step
void OUT(adam)(Io p, In g, Io m, Io v, int n, float a, float b, float lr, float eps, float ca, float cb) {
  v128_t A = wasm_f32x4_splat(a), A1 = wasm_f32x4_splat(1 - a), B = wasm_f32x4_splat(b), B1 = wasm_f32x4_splat(1 - b), R = wasm_f32x4_splat(lr / ca), E = wasm_f32x4_splat(eps), S = wasm_f32x4_splat(1 / cb);
  int i = 0;
  for (; i + 4 <= n; i += 4) {
    v128_t d = wasm_v128_load(g + i), x = wasm_f32x4_add(wasm_f32x4_mul(A, wasm_v128_load(m + i)), wasm_f32x4_mul(A1, d)), y = wasm_f32x4_add(wasm_f32x4_mul(B, wasm_v128_load(v + i)), wasm_f32x4_mul(B1, wasm_f32x4_mul(d, d)));
    wasm_v128_store(m + i, x); wasm_v128_store(v + i, y);
    wasm_v128_store(p + i, wasm_f32x4_sub(wasm_v128_load(p + i), wasm_f32x4_div(wasm_f32x4_mul(R, x), wasm_f32x4_add(wasm_f32x4_sqrt(wasm_f32x4_mul(y, S)), E))));
  }
  for (; i < n; i++) { m[i] = a * m[i] + (1 - a) * g[i]; v[i] = b * v[i] + (1 - b) * g[i] * g[i]; p[i] -= lr / ca * m[i] / (__builtin_sqrtf(v[i] / cb) + eps); }
}
