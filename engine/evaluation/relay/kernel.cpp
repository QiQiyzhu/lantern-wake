// Lantern Wake | seven-slot decision model, C++17. No WASI, files or imports.
// Instance-local buffers. This single-threaded ABI is intentionally non-reentrant.
// Copy weights in out-major order with the bias AFTER each matrix, then byte rows.
// prepare(count) snapshots weights, validates inputs and produces alternative layouts.
// The caller must not change inputs or parameters before the next prepare().
#ifdef __wasm__
#define API(name) extern "C" __attribute__((export_name(#name)))
#elif defined(_WIN32)
#define API(name) extern "C" __declspec(dllexport)
#else
#define API(name) extern "C" __attribute__((visibility("default")))
#endif

#if defined(_WIN32) && defined(RELAY_STANDALONE_DLL)
// No dynamic initialization or CRT in this optional test library.
extern "C" int __stdcall _DllMainCRTStartup(void*, unsigned, void*) { return 1; }
#endif

namespace {
using Byte = unsigned char;
constexpr int I = 44, H = 32, Limit = 20480;
constexpr int A = I * H, B = A + H, C = B + H * H, D = C + H, P = D + H + 1;
static_assert(P == 2529, "wrong model shape");
alignas(64) double raw[P], dst[Limit];
alignas(64) Byte in[Limit*I];
int ready = 0;

template <class T> struct Parameters {
    alignas(64) T first[I*H], b1[H], second[H*H], b2[H], third[H], b3;
};
Parameters<double> full;
Parameters<float> single, decoded;

inline double magnitude(double v) { return v < 0 ? -v : v; }

// Per-output signed symmetric quantization, no calibration data. Float biases.
// Decode once and run exactly the float32 path. No integer compute speed claim.
template<class T> void transform(Parameters<T>& p, bool q8) {
    auto row = [&](const double* src, T* out, int width, int step) {
        double mx = 0;
        for (int k = 0; k < width; ++k)
            if (magnitude(src[k]) > mx) mx = magnitude(src[k]);
        const double scale = mx == 0 ? 1 : mx / 127.;
        for (int k = 0; k < width; ++k) {
            double w = src[k];
            if (q8 && mx > 0) {
                const double v = (w / mx) * 127.;
                int n = int(v + (v < 0 ? -.5 : .5));
                w = n * scale;
            }
            out[k * step] = T(w);
        }
    };
    for (int j = 0; j < H; ++j) {
        row(raw + j * I, p.first+j, I, H);
        row(raw + B + j * H, p.second+j, H, H);
        p.b1[j] = T(raw[A+j]); p.b2[j] = T(raw[C+j]);
    }
    row(raw+D, p.third, H, 1);
    p.b3 = T(raw[P-1]);
}

inline double baseline(const Byte* x) {
    double a[H], b[H];
    for (int i = 0; i < H; ++i) {
        double z = raw[A+i];
        for (int j = 0; j < I; ++j) z += raw[i*I+j] * x[j];
        a[i] = z > 0 ? z : 0;
    }
    for (int i = 0; i < H; ++i) {
        double z = raw[C+i];
        for (int j = 0; j < H; ++j) z += raw[B+i*H+j] * a[j];
        b[i] = z > 0 ? z : 0;
    }
    double z = raw[P-1];
    for (int i = 0; i < H; ++i) z += raw[D+i] * b[i];
    return z;
}

template<class T, bool sparse>
inline T transposed(const Parameters<T>& p, const Byte* x) {
    alignas(64) T a[H], b[H];
    for (int i = 0; i < H; ++i) { a[i] = p.b1[i]; b[i] = p.b2[i]; }
    for (int j = 0; j < I; ++j) {
        const T v = T(x[j]);
        if (sparse && v == T(0)) continue;
        for (int i = 0; i < H; ++i) a[i] += v * p.first[j*H+i];
    }
    for (int j = 0; j < H; ++j) {
        const T v = a[j] > 0 ? a[j] : 0;
        if (sparse && v == T(0)) continue;
        for (int i = 0; i < H; ++i) b[i] += v * p.second[j*H+i];
    }
    T z = p.b3;
    for (int i = 0; i < H; ++i) z += p.third[i] * (b[i] > 0 ? b[i] : 0);
    return z;
}
}

API(weights) double* weights() { return raw; }
API(inputs) Byte* inputs() { return in; }
API(outputs) double* outputs() { return dst; }
API(capacity) int capacity() { return Limit; }
API(prepare) int prepare(int count) {
    ready=0;
    if (count < 1 || count > Limit) return -1;
    for (double v : raw) if (!(v >= -100. && v <= 100.)) return -2;
    for (int i = 0; i < count*I; ++i) if (in[i] > 7) return -3;
    transform(full,false); transform(single,false); transform(decoded,true);
    ready=count;
    return ready;
}
API(run) int run(int mode, int offset, int count) {
    if (mode < 0 || mode > 4) return -1;
    if (offset < 0 || count <= 0 || offset > ready || count > ready - offset) return -2;
    const int end = offset + count;
    switch (mode) {
    case 0: for (int r=offset; r<end; ++r) dst[r]=baseline(in+r*I); break;
    case 1: for (int r=offset; r<end; ++r) dst[r]=transposed<double,false>(full,in+r*I); break;
    case 2: for (int r=offset; r<end; ++r) dst[r]=transposed<double,true>(full,in+r*I); break;
    case 3: for (int r=offset; r<end; ++r) dst[r]=transposed<float,true>(single,in+r*I); break;
    case 4: for (int r=offset; r<end; ++r) dst[r]=transposed<float,true>(decoded,in+r*I); break;
    }
    return count;
}
