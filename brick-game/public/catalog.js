// Catalogue des briques Abrick (Écoiffier) : un pavé bas surmonté de plots ronds hauts.
// Deux familles qui ne s'emboîtent pas entre elles :
//   - « abrick » : plots moyens (la brique rouge des photos) ;
//   - « maxi »   : très gros plots, presque aussi larges que l'écart entre eux (la verte).
// Fichier partagé : le serveur s'en sert pour décrire les formats à l'IA,
// la télé s'en sert pour dessiner chaque brique en 3D.
//
// Unités : 1 = l'écart entre deux plots de la famille. Proportions estimées d'après
// photos, à corriger dans FAMILIES si on mesure une vraie brique (tout le reste suit).
// Coordonnées d'une brique posée : x (gauche → droite), y (avant → arrière,
// 0 = côté caméra), z (étage, 0 = posée sur la table).

export const FAMILIES = {
  // height : hauteur du pavé = hauteur d'un étage (les plots s'enfoncent dans la brique du dessus)
  // stud.r / stud.h : rayon et hauteur des plots
  abrick: { label: "Abrick classique : plots ronds moyens, bien espacés", height: 0.8, stud: { r: 0.36, h: 0.5 } },
  maxi: { label: "Abrick à très gros plots : les plots ronds sont presque aussi larges que l'écart entre eux et très hauts", height: 0.8, stud: { r: 0.44, h: 0.62 } },
};
export const GRID = { x: 12, y: 8, z: 14 }; // taille de la zone de construction de chaque joueur

// Formes communes aux deux familles. kind : forme dessinée en 3D ;
// sx × sy : empreinte en plots (avant rotation) ; h : hauteur en étages.
const SHAPES = {
  "1": { kind: "brique", sx: 1, sy: 1, h: 1, label: "brique 1 plot (petit cube)" },
  "2": { kind: "brique", sx: 2, sy: 1, h: 1, label: "brique 2 plots en ligne (la plus courante)" },
  "3": { kind: "brique", sx: 3, sy: 1, h: 1, label: "brique 3 plots en ligne" },
  "4": { kind: "brique", sx: 2, sy: 2, h: 1, label: "brique carrée 4 plots (2 × 2)" },
  "4L": { kind: "brique", sx: 4, sy: 1, h: 1, label: "brique longue 4 plots en ligne (1 × 4)" },
  "6": { kind: "brique", sx: 3, sy: 2, h: 1, label: "brique 6 plots (2 × 3)" },
  "8": { kind: "brique", sx: 4, sy: 2, h: 1, label: "grande brique 8 plots (2 × 4)" },
  "toit-1x2": { kind: "pente", sx: 1, sy: 2, h: 1, label: "tuile de toit en pente, 1 plot en haut" },
  "toit-2x2": { kind: "pente", sx: 2, sy: 2, h: 1, label: "tuile de toit en pente, 2 plots en haut" },
  "fenetre": { kind: "fenetre", sx: 2, sy: 1, h: 2, label: "fenêtre ou porte (cadre ouvert, haut de 2 briques)" },
};

// Formats complets : « famille-forme », par ex. abrick-2, maxi-4, maxi-toit-2x2
export const FORMATS = {};
for (const [fam, F] of Object.entries(FAMILIES)) {
  for (const [shape, S] of Object.entries(SHAPES)) {
    FORMATS[`${fam}-${shape}`] = { ...S, family: fam, label: `${S.label} — ${fam === "maxi" ? "très gros plots" : "plots moyens"}` };
  }
}
export const FORMAT_IDS = Object.keys(FORMATS);
export const DEFAULT_FORMAT = "abrick-2";

/** Proportions (hauteur d'étage, plots) de la famille d'un format. */
export function familyOf(formatId) {
  return FAMILIES[(FORMATS[formatId] || FORMATS[DEFAULT_FORMAT]).family];
}

// Couleurs vives des Abrick
export const COLORS = {
  rouge: "#e8321e",
  orange: "#ff7a1a",
  jaune: "#ffd21f",
  "vert fluo": "#7ee83a",
  vert: "#22a33c",
  "bleu clair": "#4fc3f7",
  bleu: "#1f5fd6",
  violet: "#8048c8",
  rose: "#ff6fb5",
  blanc: "#f4f4f0",
  noir: "#262626",
  gris: "#9a9a9a",
  marron: "#7a4a24",
  transparent: "#cfe8ff",
};
export const COLOR_NAMES = Object.keys(COLORS);
export const ROTATIONS = [0, 90, 180, 270];

// Empreinte réelle d'une brique une fois tournée.
export function footprint(brick) {
  const f = FORMATS[brick.format] || FORMATS[DEFAULT_FORMAT];
  const turned = brick.rot === 90 || brick.rot === 270;
  return { sx: turned ? f.sy : f.sx, sy: turned ? f.sx : f.sy, h: f.h, kind: f.kind };
}

// Remet une brique venue de l'IA dans des bornes sûres (l'IA peut se tromper).
export function sanitizeBrick(b) {
  const format = FORMATS[b?.format] ? b.format : DEFAULT_FORMAT;
  const rot = ROTATIONS.includes(Number(b?.rot)) ? Number(b.rot) : 0;
  const color = COLORS[b?.color] ? b.color : "rouge";
  const fp = footprint({ format, rot });
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v)) || 0));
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
  const fams = Object.entries(FAMILIES).map(([id, F]) => `- famille « ${id} » : ${F.label}`).join("\n");
  const shapes = Object.entries(SHAPES).map(([id, S]) => `- …-${id} : ${S.label}`).join("\n");
  return `Deux familles de briques, qui ne s'emboîtent pas entre elles (une construction n'en utilise en général qu'une) :\n${fams}\n` +
    `Formes disponibles dans chaque famille (format = famille-forme, par exemple abrick-2 ou maxi-4) :\n${shapes}`;
}
