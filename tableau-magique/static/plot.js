/* Tracé de courbes : lit une expression « calculatrice » (exp(x)/x^2, 2x+1, sqrt(x)…)
   sans jamais exécuter de code, puis dessine la courbe en SVG. */
(function () {
  const FUNCS = {
    exp: Math.exp, ln: Math.log, log: Math.log, log10: Math.log10, sqrt: Math.sqrt, racine: Math.sqrt,
    sin: Math.sin, cos: Math.cos, tan: Math.tan, abs: Math.abs, atan: Math.atan, arctan: Math.atan,
  };
  const CONSTS = { pi: Math.PI, "π": Math.PI, e: Math.E };
  const NAMES = [...Object.keys(FUNCS), ...Object.keys(CONSTS), "x"].sort((a, b) => b.length - a.length);

  // Analyse récursive : expr = terme (+|- terme)* ; terme = unaire ((*|/|implicite) unaire)* ; puissance à droite.
  function compile(src) {
    const s = String(src).toLowerCase().replace(/\s+/g, "").replace(/\*\*/g, "^").replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/,/g, ".").replace(/²/g, "^2").replace(/³/g, "^3");
    let i = 0;
    const fail = () => { throw new Error("expression illisible"); };
    const startsFactor = () => i < s.length && /[0-9.a-zπ(]/.test(s[i]);

    function expr() {
      let v = term();
      while (s[i] === "+" || s[i] === "-") {
        const op = s[i++], l = v, r = term();
        v = op === "+" ? (x) => l(x) + r(x) : (x) => l(x) - r(x);
      }
      return v;
    }
    function term() {
      let v = unary();
      while (s[i] === "*" || s[i] === "/" || startsFactor()) {
        const op = s[i] === "*" || s[i] === "/" ? s[i++] : "*";
        const l = v, r = unary();
        v = op === "*" ? (x) => l(x) * r(x) : (x) => l(x) / r(x);
      }
      return v;
    }
    function unary() {
      if (s[i] === "-") { i++; const v = unary(); return (x) => -v(x); }
      if (s[i] === "+") { i++; return unary(); }
      return power();
    }
    function power() {
      const b = atom();
      if (s[i] === "^") { i++; const e = unary(); return (x) => Math.pow(b(x), e(x)); }
      return b;
    }
    function atom() {
      if (s[i] === "(") {
        i++;
        const v = expr();
        if (s[i++] !== ")") fail();
        return v;
      }
      const num = s.slice(i).match(/^\d*\.?\d+/);
      if (num) { i += num[0].length; const n = parseFloat(num[0]); return () => n; }
      const name = NAMES.find((n) => s.startsWith(n, i));
      if (!name) fail();
      i += name.length;
      if (name === "x") return (x) => x;
      if (name in CONSTS) { const c = CONSTS[name]; return () => c; }
      const f = FUNCS[name];
      const arg = s[i] === "(" ? atom() : power();
      return (x) => f(arg(x));
    }

    const f = expr();
    if (i !== s.length) fail();
    return f;
  }

  const niceStep = (span) => {
    const raw = span / 8;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= raw);
  };
  let uid = 0;
  const fmt = (v) => (Math.abs(v) < 1e-9 ? "0" : String(+v.toFixed(4)).replace(".", ","));

  function svg(expression, xmin = -5, xmax = 5) {
    const f = compile(expression);
    if (!(xmax > xmin)) { xmin = -5; xmax = 5; }
    const N = 500, pts = [];
    for (let k = 0; k <= N; k++) {
      const x = xmin + (k / N) * (xmax - xmin);
      const y = f(x);
      pts.push([x, Number.isFinite(y) ? y : NaN]);
    }
    const ys = pts.map((p) => p[1]).filter(Number.isFinite).sort((a, b) => a - b);
    if (ys.length < 5) throw new Error("rien à tracer");
    // On ignore les valeurs extrêmes (asymptotes) pour garder une échelle lisible.
    let lo = ys[Math.floor(ys.length * 0.04)], hi = ys[Math.ceil(ys.length * 0.96) - 1];
    if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.15;
    let ymin = lo - pad, ymax = hi + pad;
    if (ymin > 0 && ymin < (ymax - ymin) * 0.5) ymin = -(ymax - ymin) * 0.06;
    if (ymax < 0 && -ymax < (ymax - ymin) * 0.5) ymax = (ymax - ymin) * 0.06;

    const W = 640, H = 380, M = 24;
    const X = (x) => M + ((x - xmin) / (xmax - xmin)) * (W - 2 * M);
    const Y = (y) => H - M - ((y - ymin) / (ymax - ymin)) * (H - 2 * M);

    let d = "", pen = false;
    for (const [x, y] of pts) {
      if (!Number.isFinite(y) || y < ymin - (ymax - ymin) || y > ymax + (ymax - ymin)) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${X(x).toFixed(1)} ${Y(Math.max(ymin - 50, Math.min(ymax + 50, y))).toFixed(1)}`;
      pen = true;
    }

    const grid = [], labels = [];
    const sx = niceStep(xmax - xmin), sy = niceStep(ymax - ymin);
    const ax = Y(Math.min(Math.max(0, ymin), ymax)), ay = X(Math.min(Math.max(0, xmin), xmax));
    for (let v = Math.ceil(xmin / sx) * sx; v <= xmax + 1e-9; v += sx) {
      grid.push(`<line x1="${X(v)}" y1="${M}" x2="${X(v)}" y2="${H - M}"/>`);
      if (Math.abs(v) > 1e-9) labels.push(`<text x="${X(v)}" y="${Math.min(H - 6, ax + 16)}" text-anchor="middle">${fmt(v)}</text>`);
    }
    for (let v = Math.ceil(ymin / sy) * sy; v <= ymax + 1e-9; v += sy) {
      grid.push(`<line x1="${M}" y1="${Y(v)}" x2="${W - M}" y2="${Y(v)}"/>`);
      if (Math.abs(v) > 1e-9) labels.push(`<text x="${Math.max(16, ay - 8)}" y="${Y(v) + 4}" text-anchor="end" class="ylab">${fmt(v)}</text>`);
    }
    const clip = `plot-clip-${++uid}`;
    return `<svg class="plot" viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe de ${String(expression).replace(/[<>&"]/g, "")}">
      <g class="g">${grid.join("")}</g>
      <g class="axes"><line x1="${M}" y1="${ax}" x2="${W - M + 6}" y2="${ax}"/><line x1="${ay}" y1="${H - M}" x2="${ay}" y2="${M - 6}"/>
        <path d="M${W - M + 6} ${ax} l-9 -5 v10 z"/><path d="M${ay} ${M - 6} l-5 9 h10 z"/></g>
      <g class="lbl">${labels.join("")}<text x="${W - M}" y="${ax - 8}" text-anchor="end">x</text><text x="${ay + 8}" y="${M + 4}">y</text></g>
      <clipPath id="${clip}"><rect x="${M}" y="${M - 8}" width="${W - 2 * M}" height="${H - 2 * M + 16}"/></clipPath>
      <path class="curve" pathLength="1" clip-path="url(#${clip})" d="${d}"/>
    </svg>`;
  }

  window.TMPlot = { compile, svg };
})();
