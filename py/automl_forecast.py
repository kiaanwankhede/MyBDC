"""Forecasting models of AutoML and how MLflow loads them.

Three small algorithms of MyBDC, written with NumPy:
  Additive  trend with changepoints plus Fourier seasons, in the place of Prophet
  Arima     seasonal ARIMA, its order comes from the corrected Akaike criterion, in the place of Auto-ARIMA
  Net       a small network that reads the last values and gives the next one with its spread, for all series together, in the place of DeepAR
A model file is JSON: everything that a forecast needs, for each time series.
"""
import json
import math
import os

import numpy as np
import pandas as pd

# forecast frequency -> size of a step, steps of one season
STEPS = {"1 second": (1, 60), "1 minute": (60, 60), "5 minutes": (300, 12), "10 minutes": (600, 6), "15 minutes": (900, 4), "30 minutes": (1800, 48), "Hourly": (3600, 24),
         "Daily": (86400, 7), "Weekly": (604800, 52), "Monthly": (1, 12), "Quarterly": (3, 4), "Yearly": (12, 1)}
MONTHS = ("Monthly", "Quarterly", "Yearly")
Z = 1.2816  # borders of the interval in which 80 % of the values are expected


# ---------- steps in time ----------
class Clock:
    """Turns moments into numbers of steps and back."""

    def __init__(self, freq, anchor, day=1):
        self.freq, self.anchor, self.day = freq, pd.Timestamp(anchor), day
        self.size, self.season = STEPS[freq]

    @classmethod
    def of(cls, freq, times):
        first, days = times.min(), times.dt.day
        end = bool((times + pd.offsets.Day(1)).dt.is_month_start.all())
        return cls(freq, first, 31 if end else int(days.mode()[0]))

    def number(self, times):
        t = pd.Series(pd.to_datetime(times)).reset_index(drop=True)
        if self.freq in MONTHS:
            return ((t.dt.year - self.anchor.year) * 12 + t.dt.month - self.anchor.month).floordiv(self.size).to_numpy()
        return np.floor_divide((t - self.anchor).dt.total_seconds().to_numpy(), self.size).astype(int)

    def moment(self, numbers):
        n = np.asarray(numbers, dtype=int)
        if self.freq in MONTHS:
            m = self.anchor.year * 12 + self.anchor.month - 1 + n * self.size
            first = pd.to_datetime(pd.DataFrame({"year": m // 12, "month": m % 12 + 1, "day": 1}))
            return first + pd.to_timedelta(np.minimum(self.day, first.dt.days_in_month) - 1, unit="D") + (self.anchor - self.anchor.normalize())
        return pd.Series(self.anchor + pd.to_timedelta(n * self.size, unit="s"))

    def save(self):
        return {"freq": self.freq, "anchor": self.anchor.isoformat(), "day": self.day}


def seasons(clock, numbers, length):
    """Sines and cosines for year, week and day, as far as the series is long enough to show them."""
    t = clock.moment(numbers)
    second = clock.size * (30.44 * 86400 if clock.freq in MONTHS else 1)
    span = length * second / 86400  # days
    out = []

    def waves(phase, order):
        for i in range(1, order + 1):
            out.append(np.sin(2 * math.pi * i * phase))
            out.append(np.cos(2 * math.pi * i * phase))
    per_year = 365.25 * 86400 / second
    if span > 380 and per_year > 1.5:
        waves(((t.dt.dayofyear - 1) / 365.25).to_numpy(), int(min(5, per_year // 2 - 1, max(1, length // 8))))
    if second < 604800 and span >= 14:
        waves(((t.dt.dayofweek + t.dt.hour / 24) / 7).to_numpy(), 3 if second <= 86400 else 1)
    if second < 86400 and span >= 2:
        waves(((t.dt.hour * 3600 + t.dt.minute * 60 + t.dt.second) / 86400).to_numpy(), 4)
    return np.column_stack(out) if out else np.zeros((len(t), 0))


def off(clock, numbers, holidays):
    """One column that is 1 on public holidays."""
    if not holidays:
        return np.zeros((len(numbers), 0))
    days = clock.moment(numbers).dt.strftime("%Y-%m-%d")
    return days.isin(set(holidays)).to_numpy(dtype=float)[:, None]


def encode(df, columns):
    """Numbers for the columns that help the forecast. Text becomes one column of 0 and 1 for each value."""
    return np.column_stack([(df[c].astype(str) == v).to_numpy(float) if v is not None else pd.to_numeric(df[c]).to_numpy(float) for c, v in columns])


# ---------- trend and seasons ----------
class Additive:
    name = "Prophet"

    @staticmethod
    def fit(y, start, clock, p, holidays=(), extra=None):
        n = len(y)
        log = p["seasonality_mode"] == "multiplicative"
        v = np.log(y) if log else np.asarray(y, float)
        shift, scale = float(v.mean()), float(np.abs(v - v.mean()).max()) or 1.0
        v = (v - shift) / scale
        k = np.arange(n)
        t = k / max(1, n - 1)
        count = min(25, max(0, int(n * 0.8) - 2))
        cuts = np.linspace(0, 0.8, count + 2)[1:-1]
        S = seasons(clock, start + k, n)
        H = off(clock, start + k, holidays)
        more = {}
        if extra is not None:
            m, d = extra.mean(0), extra.std(0)
            d[d == 0] = 1.0
            H = np.column_stack([H, (extra - m) / d])
            more = {"mean": m.tolist(), "std": d.tolist(), "now": extra[-1].tolist()}
        X = np.column_stack([np.ones(n), t, np.maximum(0, t[:, None] - cuts), S, H])
        prior = np.concatenate([[1e-6, 1 / 25], np.full(count, 1.0), np.full(S.shape[1] + H.shape[1], 1 / p["seasonality_prior_scale"] ** 2)])
        noise, w = 0.05, np.ones(count)
        for _ in range(12):  # the changes of the trend get a prior that keeps most of them near zero
            d = prior.copy()
            d[2:2 + count] = w / p["changepoint_prior_scale"]
            b = np.linalg.solve(X.T @ X + noise * np.diag(d), X.T @ v)
            w = 1 / (np.abs(b[2:2 + count]) + 0.02)
            noise = max(1e-5, float(np.mean((v - X @ b) ** 2)))
        jumps = float(np.abs(b[2:2 + count]).mean()) if count else 0.0
        return {"b": b.tolist(), "cuts": cuts.tolist(), "n": n, "start": int(start), "shift": shift, "scale": scale, "log": log, "s": math.sqrt(noise * n / max(1, n - min(n - 1, 2 + S.shape[1] + H.shape[1]))), "jumps": jumps, "off": bool(holidays), **more}

    @staticmethod
    def predict(m, clock, numbers, holidays=(), extra=None):
        k = np.asarray(numbers) - m["start"]
        t = k / max(1, m["n"] - 1)
        H = off(clock, numbers, holidays) if holidays else np.zeros((len(k), 1 if m["off"] else 0))
        if "mean" in m:  # without values for the future, the last known ones stay
            v = np.repeat([m["now"]], len(k), 0) if extra is None else np.where(np.isnan(extra), m["now"], extra)
            H = np.column_stack([H, (v - m["mean"]) / np.array(m["std"])])
        X = np.column_stack([np.ones(len(k)), t, np.maximum(0, t[:, None] - np.array(m["cuts"])), seasons(clock, numbers, m["n"]), H])
        mid = X @ np.array(m["b"])
        ahead = np.maximum(0, t - 1)
        s = np.sqrt(m["s"] ** 2 + (m["jumps"] * ahead) ** 2 * (1 + len(m["cuts"]) * ahead))
        low, high = mid - Z * s, mid + Z * s
        back = (lambda v: np.exp(np.clip(v * m["scale"] + m["shift"], -700, 700))) if m["log"] else (lambda v: v * m["scale"] + m["shift"])
        return back(mid), back(low), back(high)


# ---------- seasonal ARIMA ----------
def _poly(values, gap=1, sign=1.0):
    out = np.zeros(len(values) * gap + 1)
    out[0] = 1
    for i, v in enumerate(values):
        out[(i + 1) * gap] = sign * v
    return out


def _roots_ok(poly):
    r = np.trim_zeros(poly, "b")
    return len(r) < 2 or bool(np.all(np.abs(np.roots(r[::-1])) > 1.001))


def _drift(w):
    """The KPSS statistic: large when the level of a series wanders."""
    n, e = len(w), w - w.mean()
    lags = int(3 * math.sqrt(n) / 13)
    v = (e @ e + 2 * sum((1 - j / (lags + 1)) * (e[j:] @ e[:-j]) for j in range(1, lags + 1))) / n
    return float(np.sum(np.cumsum(e) ** 2) / n ** 2 / v) if v > 1e-12 * (1 + abs(w.mean())) else 0.0


class Arima:
    name = "ARIMA"

    @staticmethod
    def _errors(x, w, o, m):
        from scipy.signal import lfilter
        p, q, P, Q = o
        ar = np.convolve(_poly(x[:p], 1, -1), _poly(x[p + q:p + q + P], m, -1))
        ma = np.convolve(_poly(x[p:p + q]), _poly(x[p + q + P:], m))
        if not (_roots_ok(ar) and _roots_ok(ma)):
            return None, ar, ma
        e = lfilter(ar, ma, w)
        e[:min(len(ar) - 1, len(w) // 3)] = 0
        return e, ar, ma

    @classmethod
    def _try(cls, w, o, m):
        from scipy.optimize import minimize
        k = sum(o)

        def cost(x):
            e = cls._errors(x, w, o, m)[0]
            return 1e6 if e is None else math.log(max(1e-12, float(np.mean(e ** 2))))
        x = np.zeros(k) + 0.05
        if k:
            x = minimize(cost, x, method="Nelder-Mead", options={"maxiter": 90 * k, "xatol": 2e-3, "fatol": 1e-4}).x
        n = len(w)
        c = n * cost(x) + 2 * (k + 1) * n / max(1, n - k - 2)
        return c, x

    @classmethod
    def fit(cls, y, start, clock, p, holidays=(), extra=None):
        y = np.asarray(y, float)
        n, m = len(y), clock.season if p["seasonal"] and clock.season > 1 and len(y) >= 2 * clock.season + 4 else 1
        D = 0
        if m > 1:  # a season that explains a good part of the series is taken out by differences
            r = pd.Series(y).rolling(m, center=True, min_periods=1).mean().to_numpy()
            s = y - r
            wave = np.array([s[i::m].mean() for i in range(m)])
            rest = s - wave[np.arange(n) % m]
            D = int(1 - rest.var() / max(1e-12, s.var()) > 0.64)
        w = y[m:] - y[:-m] if D else y
        d = 0
        while d < 2 and len(w) > 8 and _drift(w) > 0.463:
            w, d = np.diff(w), d + 1
        mean = float(w.mean()) if d + D < 2 else 0.0
        scale = float(w.std()) or 1.0
        z = (w - mean) / scale
        most = 1 if len(z) < 30 else 2
        seen, best = {}, None

        def look(o):
            nonlocal best
            if o in seen or any(v < 0 for v in o) or o[0] > most or o[1] > most or o[2] > 1 or o[3] > 1 or (m == 1 and o[2] + o[3]) or sum(o) * 3 > len(z):
                return
            seen[o] = cls._try(z, o, m)
            if best is None or seen[o][0] < seen[best][0] - 1e-9:
                best = o
        for o in ((1, 1, 1, 0) if m > 1 else (1, 1, 0, 0), (0, 0, 0, 0), (1, 0, 0, 0), (0, 1, 0, 1) if m > 1 else (0, 1, 0, 0)):
            look(o)
        while True:  # step by step to the neighbour with the smallest criterion
            here = best
            for i in range(4):
                for v in (-1, 1):
                    look(tuple(x + v * (j == i) for j, x in enumerate(here)))
            if best == here:
                break
        e, ar, ma = cls._errors(seen[best][1], z, best, m)
        full = ar
        for _ in range(d):
            full = np.convolve(full, [1, -1])
        if D:
            full = np.convolve(full, _poly([1], m, -1))
        const = mean * float(ar.sum())
        a, b = -full[1:], ma[1:]
        return {"a": a.tolist(), "b": b.tolist(), "c": const, "y": y[-max(1, len(a)):].tolist(), "e": (e[-max(1, len(b)):] * scale).tolist(), "s": float(np.std(e[len(ar) - 1:] if len(e) > len(ar) + 4 else e)) * scale,
                "last": int(start) + n - 1, "fit": (y[len(y) - len(e):] - e * scale).tolist(), "from": int(start) + len(y) - len(e), "order": [best[0], d, best[1]], "seasonal_order": [best[2], D, best[3], m], "aicc": round(seen[best][0], 3)}

    @staticmethod
    def predict(m, clock, numbers, holidays=(), extra=None):
        k = np.asarray(numbers) - m["last"]
        far = max(1, int(k.max()))
        a, b = np.array(m["a"]), np.array(m["b"])
        y, e = list(m["y"]), list(m["e"])
        psi = [1.0]
        for h in range(far):
            v = m["c"] + sum(a[i] * y[-1 - i] for i in range(min(len(a), len(y)))) + sum(b[i] * e[-1 - i] for i in range(min(len(b), len(e))))
            y.append(v)
            e.append(0.0)
            psi.append((b[h] if h < len(b) else 0.0) + sum(a[i] * psi[h - i] for i in range(min(len(a), h + 1))))
        ahead = np.array(y[-far:])
        s = m["s"] * np.sqrt(np.cumsum(np.square(psi[:far])))
        mid, wide = np.empty(len(k)), np.empty(len(k))
        for i, x in enumerate(k):
            if x > 0:
                mid[i], wide[i] = ahead[x - 1], s[x - 1]
            else:
                j = int(x + m["last"] - m["from"])
                mid[i], wide[i] = m["fit"][j] if 0 <= j < len(m["fit"]) else m["fit"][0], m["s"]
        return mid, mid - Z * wide, mid + Z * wide


# ---------- a network for all series together ----------
class Net:
    name = "DeepAR"

    @staticmethod
    def rows(y, start, clock, back, length):
        """Windows of a series: the last values, the season, and the value that follows."""
        n = len(y)
        at = np.arange(back, n)
        lags = np.stack([y[i - back:i] for i in at])
        level, size = lags.mean(1, keepdims=True), np.abs(lags - lags.mean(1, keepdims=True)).mean(1, keepdims=True) + 1e-9 + 0.02 * np.abs(lags).mean(1, keepdims=True)
        return np.column_stack([(lags - level) / size, seasons(clock, start + at, length)]), (y[at][:, None] - level) / size

    @classmethod
    def fit(cls, all_y, starts, clock, p, weights):
        shortest = min(len(y) for y in all_y)
        back, length = max(2, min(p["context_length"], shortest // 2)), shortest
        parts = [cls.rows(np.asarray(y, float), s, clock, back, length) for y, s in zip(all_y, starts)]
        X, T = np.concatenate([a for a, _ in parts]), np.concatenate([b for _, b in parts])
        w = np.concatenate([np.full(len(b), v) for (_, b), v in zip(parts, weights)])[:, None]
        w = w / w.mean()
        rng = np.random.default_rng(42)
        h = p["num_cells"]
        W = [rng.normal(0, 1 / math.sqrt(X.shape[1]), (X.shape[1], h)), np.zeros(h), rng.normal(0, 0.1, (h, 2)), np.zeros(2)]
        M, V = [np.zeros_like(x) for x in W], [np.zeros_like(x) for x in W]
        size = min(256, len(X))
        for step in range(1, p["epochs"] * max(1, len(X) // size) + 1):
            i = rng.choice(len(X), size, replace=False)
            x = X[i] + rng.normal(0, 0.03, (size, X.shape[1]))
            a = np.tanh(x @ W[0] + W[1])
            o = a @ W[2] + W[3]
            mu, ls = o[:, :1], np.clip(o[:, 1:], -4, 3)
            r = (T[i] - mu) * np.exp(-ls)
            g = np.column_stack([-r * np.exp(-ls), 1 - r ** 2]) * w[i] / size
            ga = (g @ W[2].T) * (1 - a ** 2)
            G = [x.T @ ga + 1e-3 * W[0] / 10, ga.sum(0), a.T @ g + 1e-3 * W[2] / 10, g.sum(0)]
            for j in range(4):
                M[j] = 0.9 * M[j] + 0.1 * G[j]
                V[j] = 0.999 * V[j] + 0.001 * G[j] ** 2
                W[j] = W[j] - p["learning_rate"] * (M[j] / (1 - 0.9 ** step)) / (np.sqrt(V[j] / (1 - 0.999 ** step)) + 1e-8)
        net = {"w": [np.round(x, 6).tolist() for x in W], "back": back, "length": length}
        return net, [{"y": np.asarray(y, float)[-2 * back - 24:].tolist(), "last": int(s) + len(y) - 1} for y, s in zip(all_y, starts)]

    @classmethod
    def predict(cls, m, net, clock, numbers, holidays=()):
        k = np.asarray(numbers)
        W = [np.array(x) for x in net["w"]]
        back, far = net["back"], max(1, int(k.max()) - m["last"])
        rng = np.random.default_rng(7)
        paths = np.repeat(np.array(m["y"][-back:])[None, :], 200, 0)
        season = seasons(clock, m["last"] + 1 + np.arange(far), net["length"])

        def one(lags, wave):
            level = lags.mean(1, keepdims=True)
            size = np.abs(lags - level).mean(1, keepdims=True) + 1e-9 + 0.02 * np.abs(lags).mean(1, keepdims=True)
            o = np.tanh(np.column_stack([(lags - level) / size, np.repeat(wave[None, :], len(lags), 0)]) @ W[0] + W[1]) @ W[2] + W[3]
            return level[:, 0] + size[:, 0] * o[:, 0], size[:, 0] * np.exp(np.clip(o[:, 1], -4, 3))
        for h in range(far):
            mu, s = one(paths[:, -back:], season[h])
            paths = np.column_stack([paths, mu + s * rng.standard_normal(200)])
        ahead = paths[:, back:]
        y = np.array(m["y"])
        out = np.empty((3, len(k)))
        for i, x in enumerate(k - m["last"]):
            if x > 0:
                out[:, i] = ahead[:, x - 1].mean(), np.quantile(ahead[:, x - 1], 0.1), np.quantile(ahead[:, x - 1], 0.9)
            else:
                j = min(max(len(y) - 1 + int(x), back), len(y) - 1)
                mu, s = one(y[None, j - back:j], seasons(clock, [m["last"] + x], net["length"])[0])
                out[:, i] = mu[0], mu[0] - Z * s[0], mu[0] + Z * s[0]
        return out[0], out[1], out[2]


ALGORITHMS = {a.name: a for a in (Additive, Arima, Net)}


def train(algorithm, params, series, clock, weights=None, holidays=(), extra=None):
    """Fits one algorithm to all series: a list of (values, number of the first step). extra has a matrix for each series."""
    if algorithm == Net.name:
        net, states = Net.fit([y for y, _ in series], [s for _, s in series], clock, params, weights or [1.0] * len(series))
        return {"net": net, "states": states}
    return {"states": [ALGORITHMS[algorithm].fit(y, s, clock, params, holidays, extra[i] if extra else None) for i, (y, s) in enumerate(series)]}


def forecast(algorithm, fitted, i, clock, numbers, holidays=(), extra=None):
    if algorithm == Net.name:
        return Net.predict(fitted["states"][i], fitted["net"], clock, numbers, holidays)
    return ALGORITHMS[algorithm].predict(fitted["states"][i], clock, numbers, holidays, extra)


# ---------- the model in MLflow ----------
class ForecastModel:
    """Gives the forecast for rows with a time and, for several series, the columns that name the series."""

    def __init__(self, doc):
        self.doc = doc
        c = doc["clock"]
        self.clock = Clock(c["freq"], c["anchor"], c["day"])
        self.index = {tuple(k): i for i, k in enumerate(doc["series"])}

    def predict(self, model_input, params=None):
        d = self.doc
        df = pd.DataFrame(model_input).reset_index(drop=True)
        times, ids, target = d["time_column"], d["identifiers"], d["target"]
        missing = [c for c in [times, *ids] if c not in df.columns]
        if missing:
            raise ValueError(f"The input needs the columns {', '.join([times, *ids])}. Missing: {', '.join(missing)}.")
        out = pd.DataFrame(np.nan, index=df.index, columns=[target, f"{target}_lower", f"{target}_upper"])
        numbers = self.clock.number(df[times])
        columns = d.get("columns") or []
        extra = encode(df, columns) if columns and all(c in df.columns for c, _ in columns) else None
        keys = [tuple(str(v) for v in r) for r in df[ids].itertuples(index=False)] if ids else [()] * len(df)
        for key in dict.fromkeys(keys):
            if key not in self.index:
                raise ValueError(f"The model knows no time series {', '.join(f'{c} = {v}' for c, v in zip(ids, key))}.")
            at = [i for i, k in enumerate(keys) if k == key]
            out.iloc[at] = np.column_stack(forecast(d["algorithm"], d["fitted"], self.index[key], self.clock, numbers[at], d["holidays"], None if extra is None else extra[at]))
        return out


def _load_pyfunc(path):
    with open(os.path.join(path, "model.json") if os.path.isdir(path) else path) as f:
        return ForecastModel(json.load(f))
