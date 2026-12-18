// Génère les icônes et splash Android à partir du SVG de la mascotte (node tools/make-icons.js)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const RES = path.join(__dirname, '../android/app/src/main/res');
const M = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 130"><path d="M20 46 Q20 10 60 10 Q100 10 100 46" stroke="#2b2350" stroke-width="8" fill="none"/>
<rect x="8" y="40" width="18" height="30" rx="8" fill="#ff7ad9"/><rect x="94" y="40" width="18" height="30" rx="8" fill="#ff7ad9"/>
<rect x="22" y="26" width="76" height="90" rx="22" fill="#8b5cf6"/><rect x="22" y="100" width="76" height="16" rx="8" fill="#6d3fe0"/>
<circle cx="45" cy="54" r="12" fill="#fff"/><circle cx="75" cy="54" r="12" fill="#fff"/><circle cx="47" cy="56" r="6" fill="#1b1033"/><circle cx="77" cy="56" r="6" fill="#1b1033"/>
<circle cx="49" cy="53" r="2" fill="#fff"/><circle cx="79" cy="53" r="2" fill="#fff"/><path d="M44 74 Q60 90 76 74" stroke="#1b1033" stroke-width="5" fill="#ff5d73" stroke-linecap="round"/>
<circle cx="34" cy="70" r="5" fill="#ff7ad9" opacity=".6"/><circle cx="86" cy="70" r="5" fill="#ff7ad9" opacity=".6"/></svg>`;
const BG = 'radial-gradient(circle at 50% 35%, #3b2a86, #120f2a 75%)';
const page = (bg, w, h, mascot, extra = '', radius = 0) => `<html><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;background:transparent">
<div style="width:${w}px;height:${h}px;background:${bg};border-radius:${radius};display:flex;flex-direction:column;align-items:center;justify-content:center">
<div style="width:${mascot}px;height:${mascot * 130 / 120}px">${M.replace('<svg ', `<svg width="${mascot}" height="${mascot * 130 / 120}" `)}</div>${extra}</div></body></html>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const shot = async (html, w, h, file) => { await p.setViewportSize({ width: w, height: h }); await p.setContent(html); await p.screenshot({ path: file, omitBackground: true }); };
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    const dir = path.join(RES, 'mipmap-' + d), s = Math.round(48 * k), f = Math.round(108 * k);
    await shot(page(BG, s, s, s * 0.62, '', '22%'), s, s, path.join(dir, 'ic_launcher.png'));
    await shot(page(BG, s, s, s * 0.6, '', '50%'), s, s, path.join(dir, 'ic_launcher_round.png'));
    await shot(page('transparent', f, f, f * 0.5), f, f, path.join(dir, 'ic_launcher_foreground.png'));
  }
  // splash : on garde les dimensions existantes
  const { execSync } = require('child_process');
  for (const dir of fs.readdirSync(RES).filter(x => x.startsWith('drawable'))) {
    const file = path.join(RES, dir, 'splash.png'); if (!fs.existsSync(file)) continue;
    const [w, h] = execSync(`python3 -c "from PIL import Image;print(*Image.open('${file}').size)"`).toString().trim().split(' ').map(Number);
    const m = Math.min(w, h) * 0.28;
    await shot(page(BG, w, h, m, `<div style="font:900 ${m * 0.28}px system-ui,sans-serif;color:#fff;margin-top:${m * 0.15}px;letter-spacing:.02em">BeatPath</div>`), w, h, file);
  }
  await b.close();
})();
