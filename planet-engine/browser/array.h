// The few array operations that the engine's fast functions use, with numpy's meaning. No libraries: this is compiled
// both for the browser and, to check it, for this computer.
#pragma once
extern "C" {
void *malloc(unsigned long); void free(void *);
double exp(double); double log(double); double pow(double, double); double sqrt(double); double log1p(double);
double expm1(double); double log10(double); double fabs(double);
}
typedef long long Int;

template <class T, int N> struct Arr {
  T *p = nullptr; Int n[N] = {}, s[N] = {}; Int *held = nullptr;      // data, lengths, steps, how many share the block
  Arr() {}
  Arr(const Arr &o) { take(o); }
  ~Arr() { drop(); }
  void take(const Arr &o) { p = o.p; held = o.held; for (int i = 0; i < N; i++) n[i] = o.n[i], s[i] = o.s[i]; if (held) ++*held; }
  void drop() { if (held && !--*held) free(held); held = nullptr; }
  Arr &operator=(const Arr &o) { if (this != &o) { if (o.held) ++*o.held; drop(); take(o); if (held) --*held; } return *this; }
};
struct Cut { Int from, to; bool open; };                              // from:to, or from: when open
const Cut ALL = {0, 0, true};

template <class T, int N> Arr<T, N> blank(const Int (&n)[N]) {
  Arr<T, N> a; Int size = 1;
  for (int i = N - 1; i >= 0; i--) a.n[i] = n[i], a.s[i] = size, size *= n[i];
  a.held = (Int *)malloc(16 + size * sizeof(T)); *a.held = 1; a.p = (T *)(a.held + 2);
  return a;
}
template <class T, int N> Arr<T, N> filled(T v, const Int (&n)[N]) {
  auto a = blank<T, N>(n); Int size = 1; for (int i = 0; i < N; i++) size *= n[i];
  for (Int i = 0; i < size; i++) a.p[i] = v;
  return a;
}
template <class... V> Arr<double, 1> listed(V... v) { double all[] = {(double)v...}; auto a = blank<double, 1>({sizeof...(V)}); for (Int i = 0; i < (Int)sizeof...(V); i++) a.p[i] = all[i]; return a; }

// f(element) over a whole array, or over two of the same shape
template <class T, class F> void each(const Arr<T, 1> &a, F f) { for (Int i = 0; i < a.n[0]; i++) f(a.p[i * a.s[0]], i, 0, 0); }
template <class T, class F> void each(const Arr<T, 2> &a, F f) { for (Int i = 0; i < a.n[0]; i++) for (Int j = 0; j < a.n[1]; j++) f(a.p[i * a.s[0] + j * a.s[1]], i, j, 0); }
template <class T, class F> void each(const Arr<T, 3> &a, F f) { for (Int i = 0; i < a.n[0]; i++) for (Int j = 0; j < a.n[1]; j++) for (Int k = 0; k < a.n[2]; k++) f(a.p[i * a.s[0] + j * a.s[1] + k * a.s[2]], i, j, k); }
template <class T> T &pick(const Arr<T, 1> &a, Int i, Int, Int) { return a.p[i * a.s[0]]; }
template <class T> T &pick(const Arr<T, 2> &a, Int i, Int j, Int) { return a.p[i * a.s[0] + j * a.s[1]]; }
template <class T> T &pick(const Arr<T, 3> &a, Int i, Int j, Int k) { return a.p[i * a.s[0] + j * a.s[1] + k * a.s[2]]; }

template <class T, int N, class F> Arr<double, N> mapped(const Arr<T, N> &a, F f) {
  auto out = blank<double, N>(a.n); each(a, [&](T &x, Int i, Int j, Int k) { pick(out, i, j, k) = f(x); }); return out;
}
template <class T, int N, class F> Arr<double, N> paired(const Arr<T, N> &a, const Arr<T, N> &b, F f) {
  auto out = blank<double, N>(a.n); each(a, [&](T &x, Int i, Int j, Int k) { pick(out, i, j, k) = f(x, pick(b, i, j, k)); }); return out;
}
#define MATHS(op) \
  template <int N> Arr<double, N> operator op(const Arr<double, N> &a, double b) { return mapped(a, [=](double x) { return x op b; }); } \
  template <int N> Arr<double, N> operator op(double b, const Arr<double, N> &a) { return mapped(a, [=](double x) { return b op x; }); } \
  template <int N> Arr<double, N> operator op(const Arr<double, N> &a, const Arr<double, N> &b) { return paired(a, b, [](double x, double y) { return x op y; }); }
MATHS(+) MATHS(-) MATHS(*) MATHS(/)
template <int N> Arr<double, N> exp(const Arr<double, N> &a) { return mapped(a, [](double x) { return exp(x); }); }
template <class T, int N> Arr<T, N> copy(const Arr<T, N> &a) { auto out = blank<T, N>(a.n); each(a, [&](T &x, Int i, Int j, Int k) { pick(out, i, j, k) = x; }); return out; }
template <class T, int N> double sum(const Arr<T, N> &a) { double t = 0; each(a, [&](T &x, Int, Int, Int) { t += x; }); return t; }
template <class T, int N> void put(const Arr<T, N> &to, double v) { each(to, [=](T &x, Int, Int, Int) { x = (T)v; }); }
template <class T, int N> void put(const Arr<T, N> &to, const Arr<T, N> &from) { each(to, [&](T &x, Int i, Int j, Int k) { x = pick(from, i, j, k); }); }

// Indexing: a number drops a dimension, a cut keeps it, a list of numbers copies those rows.
template <class T> T &at(const Arr<T, 1> &a, Int i) { return a.p[i * a.s[0]]; }
template <class T> T &at(const Arr<T, 2> &a, Int i, Int j) { return a.p[i * a.s[0] + j * a.s[1]]; }
template <class T> T &at(const Arr<T, 3> &a, Int i, Int j, Int k) { return a.p[i * a.s[0] + j * a.s[1] + k * a.s[2]]; }
template <class I> struct Keeps { enum { is = 0 }; };
template <> struct Keeps<Cut> { enum { is = 1 }; };
template <class A> void narrow(const A &a, int in, Int &skip, Int *, Int *, int &, Int i) { skip += i * a.s[in]; }
template <class A> void narrow(const A &a, int in, Int &skip, Int *n, Int *s, int &out, Cut c) { Int to = c.open ? a.n[in] : c.to; skip += c.from * a.s[in]; n[out] = to > c.from ? to - c.from : 0; s[out++] = a.s[in]; }
template <class T, int N, class... I> auto cut(const Arr<T, N> &a, I... i) {
  constexpr int M = N - (int)sizeof...(I) + (0 + ... + Keeps<I>::is);
  Arr<T, M> v; v.held = a.held; if (v.held) ++*v.held;
  Int skip = 0; int in = 0, out = 0;
  (narrow(a, in++, skip, v.n, v.s, out, i), ...);
  for (; in < N; in++) v.n[out] = a.n[in], v.s[out++] = a.s[in];
  v.p = a.p + skip;
  return v;
}
template <class T, int N> Arr<T, N> rows(const Arr<T, N> &a, const Arr<Int, 1> &which) {
  Int n[N]; for (int i = 0; i < N; i++) n[i] = a.n[i]; n[0] = which.n[0];
  auto out = blank<T, N>(n); each(out, [&](T &x, Int i, Int j, Int k) { x = pick(a, at(which, i), j, k); }); return out;
}
template <class T> Arr<T, 1> &scale(Arr<T, 1> &a, const Arr<Int, 1> &which, double by) { for (Int i = 0; i < which.n[0]; i++) at(a, at(which, i)) *= by; return a; }

inline double least_of(double a) { return a; }
template <class... R> double least_of(double a, double b, R... r) { return least_of(b < a ? b : a, r...); }
inline double most_of(double a) { return a; }
template <class... R> double most_of(double a, double b, R... r) { return most_of(b > a ? b : a, r...); }

// How Python hands arrays over: address, lengths and steps (in elements), one after another.
template <class T, int N> Arr<T, N> given(Int *&w) { Arr<T, N> a; a.p = (T *)(unsigned long)*w++; for (int i = 0; i < N; i++) a.n[i] = *w++; for (int i = 0; i < N; i++) a.s[i] = *w++; return a; }
template <class T, int N> void give(Int *&w, const Arr<T, N> &a) { if (a.held) ++*a.held; *w++ = (Int)(unsigned long)a.held; *w++ = (Int)(unsigned long)a.p; for (int i = 0; i < N; i++) *w++ = a.n[i]; for (int i = 0; i < N; i++) *w++ = a.s[i]; }
