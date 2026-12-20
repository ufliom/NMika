// Catalogue des formats de « grosses briques » (Mega Bloks, Duplo et compatibles).
// Fichier partagé : le serveur s'en sert pour décrire les formats à l'IA,
// la télé s'en sert pour dessiner chaque brique en 3D.
//
// Unités : 1 = l'écart entre deux plots ; une brique standard fait HEIGHT de haut.
// Coordonnées d'une brique posée : x (gauche → droite), y (avant → arrière,
// 0 = côté caméra), z (étage, 0 = posé sur la table), en plots / étages.

export const HEIGHT = 1.2; // hauteur d'une brique / écart entre plots (≈ 19,2 mm / 16 mm)
export const GRID = { x: 12, y: 8, z: 12 }; // taille de la zone de construction de chaque joueur

// kind : forme dessinée en 3D. sx × sy : empreinte en plots (avant rotation).
// h : hauteur en étages (1 = brique standard).
export const FORMATS = {
  "brique-1x1": { kind: "brique", sx: 1, sy: 1, h: 1, label: "brique 1×1 (un plot)" },
  "brique-1x2": { kind: "brique", sx: 2, sy: 1, h: 1, label: "brique 1×2 (deux plots en ligne)" },
  "brique-1x3": { kind: "brique", sx: 3, sy: 1, h: 1, label: "brique 1×3" },
  "brique-1x4": { kind: "brique", sx: 4, sy: 1, h: 1, label: "brique 1×4 (longue et fine)" },
  "brique-2x2": { kind: "brique", sx: 2, sy: 2, h: 1, label: "brique 2×2 (carrée, 4 plots)" },
  "brique-2x3": { kind: "brique", sx: 3, sy: 2, h: 1, label: "brique 2×3 (6 plots)" },
  "brique-2x4": { kind: "brique", sx: 4, sy: 2, h: 1, label: "brique 2×4 (la classique, 8 plots)" },
  "brique-2x6": { kind: "brique", sx: 6, sy: 2, h: 1, label: "brique 2×6 (12 plots)" },
  "brique-2x8": { kind: "brique", sx: 8, sy: 2, h: 1, label: "brique 2×8 (très longue, 16 plots)" },
  "haute-1x2": { kind: "brique", sx: 2, sy: 1, h: 2, label: "brique haute 1×2 (double hauteur)" },
  "haute-2x2": { kind: "brique", sx: 2, sy: 2, h: 2, label: "brique haute 2×2 (double hauteur)" },
  "plaque-2x2": { kind: "brique", sx: 2, sy: 2, h: 1 / 3, label: "plaque plate 2×2 (un tiers de hauteur)" },
  "plaque-2x4": { kind: "brique", sx: 4, sy: 2, h: 1 / 3, label: "plaque plate 2×4" },
  "plaque-4x4": { kind: "brique", sx: 4, sy: 4, h: 1 / 3, label: "plaque plate 4×4" },
  "pente-1x2": { kind: "pente", sx: 1, sy: 2, h: 1, label: "pente / tuile de toit 1×2 (un plot en haut, la pente descend sur le second)" },
  "pente-2x2": { kind: "pente", sx: 2, sy: 2, h: 1, label: "pente / tuile de toit 2×2 (une rangée de plots en haut)" },
  "pente-2x4": { kind: "pente", sx: 4, sy: 2, h: 1, label: "pente / toit 2×4" },
  "arche-1x4": { kind: "arche", sx: 4, sy: 1, h: 1, label: "arche / pont 1×4 (creux arrondi dessous)" },
  "arche-2x4": { kind: "arche", sx: 4, sy: 2, h: 1, label: "arche / pont 2×4" },
  "rond-2x2": { kind: "rond", sx: 2, sy: 2, h: 1, label: "brique ronde / cylindre 2×2" },
  "cone-2x2": { kind: "cone", sx: 2, sy: 2, h: 1, label: "cône / pointe 2×2 (haut de tour)" },
  "fenetre-1x2": { kind: "fenetre", sx: 2, sy: 1, h: 2, label: "fenêtre ou porte 1×2 (double hauteur, ouverte)" },
};
export const FORMAT_IDS = Object.keys(FORMATS);

export const COLORS = {
  rouge: "#d62828",
  bleu: "#1d5fd1",
  "bleu clair": "#58b4ee",
  jaune: "#f7c600",
  vert: "#2a9d3c",
  "vert clair": "#8fd14f",
  orange: "#f77f00",
  blanc: "#f2f2ee",
  noir: "#222222",
  gris: "#9a9a9a",
  marron: "#7a4a24",
  rose: "#f48cc2",
  violet: "#7b3fb8",
  turquoise: "#18b5a8",
  beige: "#e3cfa2",
  transparent: "#cfe8ff",
};
export const COLOR_NAMES = Object.keys(COLORS);
export const ROTATIONS = [0, 90, 180, 270];

// Empreinte réelle d'une brique une fois tournée.
export function footprint(brick) {
  const f = FORMATS[brick.format] || FORMATS["brique-2x2"];
  const turned = brick.rot === 90 || brick.rot === 270;
  return { sx: turned ? f.sy : f.sx, sy: turned ? f.sx : f.sy, h: f.h, kind: f.kind };
}

// Remet une brique venue de l'IA dans des bornes sûres (l'IA peut se tromper).
export function sanitizeBrick(b) {
  const format = FORMATS[b?.format] ? b.format : "brique-2x2";
  const rot = ROTATIONS.includes(Number(b?.rot)) ? Number(b.rot) : 0;
  const color = COLORS[b?.color] ? b.color : "rouge";
  const fp = footprint({ format, rot });
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) * 3) / 3 || 0));
  return {
    format,
    rot,
    color,
    x: clamp(b?.x, 0, GRID.x - fp.sx),
    y: clamp(b?.y, 0, GRID.y - fp.sy),
    z: clamp(b?.z, 0, GRID.z - 1),
  };
}

// Texte du catalogue pour le prompt de l'IA.
export function catalogForPrompt() {
  return FORMAT_IDS.map((id) => `- ${id} : ${FORMATS[id].label}`).join("\n");
}
