import { useState, useEffect, useMemo, useCallback } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const DEFAULTS = {
  spending: 40000,
  savings: 1000000,
  retAge: 50,
  retYears: 50,
  sex: "M",
  mortalityKey: "ssa-avg",
  stockPct: 60,
  bondPct: 38,
  cashPct: 2,
  taxRate: 0,
  fees: 0.5,
  spendFlex: 0,
  flexThreshold: 100,
  extraIncome: 0,
  extraIncomeStart: 50,
  extraIncomeEnd: 70,
  extraExpense: 0,
  extraExpenseStart: 50,
  extraExpenseEnd: 70,
  showDeath: true,
  showBalLow: true,
  showBal2x: true,
  showBal5x: true,
};

const NUM_CYCLES = 1000;
const MAX_YEARS = 65;

const SSA_MALE = [
  0.005, 0.0055, 0.006, 0.0066, 0.0073, 0.008, 0.0088, 0.0097, 0.0107, 0.0118,
  0.013, 0.0144, 0.016, 0.0178, 0.0198, 0.022, 0.0244, 0.0271, 0.0301, 0.0334,
  0.0371, 0.0413, 0.046, 0.0513, 0.0573, 0.064, 0.0715, 0.0798, 0.089, 0.0993,
  0.1107, 0.1233, 0.1372, 0.1526, 0.1695, 0.188, 0.2083, 0.2306, 0.2551,
  0.2819, 0.311, 0.3429, 0.3776, 0.4156, 0.4575, 0.5028, 0.5525, 0.607,
  0.667, 0.732, 0.8, 0.87, 0.94, 0.97, 0.99, 1, 1, 1, 1, 1, 1,
];

const SSA_FEMALE = [
  0.003, 0.0033, 0.0037, 0.0041, 0.0046, 0.0051, 0.0057, 0.0063, 0.007,
  0.0078, 0.0087, 0.0098, 0.011, 0.0124, 0.014, 0.0158, 0.0179, 0.0202,
  0.0228, 0.0258, 0.0292, 0.033, 0.0374, 0.0424, 0.0481, 0.0546, 0.0621,
  0.0706, 0.0803, 0.0913, 0.1038, 0.118, 0.134, 0.1523, 0.1729, 0.1964,
  0.2228, 0.2528, 0.2864, 0.3239, 0.3654, 0.4118, 0.4638, 0.5218, 0.5872,
  0.6592, 0.7197, 0.786, 0.857, 0.935, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
];

const MORTALITY = {
  "ssa-avg": { M: SSA_MALE, F: SSA_FEMALE },
  healthy: {
    M: SSA_MALE.map((q) => q * 0.65),
    F: SSA_FEMALE.map((q) => q * 0.65),
  },
  "low-le": {
    M: SSA_MALE.map((q) => Math.min(1, q * 1.4)),
    F: SSA_FEMALE.map((q) => Math.min(1, q * 1.4)),
  },
};

const P = {
  bg: "#f5f6f8",
  cardAlt: "#f9fafb",
  border: "#e5e7eb",
  borderFocus: "#3b82f6",
  text: "#111827",
  text2: "#4b5563",
  text3: "#9ca3af",
  blue: "#2563eb",
  blueLight: "#eff6ff",
  green: "#059669",
  greenLight: "#ecfdf5",
  red: "#dc2626",
  redLight: "#fef2f2",
  amber: "#d97706",
  amberLight: "#fffbeb",
};

const CHART = {
  bal5x: "#064e3b",
  bal2x: "#059669",
  balOk: "#34d399",
  balLow: "#a7f3d0",
  broke: "#f87171",
  death: "#d1d5db",
};

const TOOLTIPS = {
  taxRate:
    "Estimated blended tax rate applied to retirement withdrawals. Higher tax rates mean you may need to withdraw more to net the same annual spending amount.",
  fees:
    "Estimated annual portfolio cost, including advisory fees, fund expenses, or management fees. Higher fees reduce long-term portfolio growth.",
  spendFlex:
    "The percentage reduction in spending you are willing to make if your portfolio falls below the flex threshold.",
  flexThreshold:
    "Portfolio level, relative to starting savings, that triggers spending cuts. Example: 100% means spending is reduced once the portfolio drops below its starting value.",
};

function mulberry32(seed) {
  return function random() {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianPair(rng) {
  let u;
  let v;
  let s;
  do {
    u = 2 * rng() - 1;
    v = 2 * rng() - 1;
    s = u * u + v * v;
  } while (s >= 1 || s === 0);

  const m = Math.sqrt((-2 * Math.log(s)) / s);
  return [u * m, v * m];
}

function generateCycles() {
  const rng = mulberry32(42);
  const cycles = [];

  for (let c = 0; c < NUM_CYCLES; c += 1) {
    const years = [];
    for (let y = 0; y < MAX_YEARS; y += 1) {
      const [g1, g2] = gaussianPair(rng);
      const [g3] = gaussianPair(rng);
      years.push({
        stock: 0.065 + 0.17 * g1,
        bond: 0.02 + 0.08 * (0.3 * g1 + 0.954 * g2),
        cash: 0.005 + 0.02 * g3,
      });
    }
    cycles.push(years);
  }

  return cycles;
}

const CYCLES = generateCycles();

const fmt = (n) =>
  Number(n || 0).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

const pct = (n) => `${Number(n || 0).toFixed(1)}%`;
const clamp = (n, min, max) => Math.min(max, Math.max(min, Number.isFinite(+n) ? +n : min));

function normalizeAllocation(changedKey, rawValue, prev) {
  const next = { ...prev, [changedKey]: rawValue };

  if (changedKey === "stockPct") {
    const stock = clamp(rawValue, 0, 100);
    const cash = clamp(prev.cashPct, 0, 100 - stock);
    next.stockPct = stock;
    next.cashPct = cash;
    next.bondPct = 100 - stock - cash;
  } else if (changedKey === "bondPct") {
    const bond = clamp(rawValue, 0, 100);
    const stock = clamp(prev.stockPct, 0, 100 - bond);
    next.bondPct = bond;
    next.stockPct = stock;
    next.cashPct = 100 - stock - bond;
  } else if (changedKey === "cashPct") {
    const cash = clamp(rawValue, 0, 100);
    const stock = clamp(prev.stockPct, 0, 100 - cash);
    next.cashPct = cash;
    next.stockPct = stock;
    next.bondPct = 100 - stock - cash;
  }

  return next;
}

const profileStorage = {
  async get(key) {
    if (typeof window === "undefined") return null;
    if (window.storage?.get) return window.storage.get(key);
    const value = window.localStorage?.getItem(key);
    return value ? { value } : null;
  },
  async set(key, value) {
    if (typeof window === "undefined") return { value };
    if (window.storage?.set) return window.storage.set(key, value);
    window.localStorage?.setItem(key, value);
    return { value };
  },
};

function simulate(params) {
  const {
    spending,
    savings,
    retAge,
    retYears,
    sex,
    mortalityKey,
    stockPct,
    bondPct,
    cashPct,
    taxRate,
    fees,
    spendFlex,
    flexThreshold,
    extraIncome,
    extraIncomeStart,
    extraIncomeEnd,
    extraExpense,
    extraExpenseStart,
    extraExpenseEnd,
    showDeath,
    showBalLow,
    showBal2x,
    showBal5x,
  } = params;

  const sA = stockPct / 100;
  const bA = bondPct / 100;
  const cA = cashPct / 100;
  const tx = Math.min(0.95, Math.max(0, taxRate / 100));
  const fe = Math.max(0, fees / 100);
  const fl = Math.max(0, spendFlex / 100);
  const fTh = Math.max(0, flexThreshold / 100);
  const mort = MORTALITY[mortalityKey]?.[sex] || SSA_MALE;
  const data = [];
  const cycleCount = CYCLES.length;

  if (!cycleCount) return data;

  for (let yr = 0; yr <= retYears; yr += 1) {
    let broke = 0;
    let balLow = 0;
    let balOk = 0;
    let bal2x = 0;
    let bal5x = 0;

    for (let c = 0; c < cycleCount; c += 1) {
      let bal = savings;
      let failed = false;

      for (let y = 0; y < yr; y += 1) {
        if (bal <= 0) {
          failed = true;
          break;
        }

        const r = CYCLES[c][y % MAX_YEARS];
        bal *= 1 + sA * r.stock + bA * r.bond + cA * r.cash - fe;

        let sp = spending;
        if (fl > 0 && bal < savings * fTh) sp *= 1 - fl;

        const currentAge = retAge + y;
        let cashFlowOffset = 0;
        if (extraIncome > 0 && currentAge >= extraIncomeStart && currentAge <= extraIncomeEnd) {
          cashFlowOffset += extraIncome;
        }
        if (extraExpense > 0 && currentAge >= extraExpenseStart && currentAge <= extraExpenseEnd) {
          cashFlowOffset -= extraExpense;
        }

        const netSpendingNeed = sp - cashFlowOffset;
        bal -= netSpendingNeed > 0 ? netSpendingNeed / (1 - tx) : netSpendingNeed;
      }

      if (failed || bal <= 0) broke += 1;
      else if (bal < savings) balLow += 1;
      else if (bal < savings * 2) balOk += 1;
      else if (bal < savings * 5) bal2x += 1;
      else bal5x += 1;
    }

    let deathPct = 0;
    if (showDeath) {
      let survival = 1;
      for (let y = 0; y < yr; y += 1) {
        const idx = retAge + y - 50;
        const qx = idx >= 0 && idx < mort.length ? mort[idx] : idx >= mort.length ? 1 : 0;
        survival *= 1 - qx;
      }
      deathPct = (1 - survival) * 100;
    }

    const rBroke = (broke / cycleCount) * 100;
    const rBalLow = (balLow / cycleCount) * 100;
    const rBalOk = (balOk / cycleCount) * 100;
    const rBal2x = (bal2x / cycleCount) * 100;
    const rBal5x = (bal5x / cycleCount) * 100;
    const alivePct = 100 - deathPct;
    const rawTotal = rBroke + rBalLow + rBalOk + rBal2x + rBal5x;
    const scale = rawTotal > 0 ? alivePct / rawTotal : 0;

    const sBalLow = showBalLow ? rBalLow * scale : 0;
    const sBal2x = showBal2x ? rBal2x * scale : 0;
    const sBal5x = showBal5x ? rBal5x * scale : 0;

    data.push({
      age: retAge + yr,
      broke: rBroke * scale,
      balLow: sBalLow,
      balOk:
        rBalOk * scale +
        (!showBalLow ? rBalLow * scale : 0) +
        (!showBal2x ? rBal2x * scale : 0) +
        (!showBal5x ? rBal5x * scale : 0),
      bal2x: sBal2x + (!showBal5x && showBal2x ? rBal5x * scale : 0),
      bal5x: sBal5x,
      death: showDeath ? deathPct : 0,
    });
  }

  return data;
}

function runSmokeTests() {
  console.assert(CYCLES.length === NUM_CYCLES, "Monte Carlo cycle count should match NUM_CYCLES");
  console.assert(CYCLES.every((cycle) => cycle.length === MAX_YEARS), "each Monte Carlo cycle should include MAX_YEARS annual returns");

  const testParams = { ...DEFAULTS, retYears: 5 };
  const result = simulate(testParams);
  console.assert(result.length === 6, "simulate should include year zero plus each retirement year");
  console.assert(result[0].age === testParams.retAge, "first row should start at retirement age");
  console.assert(result.every((row) => Number.isFinite(row.broke)), "simulation outputs should be numeric");

  const normalized = normalizeAllocation("stockPct", 70, { stockPct: 60, bondPct: 38, cashPct: 2 });
  console.assert(normalized.stockPct + normalized.bondPct + normalized.cashPct === 100, "allocation should remain normalized to 100%");

  const noDeath = simulate({ ...DEFAULTS, retYears: 1, showDeath: false });
  const last = noDeath[noDeath.length - 1];
  const total = last.broke + last.balLow + last.balOk + last.bal2x + last.bal5x + last.death;
  console.assert(Math.abs(total - 100) < 0.001, "stacked outcome areas should sum to approximately 100%");
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  return (
    <div
      style={{
        background: "#fff",
        border: `1px solid ${P.border}`,
        borderRadius: 10,
        padding: "14px 18px",
        fontSize: 13,
        color: P.text,
        boxShadow: "0 8px 30px rgba(0,0,0,0.08)",
        fontFamily: "'Source Sans 3', sans-serif",
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: 8, fontSize: 15, borderBottom: `1px solid ${P.border}`, paddingBottom: 8 }}>
        Age {label}
      </div>
      {payload
        .filter((p) => p.value > 0.05)
        .map((p, i) => (
          <div key={`${p.dataKey}-${i}`} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, lineHeight: 1.7 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: p.color, flexShrink: 0 }} />
            <span style={{ flex: 1, color: P.text2 }}>{p.name}</span>
            <span style={{ fontWeight: 700, fontFamily: "'Source Code Pro', monospace", fontSize: 13 }}>{pct(p.value)}</span>
          </div>
        ))}
    </div>
  );
}

function Field({ label, value, onChange, prefix, suffix, tooltip, type = "number", min, max, step }) {
  const [focused, setFocused] = useState(false);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <label style={{ fontSize: 12, fontWeight: 700, color: P.text2, letterSpacing: "0.01em", display: "flex", alignItems: "center", gap: 6, minHeight: 18 }}>
        <span>{label}</span>
        {tooltip && (
          <span
            title={tooltip}
            aria-label={`${label} information`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 15,
              height: 15,
              borderRadius: "50%",
              border: `1px solid ${P.border}`,
              color: P.text3,
              fontSize: 10,
              cursor: "help",
              background: "#fff",
              fontWeight: 800,
            }}
          >
            i
          </span>
        )}
      </label>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          background: focused ? "#fff" : P.cardAlt,
          border: `1.5px solid ${focused ? P.borderFocus : P.border}`,
          borderRadius: 8,
          overflow: "hidden",
          transition: "all 0.15s",
          boxShadow: focused ? "0 0 0 3px rgba(59,130,246,0.1)" : "none",
        }}
      >
        {prefix && <span style={{ paddingLeft: 11, color: P.text3, fontSize: 14, fontWeight: 600 }}>{prefix}</span>}
        <input
          type={type}
          value={value}
          min={min}
          max={max}
          step={step || 1}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(type === "number" ? +e.target.value : e.target.value)}
          style={{
            flex: 1,
            minWidth: 0,
            width: "100%",
            background: "transparent",
            border: "none",
            outline: "none",
            color: P.text,
            fontSize: 14,
            fontWeight: 600,
            padding: "10px 11px",
            fontFamily: "'Source Code Pro', monospace",
          }}
        />
        {suffix && <span style={{ paddingRight: 11, color: P.text3, fontSize: 13, fontWeight: 600 }}>{suffix}</span>}
      </div>
    </div>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 14, color: P.text, fontWeight: 500 }}>
      <div
        role="switch"
        aria-checked={checked}
        tabIndex={0}
        onClick={(e) => {
          e.preventDefault();
          onChange(!checked);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onChange(!checked);
          }
        }}
        style={{ width: 42, height: 24, borderRadius: 12, position: "relative", flexShrink: 0, background: checked ? P.green : "#d1d5db", transition: "background 0.2s", outline: "none" }}
      >
        <div style={{ width: 20, height: 20, borderRadius: 10, background: "#fff", position: "absolute", top: 2, left: checked ? 20 : 2, transition: "left 0.2s", boxShadow: "0 1px 4px rgba(0,0,0,0.15)" }} />
      </div>
      {label}
    </label>
  );
}

export default function RetirementCalculator() {
  const [params, setParams] = useState(DEFAULTS);
  const [saved, setSaved] = useState([]);
  const [profName, setProfName] = useState("");
  const [toast, setToast] = useState("");
  const [tab, setTab] = useState("basics");

  useEffect(() => {
    try {
      if (import.meta.env?.DEV) runSmokeTests();
    } catch {
      // no-op for non-Vite environments
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const response = await profileStorage.get("ret-profiles");
        if (response?.value) setSaved(JSON.parse(response.value));
      } catch {
        setSaved([]);
      }
    })();
  }, []);

  const set = useCallback((key, value) => {
    setParams((prev) => normalizeAllocation(key, value, prev));
  }, []);

  const data = useMemo(() => simulate(params), [params]);
  const cycleLabel = `${NUM_CYCLES.toLocaleString("en-US")} Monte Carlo simulations`;

  const successRate = useMemo(() => {
    const last = data[data.length - 1];
    if (!last) return 0;
    const successful = (last.balLow || 0) + (last.balOk || 0) + (last.bal2x || 0) + (last.bal5x || 0);
    const alive = 100 - (last.death || 0);
    return alive > 0 ? (successful / alive) * 100 : 0;
  }, [data]);

  const wr = useMemo(() => (params.savings > 0 ? ((params.spending / params.savings) * 100).toFixed(1) : "0.0"), [params.spending, params.savings]);

  const flash = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2500);
  };

  const saveProfile = async () => {
    const name = profName.trim() || `Profile ${saved.length + 1}`;
    const updated = [...saved.filter((p) => p.name !== name), { name, params, savedAt: new Date().toISOString() }];

    try {
      await profileStorage.set("ret-profiles", JSON.stringify(updated));
      setSaved(updated);
      setProfName("");
      flash(`Saved "${name}"`);
    } catch {
      flash("Save failed");
    }
  };

  const loadProfile = (profile) => {
    setParams({ ...DEFAULTS, ...profile.params });
    flash(`Loaded "${profile.name}"`);
  };

  const delProfile = async (name) => {
    const updated = saved.filter((p) => p.name !== name);
    try {
      await profileStorage.set("ret-profiles", JSON.stringify(updated));
      setSaved(updated);
      flash(`Deleted "${name}"`);
    } catch {
      flash("Delete failed");
    }
  };

  const exportPDF = () => {
    const w = window.open("", "_blank");
    if (!w) return;

    const last = data[data.length - 1] || {};
    const finalAge = params.retAge + params.retYears;
    const reportDate = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

    w.document.write(`<!DOCTYPE html><html><head><title>Retirement Report</title><link href="https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;600;700;800&family=Source+Code+Pro:wght@500;600&display=swap" rel="stylesheet"><style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Source Sans 3',sans-serif;color:#111827;padding:52px;max-width:760px;margin:0 auto;line-height:1.55}h1{font-size:24px;font-weight:800;letter-spacing:-0.03em}.sub{color:#9ca3af;font-size:13px;margin:2px 0 32px}.hero{background:#ecfdf5;border:1.5px solid #a7f3d0;border-radius:12px;padding:28px;text-align:center;margin-bottom:32px}.hero .n{font-size:48px;font-weight:800;color:#059669;font-family:'Source Code Pro',monospace}.hero .d{color:#4b5563;font-size:14px;margin-top:4px}.sec{margin-bottom:26px}.sec h2{font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;color:#9ca3af;border-bottom:2px solid #e5e7eb;padding-bottom:8px;margin-bottom:12px}.g{display:grid;grid-template-columns:1fr 1fr;gap:6px 36px}.r{display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #f3f4f6}.r .l{color:#4b5563;font-size:14px}.r .v{font-weight:700;font-size:14px;font-family:'Source Code Pro',monospace}.rd{color:#dc2626}.gn{color:#059669}.ft{margin-top:40px;text-align:center;color:#9ca3af;font-size:11px;border-top:1px solid #e5e7eb;padding-top:14px}@media print{body{padding:24px}}</style></head><body><h1>Retirement Longevity Report</h1><p class="sub">${reportDate}</p><div class="hero"><div class="n">${successRate.toFixed(0)}%</div><div class="d">Monte Carlo Success Rate &middot; ${wr}% Withdrawal Rate</div></div><div class="sec"><h2>Parameters</h2><div class="g"><div class="r"><span class="l">Annual Spending</span><span class="v">${fmt(params.spending)}</span></div><div class="r"><span class="l">Savings</span><span class="v">${fmt(params.savings)}</span></div><div class="r"><span class="l">Retirement Age</span><span class="v">${params.retAge}</span></div><div class="r"><span class="l">Duration</span><span class="v">${params.retYears} yrs → age ${finalAge}</span></div><div class="r"><span class="l">Sex</span><span class="v">${params.sex === "M" ? "Male" : "Female"}</span></div><div class="r"><span class="l">Allocation</span><span class="v">${params.stockPct}/${params.bondPct}/${params.cashPct}</span></div><div class="r"><span class="l">Tax Rate</span><span class="v">${params.taxRate}%</span></div><div class="r"><span class="l">Fees</span><span class="v">${params.fees}%</span></div><div class="r"><span class="l">Simulation Count</span><span class="v">${NUM_CYCLES.toLocaleString("en-US")}</span></div></div></div><div class="sec"><h2>Outcomes at Age ${finalAge}</h2><div class="g"><div class="r"><span class="l">Broke</span><span class="v rd">${pct(last.broke)}</span></div><div class="r"><span class="l">Bal &lt; Start</span><span class="v">${pct(last.balLow)}</span></div><div class="r"><span class="l">Bal &gt; Start</span><span class="v gn">${pct(last.balOk)}</span></div><div class="r"><span class="l">Bal &gt; 2×</span><span class="v gn">${pct(last.bal2x)}</span></div><div class="r"><span class="l">Bal &gt; 5×</span><span class="v gn">${pct(last.bal5x)}</span></div><div class="r"><span class="l">Deceased</span><span class="v">${pct(last.death)}</span></div></div></div><div class="ft">${cycleLabel} &middot; Not financial advice</div></body></html>`);
    w.document.close();
    window.setTimeout(() => w.print(), 400);
  };

  const srCol = successRate >= 90 ? P.green : successRate >= 75 ? P.amber : P.red;
  const wrCol = +wr <= 4 ? P.green : +wr <= 5 ? P.amber : P.red;
  const srBg = successRate >= 90 ? P.greenLight : successRate >= 75 ? P.amberLight : P.redLight;
  const wrBg = +wr <= 4 ? P.greenLight : +wr <= 5 ? P.amberLight : P.redLight;
  const tabs = ["Basics", "Allocation", "Advanced", "Display", "Saved"];

  return (
    <div style={{ minHeight: "100vh", background: P.bg, fontFamily: "'Source Sans 3', sans-serif", color: P.text }}>
      <link href="https://fonts.googleapis.com/css2?family=Source+Sans+3:ital,wght@0,300..800;1,300..800&family=Source+Code+Pro:wght@400;500;600;700&display=swap" rel="stylesheet" />

      <header style={{ background: "#fff", borderBottom: `1px solid ${P.border}`, padding: "22px 28px" }}>
        <div style={{ maxWidth: 1080, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 21, fontWeight: 800, letterSpacing: "-0.04em", color: P.text }}>Longevity Retirement Calculator</h1>
            <p style={{ fontSize: 13, color: P.text3, fontWeight: 500, marginTop: 1 }}>Will your money outlast you? {cycleLabel}.</p>
          </div>
          <button type="button" onClick={exportPDF} style={{ padding: "9px 20px", borderRadius: 8, border: `1.5px solid ${P.border}`, cursor: "pointer", background: "#fff", color: P.text, fontSize: 13, fontWeight: 700, fontFamily: "'Source Sans 3', sans-serif", display: "flex", alignItems: "center", gap: 7 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Export PDF
          </button>
        </div>
      </header>

      <main style={{ maxWidth: 1080, margin: "0 auto", padding: "20px 28px 48px" }}>
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginBottom: 20 }}>
          {[
            { label: "Success Rate", val: `${successRate.toFixed(0)}%`, color: srCol, bg: srBg },
            { label: "Withdrawal Rate", val: `${wr}%`, color: wrCol, bg: wrBg },
            { label: "Annual Spending", val: fmt(params.spending), color: P.blue, bg: P.blueLight },
            { label: "Nest Egg", val: fmt(params.savings), color: P.blue, bg: P.blueLight },
          ].map((k) => (
            <div key={k.label} style={{ background: k.bg, borderRadius: 10, padding: "14px 16px", border: `1px solid ${P.border}` }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: P.text3, textTransform: "uppercase", letterSpacing: "0.06em" }}>{k.label}</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: k.color, fontFamily: "'Source Code Pro', monospace", marginTop: 3, letterSpacing: "-0.02em" }}>{k.val}</div>
            </div>
          ))}
        </section>

        <nav style={{ display: "flex", gap: 1, marginBottom: 16, background: P.cardAlt, borderRadius: 9, padding: 3, width: "fit-content", border: `1px solid ${P.border}`, flexWrap: "wrap" }}>
          {tabs.map((t) => {
            const id = t.toLowerCase();
            return (
              <button key={id} type="button" onClick={() => setTab(id)} style={{ padding: "7px 18px", border: "none", borderRadius: 7, cursor: "pointer", background: tab === id ? "#fff" : "transparent", color: tab === id ? P.text : P.text3, fontSize: 13, fontWeight: 700, fontFamily: "'Source Sans 3', sans-serif", boxShadow: tab === id ? "0 1px 3px rgba(0,0,0,0.05)" : "none", transition: "all 0.12s" }}>
                {t}
              </button>
            );
          })}
        </nav>

        <section style={{ background: "#fff", border: `1px solid ${P.border}`, borderRadius: 12, padding: 22, marginBottom: 20, boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
          {tab === "basics" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))", gap: 16 }}>
              <Field label="Annual Spending" value={params.spending} onChange={(v) => set("spending", Math.max(0, v))} prefix="$" step={1000} min={0} />
              <Field label="Total Savings" value={params.savings} onChange={(v) => set("savings", Math.max(0, v))} prefix="$" step={10000} min={0} />
              <Field label="Retirement Age" value={params.retAge} onChange={(v) => set("retAge", clamp(v, 20, 90))} min={20} max={90} />
              <Field label="Years in Retirement" value={params.retYears} onChange={(v) => set("retYears", clamp(v, 1, 65))} min={1} max={65} />
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: P.text2 }}>Sex</label>
                <div style={{ display: "flex", background: P.cardAlt, borderRadius: 8, border: `1.5px solid ${P.border}`, overflow: "hidden" }}>
                  {[
                    { value: "M", label: "Male" },
                    { value: "F", label: "Female" },
                  ].map((option) => (
                    <button key={option.value} type="button" onClick={() => set("sex", option.value)} style={{ flex: 1, padding: "10px", border: "none", cursor: "pointer", background: params.sex === option.value ? "#fff" : "transparent", color: params.sex === option.value ? P.text : P.text3, fontSize: 14, fontWeight: 700, fontFamily: "'Source Sans 3'", boxShadow: params.sex === option.value ? "0 1px 3px rgba(0,0,0,0.05)" : "none" }}>
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: P.text2 }}>Mortality Table</label>
                <select value={params.mortalityKey} onChange={(e) => set("mortalityKey", e.target.value)} style={{ background: P.cardAlt, border: `1.5px solid ${P.border}`, borderRadius: 8, padding: "10px 11px", color: P.text, fontSize: 14, fontWeight: 600, fontFamily: "'Source Sans 3'", outline: "none", cursor: "pointer" }}>
                  <option value="ssa-avg">SSA Average</option>
                  <option value="healthy">Healthy / Non-Smoker</option>
                  <option value="low-le">Low Life Expectancy</option>
                </select>
              </div>
            </div>
          )}

          {tab === "allocation" && (
            <div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 16 }}>
                <Field label="Stocks" value={params.stockPct} onChange={(v) => set("stockPct", clamp(v, 0, 100))} suffix="%" min={0} max={100} />
                <Field label="Bonds" value={params.bondPct} onChange={(v) => set("bondPct", clamp(v, 0, 100))} suffix="%" min={0} max={100} />
                <Field label="Cash" value={params.cashPct} onChange={(v) => set("cashPct", clamp(v, 0, 100))} suffix="%" min={0} max={100} />
              </div>
              <div style={{ marginTop: 18, borderRadius: 8, overflow: "hidden", height: 14, display: "flex", background: P.cardAlt, border: `1px solid ${P.border}` }}>
                <div style={{ width: `${params.stockPct}%`, background: "#059669", transition: "width 0.3s" }} />
                <div style={{ width: `${params.bondPct}%`, background: "#2563eb", transition: "width 0.3s" }} />
                <div style={{ width: `${params.cashPct}%`, background: "#d97706", transition: "width 0.3s" }} />
              </div>
              <div style={{ display: "flex", gap: 20, marginTop: 10, fontSize: 13, fontWeight: 600, color: P.text2, flexWrap: "wrap" }}>
                {[
                  { c: "#059669", l: `Stocks ${params.stockPct}%` },
                  { c: "#2563eb", l: `Bonds ${params.bondPct}%` },
                  { c: "#d97706", l: `Cash ${params.cashPct}%` },
                ].map((x) => (
                  <span key={x.l} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: x.c }} />
                    {x.l}
                  </span>
                ))}
              </div>
            </div>
          )}

          {tab === "advanced" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))", gap: 16 }}>
                <Field label="Avg Tax Rate" value={params.taxRate} onChange={(v) => set("taxRate", clamp(v, 0, 95))} suffix="%" min={0} max={95} tooltip={TOOLTIPS.taxRate} />
                <Field label="Investment Fees" value={params.fees} onChange={(v) => set("fees", clamp(v, 0, 5))} suffix="%" min={0} max={5} step={0.1} tooltip={TOOLTIPS.fees} />
                <Field label="Spending Flexibility" value={params.spendFlex} onChange={(v) => set("spendFlex", clamp(v, 0, 75))} suffix="%" min={0} max={75} tooltip={TOOLTIPS.spendFlex} />
                <Field label="Flex Threshold" value={params.flexThreshold} onChange={(v) => set("flexThreshold", clamp(v, 0, 200))} suffix="%" min={0} max={200} tooltip={TOOLTIPS.flexThreshold} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))", gap: 16 }}>
                <Field label="Extra Income" value={params.extraIncome} onChange={(v) => set("extraIncome", Math.max(0, v))} prefix="$" step={1000} min={0} />
                <Field label="Income Start Age" value={params.extraIncomeStart} onChange={(v) => set("extraIncomeStart", v)} />
                <Field label="Income End Age" value={params.extraIncomeEnd} onChange={(v) => set("extraIncomeEnd", v)} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))", gap: 16 }}>
                <Field label="Extra Expense" value={params.extraExpense} onChange={(v) => set("extraExpense", Math.max(0, v))} prefix="$" step={1000} min={0} />
                <Field label="Expense Start Age" value={params.extraExpenseStart} onChange={(v) => set("extraExpenseStart", v)} />
                <Field label="Expense End Age" value={params.extraExpenseEnd} onChange={(v) => set("extraExpenseEnd", v)} />
              </div>
            </div>
          )}

          {tab === "display" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <Toggle label="Show mortality wedge" checked={params.showDeath} onChange={(v) => set("showDeath", v)} />
              <Toggle label="Show balance below starting amount" checked={params.showBalLow} onChange={(v) => set("showBalLow", v)} />
              <Toggle label="Show balance > 2× starting amount" checked={params.showBal2x} onChange={(v) => set("showBal2x", v)} />
              <Toggle label="Show balance > 5× starting amount" checked={params.showBal5x} onChange={(v) => set("showBal5x", v)} />
            </div>
          )}

          {tab === "saved" && (
            <div>
              <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
                <input type="text" placeholder="Profile name…" value={profName} onChange={(e) => setProfName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveProfile()} style={{ flex: 1, background: P.cardAlt, border: `1.5px solid ${P.border}`, borderRadius: 8, padding: "10px 14px", color: P.text, fontSize: 14, fontFamily: "'Source Sans 3'", outline: "none", fontWeight: 500 }} />
                <button type="button" onClick={saveProfile} style={{ padding: "10px 22px", borderRadius: 8, border: "none", cursor: "pointer", background: P.green, color: "#fff", fontWeight: 700, fontSize: 14, fontFamily: "'Source Sans 3'" }}>
                  Save Current
                </button>
              </div>
              {!saved.length && <p style={{ color: P.text3, fontSize: 14 }}>No saved profiles yet.</p>}
              {saved.map((p) => (
                <div key={p.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "11px 14px", background: P.cardAlt, borderRadius: 9, marginBottom: 6, border: `1px solid ${P.border}` }}>
                  <div>
                    <span style={{ fontWeight: 700, fontSize: 14 }}>{p.name}</span>
                    <span style={{ color: P.text3, fontSize: 12, marginLeft: 12 }}>{new Date(p.savedAt).toLocaleDateString()}</span>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button type="button" onClick={() => loadProfile(p)} style={{ padding: "5px 14px", borderRadius: 6, border: `1.5px solid ${P.green}`, background: "transparent", color: P.green, cursor: "pointer", fontSize: 12, fontWeight: 700 }}>
                      Load
                    </button>
                    <button type="button" onClick={() => delProfile(p.name)} style={{ padding: "5px 10px", borderRadius: 6, border: `1.5px solid ${P.red}`, background: "transparent", color: P.red, cursor: "pointer", fontSize: 12, fontWeight: 700 }}>
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section style={{ background: "#fff", border: `1px solid ${P.border}`, borderRadius: 12, padding: "22px 14px 14px 0", boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
          <div style={{ textAlign: "center", marginBottom: 12, paddingLeft: 36 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: P.text3, letterSpacing: "0.01em" }}>
              {params.sex === "M" ? "Male" : "Female"} · {wr}% withdrawal · {params.stockPct}/{params.bondPct}/{params.cashPct} · {NUM_CYCLES.toLocaleString("en-US")} simulations · {successRate.toFixed(0)}% success
            </span>
          </div>

          <ResponsiveContainer width="100%" height={440}>
            <AreaChart data={data} margin={{ top: 4, right: 24, left: 10, bottom: 24 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
              <XAxis dataKey="age" stroke={P.text3} fontSize={12} tickLine={false} axisLine={{ stroke: P.border }} label={{ value: "Age", position: "insideBottom", offset: -12, fill: P.text3, fontSize: 12, fontWeight: 700 }} />
              <YAxis stroke={P.text3} fontSize={12} tickLine={false} domain={[0, 100]} axisLine={{ stroke: P.border }} ticks={[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]} tickFormatter={(v) => `${v}%`} label={{ value: "Frequency (%)", angle: -90, position: "insideLeft", offset: 10, fill: P.text3, fontSize: 12, fontWeight: 700 }} />
              <Tooltip content={<ChartTooltip />} />
              <Area type="monotone" dataKey="bal5x" stackId="1" fill={CHART.bal5x} stroke="none" name="Balance > 5×" />
              <Area type="monotone" dataKey="bal2x" stackId="1" fill={CHART.bal2x} stroke="none" name="Balance > 2×" />
              <Area type="monotone" dataKey="balOk" stackId="1" fill={CHART.balOk} stroke="none" name="Balance > Start" />
              <Area type="monotone" dataKey="balLow" stackId="1" fill={CHART.balLow} stroke="none" name="Balance < Start" />
              <Area type="monotone" dataKey="broke" stackId="1" fill={CHART.broke} stroke="none" name="Broke" />
              <Area type="monotone" dataKey="death" stackId="1" fill={CHART.death} stroke="none" name="Deceased" />
            </AreaChart>
          </ResponsiveContainer>

          <div style={{ display: "flex", justifyContent: "center", gap: 16, flexWrap: "wrap", padding: "8px 20px 2px", fontSize: 12, fontWeight: 700 }}>
            {[
              { c: CHART.bal5x, l: "Bal > 5×" },
              { c: CHART.bal2x, l: "Bal > 2×" },
              { c: CHART.balOk, l: "Bal > Start" },
              { c: CHART.balLow, l: "Bal < Start" },
              { c: CHART.broke, l: "Broke" },
              { c: CHART.death, l: "Deceased" },
            ].map((x) => (
              <span key={x.l} style={{ display: "flex", alignItems: "center", gap: 5, color: P.text2 }}>
                <span style={{ width: 11, height: 11, borderRadius: 3, background: x.c }} />
                {x.l}
              </span>
            ))}
          </div>
        </section>

        <p style={{ color: P.text3, fontSize: 12, textAlign: "center", marginTop: 14, lineHeight: 1.7 }}>
          {cycleLabel} · Not financial advice
        </p>
      </main>

      {toast && (
        <div style={{ position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)", background: "#fff", border: `1.5px solid ${P.green}`, borderRadius: 10, padding: "10px 28px", color: P.green, fontSize: 14, fontWeight: 700, boxShadow: "0 8px 32px rgba(0,0,0,0.1)", zIndex: 100 }}>
          {toast}
        </div>
      )}
    </div>
  );
}
