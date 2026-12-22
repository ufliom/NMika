//! Planches : géométrie, sélection au doigt, modèles et rendu SVG.
//! Le même rendu sert à l'éditeur, aux vignettes et aux exports.

use crate::model::*;
use crate::template;
use std::fmt::Write;

pub const COLORS: [(&str, &str); 9] = [
    ("ink", "#1b1a19"),
    ("red", "#d3273e"),
    ("orange", "#e0641b"),
    ("yellow", "#e9ab00"),
    ("green", "#2e8b4f"),
    ("teal", "#0b8a8f"),
    ("blue", "#2a5fd0"),
    ("purple", "#8a3f9e"),
    ("grey", "#7b7672"),
];

/// Comment peindre : variables CSS dans l'app (thème sombre), couleurs fixes dans un export.
pub struct Paint<'a> {
    pub css_vars: bool,
    /// Donne l'adresse d'une image (blob: ou data:).
    pub image: &'a dyn Fn(&str) -> Option<String>,
}

impl Paint<'_> {
    pub fn color(&self, key: &str) -> String {
        if self.css_vars {
            let known = COLORS.iter().any(|(k, _)| *k == key);
            format!("var(--{})", if known { key } else { "ink" })
        } else {
            COLORS.iter().find(|(k, _)| *k == key).map(|(_, v)| *v).unwrap_or("#1b1a19").into()
        }
    }
    fn paper(&self) -> &'static str {
        if self.css_vars {
            "var(--bg)"
        } else {
            "#ffffff"
        }
    }
}

pub fn esc(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;").replace('\'', "&#39;")
}

const LINE: f64 = 20.0;
const CHAR: f64 = 8.1;

/// Coupe un texte en lignes de `w` pixels environ (police de 15 px).
pub fn wrap(text: &str, w: f64) -> Vec<String> {
    let max = ((w / CHAR) as usize).max(4);
    let mut lines = vec![];
    for para in text.lines() {
        let mut cur = String::new();
        for word in para.split_whitespace() {
            let mut word: Vec<char> = word.chars().collect();
            if !cur.is_empty() && cur.chars().count() + 1 + word.len() > max {
                lines.push(std::mem::take(&mut cur));
            }
            while word.len() > max {
                lines.push(word.drain(..max).collect());
            }
            if !cur.is_empty() {
                cur.push(' ');
            }
            cur.extend(word);
        }
        lines.push(cur);
    }
    lines
}

/// Texte affiché par un nœud : le nom de la fiche liée, sinon son propre texte.
pub fn node_text<'a>(p: &'a Project, n: &'a Node) -> &'a str {
    n.card.as_deref().and_then(|c| p.card(c)).map(|c| c.name.as_str()).unwrap_or(&n.text)
}

fn node_color<'a>(p: &'a Project, n: &'a Node) -> &'a str {
    match n.card.as_deref().and_then(|c| p.card(c)) {
        Some(c) => template::card_color(c.kind),
        None => &n.color,
    }
}

/// Agrandit un nœud pour que son texte tienne.
pub fn fit(n: &mut Node, text: &str) {
    let inner = if n.shape == Shape::Diamond { n.w * 0.6 } else { n.w - 24.0 };
    let need = wrap(text, inner).len().max(1) as f64 * LINE;
    let need = if n.shape == Shape::Diamond { need * 1.7 + 20.0 } else { need + 24.0 };
    if !matches!(n.shape, Shape::Frame | Shape::Image) {
        n.h = need.max(if n.card.is_some() { 56.0 } else { 44.0 });
    }
}

pub fn new_node(shape: Shape, cx: f64, cy: f64, text: &str) -> Node {
    let (w, h) = match shape {
        Shape::Frame => (256.0, 144.0),
        Shape::Diamond => (180.0, 100.0),
        Shape::Note => (170.0, 90.0),
        _ => (160.0, 48.0),
    };
    let color = if shape == Shape::Note { "yellow" } else { "ink" };
    let mut n = Node { id: new_id(), w, h, shape, text: text.into(), color: color.into(), ..Default::default() };
    fit(&mut n, text);
    n.x = (cx - n.w / 2.0).round();
    n.y = (cy - n.h / 2.0).round();
    n
}

pub fn card_node(p: &Project, card: &str, cx: f64, cy: f64) -> Node {
    let mut n = new_node(Shape::Pill, cx, cy, "");
    n.card = Some(card.into());
    if let Some(c) = p.card(card) {
        n.w = 180.0;
        // La pastille à gauche réduit la place du texte.
        n.h = (wrap(&c.name, n.w - 68.0).len() as f64 * LINE + 24.0).max(56.0);
        n.x = (cx - n.w / 2.0).round();
        n.y = (cy - n.h / 2.0).round();
    }
    n
}

#[derive(Clone, Debug, PartialEq)]
pub enum Target {
    Node(Id),
    Edge(Id),
}

fn seg_dist(p: (f64, f64), a: (f64, f64), b: (f64, f64)) -> f64 {
    let (dx, dy) = (b.0 - a.0, b.1 - a.1);
    let len = dx * dx + dy * dy;
    let t = if len == 0.0 { 0.0 } else { (((p.0 - a.0) * dx + (p.1 - a.1) * dy) / len).clamp(0.0, 1.0) };
    (p.0 - a.0 - t * dx).hypot(p.1 - a.1 - t * dy)
}

fn center(n: &Node) -> (f64, f64) {
    (n.x + n.w / 2.0, n.y + n.h / 2.0)
}

/// Point du bord du nœud (élargi de `gap`) en direction de `to`.
fn anchor(n: &Node, to: (f64, f64), gap: f64) -> (f64, f64) {
    let c = center(n);
    let (dx, dy) = (to.0 - c.0, to.1 - c.1);
    if dx == 0.0 && dy == 0.0 {
        return c;
    }
    let (hw, hh) = (n.w / 2.0 + gap, n.h / 2.0 + gap);
    let t = if n.shape == Shape::Diamond {
        1.0 / (dx.abs() / hw + dy.abs() / hh)
    } else {
        (hw / dx.abs()).min(hh / dy.abs())
    };
    let t = t.min(1.0);
    (c.0 + dx * t, c.1 + dy * t)
}

/// Départ, point de contrôle et arrivée d'une flèche. Deux flèches entre
/// les mêmes nœuds s'écartent l'une de l'autre.
fn curve(b: &Board, i: usize) -> Option<[(f64, f64); 3]> {
    let e = &b.edges[i];
    let from = b.nodes.iter().find(|n| n.id == e.from)?;
    let to = b.nodes.iter().find(|n| n.id == e.to)?;
    let same = |o: &&Edge| (o.from == e.from && o.to == e.to) || (o.from == e.to && o.to == e.from);
    let total = b.edges.iter().filter(same).count();
    let rank = b.edges[..i].iter().filter(same).count();
    let (a, z) = (center(from), center(to));
    let len = (z.0 - a.0).hypot(z.1 - a.1).max(1.0);
    // Le sens de l'écart ne doit pas dépendre du sens de la flèche.
    let side = if e.from < e.to { 1.0 } else { -1.0 };
    let off = (rank as f64 - (total as f64 - 1.0) / 2.0) * 72.0 * side;
    let m = ((a.0 + z.0) / 2.0 - (z.1 - a.1) / len * off, (a.1 + z.1) / 2.0 + (z.0 - a.0) / len * off);
    Some([anchor(from, m, 2.0), m, anchor(to, m, 5.0)])
}

fn bezier([a, m, z]: [(f64, f64); 3], t: f64) -> (f64, f64) {
    let u = 1.0 - t;
    (u * u * a.0 + 2.0 * u * t * m.0 + t * t * z.0, u * u * a.1 + 2.0 * u * t * m.1 + t * t * z.1)
}

pub fn node_at(b: &Board, x: f64, y: f64) -> Option<Id> {
    // Un cadre ou une image ne masque pas ce qu'on a posé dessus.
    let inside = |n: &&Node| x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h;
    let back = |n: &&Node| matches!(n.shape, Shape::Frame | Shape::Image);
    let mut hits = b.nodes.iter().rev().filter(inside);
    let first = hits.clone().find(|n| !back(n));
    first.or_else(|| hits.next()).map(|n| n.id.clone())
}

pub fn hit(b: &Board, x: f64, y: f64, slop: f64) -> Option<Target> {
    let node = node_at(b, x, y);
    let is_back =
        |id: &Id| b.nodes.iter().any(|n| n.id == *id && matches!(n.shape, Shape::Frame | Shape::Image));
    if let Some(id) = node.clone().filter(|id| !is_back(id)) {
        return Some(Target::Node(id));
    }
    for i in (0..b.edges.len()).rev() {
        if let Some(c) = curve(b, i) {
            let near = (0..12).any(|k| {
                seg_dist((x, y), bezier(c, k as f64 / 12.0), bezier(c, (k + 1) as f64 / 12.0)) <= slop
            });
            if near {
                return Some(Target::Edge(b.edges[i].id.clone()));
            }
        }
    }
    node.map(Target::Node)
}

/// Retire les traits touchés par la gomme. Rend `true` si quelque chose a changé.
pub fn erase(b: &mut Board, x: f64, y: f64, radius: f64) -> bool {
    let n = b.strokes.len();
    b.strokes.retain(|s| {
        let r = radius + s.size / 2.0;
        let p = |i: usize| (s.pts[i][0], s.pts[i][1]);
        match s.pts.len() {
            0 => false,
            1 => (x - p(0).0).hypot(y - p(0).1) > r,
            len => (1..len).all(|i| seg_dist((x, y), p(i - 1), p(i)) > r),
        }
    });
    b.strokes.len() != n
}

pub fn remove(b: &mut Board, t: &Target) {
    match t {
        Target::Node(id) => {
            b.nodes.retain(|n| n.id != *id);
            b.edges.retain(|e| e.from != *id && e.to != *id);
        }
        Target::Edge(id) => b.edges.retain(|e| e.id != *id),
    }
}

/// Allège un trait (Douglas-Peucker) et arrondit ses points au dixième.
pub fn simplify(pts: &[[f64; 3]], tolerance: f64) -> Vec<[f64; 3]> {
    fn go(p: &[[f64; 3]], tol: f64, keep: &mut [bool], a: usize, z: usize) {
        if z <= a + 1 {
            return;
        }
        let (mut max, mut at) = (0.0, a);
        for i in a + 1..z {
            let d = seg_dist((p[i][0], p[i][1]), (p[a][0], p[a][1]), (p[z][0], p[z][1]));
            if d > max {
                (max, at) = (d, i);
            }
        }
        if max > tol {
            keep[at] = true;
            go(p, tol, keep, a, at);
            go(p, tol, keep, at, z);
        }
    }
    if pts.is_empty() {
        return vec![];
    }
    let mut keep = vec![false; pts.len()];
    keep[0] = true;
    *keep.last_mut().unwrap() = true;
    go(pts, tolerance, &mut keep, 0, pts.len() - 1);
    let r = |v: f64, k: f64| (v * k).round() / k;
    pts.iter().zip(keep).filter(|(_, k)| *k).map(|(p, _)| [r(p[0], 10.0), r(p[1], 10.0), r(p[2], 100.0)]).collect()
}

pub fn stroke_svg(s: &Stroke, paint: &Paint) -> String {
    let Some(first) = s.pts.first() else { return String::new() };
    let color = paint.color(&s.color);
    let opacity = if s.marker { 0.35 } else { 1.0 };
    let mut out = format!(
        r#"<g fill="none" stroke="{color}" stroke-linecap="round" stroke-linejoin="round" opacity="{opacity}">"#
    );
    let varies = !s.marker && s.pts.iter().any(|p| (p[2] - first[2]).abs() > 0.02);
    let mid = |a: &[f64; 3], b: &[f64; 3]| ((a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0);
    if s.pts.len() == 1 {
        let _ = write!(out, r#"<path d="M{0} {1}h.01" stroke-width="{2}"/>"#, first[0], first[1], s.size);
    } else {
        let mut d = format!("M{} {}", first[0], first[1]);
        let mut from = (first[0], first[1]);
        for i in 1..s.pts.len() {
            let last = i == s.pts.len() - 1;
            let c = &s.pts[i];
            let to = if last { (c[0], c[1]) } else { mid(c, &s.pts[i + 1]) };
            if varies {
                let w = s.size * (0.35 + 1.3 * c[2]);
                let _ = write!(
                    out,
                    r#"<path d="M{:.1} {:.1}Q{} {} {:.1} {:.1}" stroke-width="{w:.1}"/>"#,
                    from.0, from.1, c[0], c[1], to.0, to.1
                );
                from = to;
            } else {
                let _ = write!(d, "Q{} {} {:.1} {:.1}", c[0], c[1], to.0, to.1);
            }
        }
        if !varies {
            let _ = write!(out, r#"<path d="{d}" stroke-width="{}"/>"#, s.size);
        }
    }
    out + "</g>"
}

fn text_svg(out: &mut String, lines: &[String], x: f64, cy: f64, anchor: &str, fill: &str, weight: u32) {
    let top = cy - (lines.len() as f64 - 1.0) * LINE / 2.0 + 5.0;
    for (i, l) in lines.iter().enumerate() {
        let y = top + i as f64 * LINE;
        let _ = write!(
            out,
            r#"<text x="{x:.1}" y="{y:.1}" text-anchor="{anchor}" fill="{fill}" font-size="15" font-weight="{weight}">{}</text>"#,
            esc(l)
        );
    }
}

fn node_svg(out: &mut String, p: &Project, n: &Node, paint: &Paint) {
    let color = paint.color(node_color(p, n));
    let (ink, paper) = (paint.color("ink"), paint.paper());
    let (x, y, w, h) = (n.x, n.y, n.w, n.h);
    let (cx, cy) = center(n);
    let text = node_text(p, n);
    let rect = |out: &mut String, r: f64, fill: &str, fo: f64, sw: f64| {
        let _ = write!(
            out,
            r#"<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" fill-opacity="{fo}" stroke="{color}" stroke-width="{sw}"/>"#
        );
    };
    let picture = |out: &mut String, href: &str, x: f64, y: f64, w: f64, h: f64, fit: &str| {
        let _ = write!(
            out,
            r#"<svg x="{x}" y="{y}" width="{w}" height="{h}"><image href="{}" width="100%" height="100%" preserveAspectRatio="{fit}"/></svg>"#,
            esc(href)
        );
    };
    if let Some(card) = n.card.as_deref().and_then(|c| p.card(c)) {
        rect(out, 10.0, paper, 1.0, 2.5);
        let s = 36.0;
        let (px, py) = (x + 10.0, cy - s / 2.0);
        match card.image.as_deref().and_then(|i| (paint.image)(i)) {
            Some(href) => picture(out, &href, px, py, s, s, "xMidYMid slice"),
            None => {
                let _ = write!(out, r#"<rect x="{px}" y="{py}" width="{s}" height="{s}" rx="6" fill="{color}"/>"#);
                let initial: String = card.name.chars().next().unwrap_or('?').to_uppercase().collect();
                text_svg(out, &[initial], px + s / 2.0, cy, "middle", "#fff", 700);
            }
        }
        text_svg(out, &wrap(&card.name, w - 68.0), x + 56.0, cy, "start", &ink, 600);
        return;
    }
    match n.shape {
        Shape::Box => rect(out, 4.0, paper, 1.0, 2.0),
        Shape::Pill => rect(out, (h / 2.0).min(24.0), paper, 1.0, 2.0),
        Shape::Note => {
            rect(out, 2.0, paper, 1.0, 0.0);
            rect(out, 2.0, &color, 0.28, 0.0);
        }
        Shape::Text => {}
        Shape::Diamond => {
            let _ = write!(
                out,
                r#"<path d="M{cx} {y}L{} {cy}L{cx} {}L{x} {cy}Z" fill="{paper}" stroke="{color}" stroke-width="2"/>"#,
                x + w,
                y + h
            );
        }
        Shape::Frame => rect(out, 2.0, paper, 1.0, 2.5),
        Shape::Image => match n.image.as_deref().and_then(|i| (paint.image)(i)) {
            Some(href) => picture(out, &href, x, y, w, h, "xMidYMid meet"),
            None => rect(out, 2.0, &color, 0.15, 1.0),
        },
    }
    match n.shape {
        Shape::Frame | Shape::Image => {
            let lines = if text.is_empty() { vec![] } else { wrap(text, w) };
            let cy = y + h + 14.0 + lines.len() as f64 * LINE / 2.0;
            text_svg(out, &lines, x, cy, "start", &ink, 400);
        }
        Shape::Note => text_svg(out, &wrap(text, w - 24.0), x + 12.0, cy, "start", &ink, 400),
        Shape::Text => text_svg(out, &wrap(text, w - 24.0), cx, cy, "middle", &color, 700),
        Shape::Diamond => text_svg(out, &wrap(text, w * 0.6), cx, cy, "middle", &ink, 500),
        _ => text_svg(out, &wrap(text, w - 24.0), cx, cy, "middle", &ink, 500),
    }
}

fn edge_svg(out: &mut String, b: &Board, i: usize, paint: &Paint) {
    let Some(c) = curve(b, i) else { return };
    let [a, m, z] = c;
    let ink = paint.color("ink");
    let (dx, dy) = (z.0 - m.0, z.1 - m.1);
    let l = dx.hypot(dy).max(0.01);
    let (ux, uy) = (dx / l, dy / l);
    let base = (z.0 - ux * 11.0, z.1 - uy * 11.0);
    let _ = write!(
        out,
        r#"<path d="M{:.1} {:.1}Q{:.1} {:.1} {:.1} {:.1}" fill="none" stroke="{ink}" stroke-width="2"/><path d="M{:.1} {:.1}L{:.1} {:.1}L{:.1} {:.1}Z" fill="{ink}"/>"#,
        a.0, a.1, m.0, m.1, base.0, base.1,
        z.0, z.1, base.0 - uy * 6.0, base.1 + ux * 6.0, base.0 + uy * 6.0, base.1 - ux * 6.0
    );
}

fn edge_label_svg(out: &mut String, b: &Board, i: usize, paint: &Paint) {
    let label = b.edges[i].label.trim();
    let Some(c) = curve(b, i).filter(|_| !label.is_empty()) else { return };
    let (x, y) = bezier(c, 0.5);
    let w = label.chars().count() as f64 * 7.2 + 14.0;
    let _ = write!(
        out,
        r#"<rect x="{:.1}" y="{:.1}" width="{w:.1}" height="22" rx="4" fill="{}"/><text x="{x:.1}" y="{:.1}" text-anchor="middle" font-size="13" fill="{}">{}</text>"#,
        x - w / 2.0, y - 11.0, paint.paper(), y + 4.5, paint.color("ink"), esc(label)
    );
}

pub fn nodes_svg(p: &Project, b: &Board, paint: &Paint) -> String {
    let mut out = String::new();
    let back = |n: &&Node| matches!(n.shape, Shape::Frame | Shape::Image);
    b.nodes.iter().filter(back).for_each(|n| node_svg(&mut out, p, n, paint));
    (0..b.edges.len()).for_each(|i| edge_svg(&mut out, b, i, paint));
    b.nodes.iter().filter(|n| !back(n)).for_each(|n| node_svg(&mut out, p, n, paint));
    (0..b.edges.len()).for_each(|i| edge_label_svg(&mut out, b, i, paint));
    out
}

pub fn strokes_svg(b: &Board, paint: &Paint) -> String {
    b.strokes.iter().map(|s| stroke_svg(s, paint)).collect()
}

/// Rectangle (x, y, l, h) qui contient tout, ou `None` si la planche est vide.
pub fn bounds(b: &Board) -> Option<(f64, f64, f64, f64)> {
    let mut r = (f64::MAX, f64::MAX, f64::MIN, f64::MIN);
    let mut add = |x0: f64, y0: f64, x1: f64, y1: f64| {
        r = (r.0.min(x0), r.1.min(y0), r.2.max(x1), r.3.max(y1));
    };
    for n in &b.nodes {
        let caption = match n.shape {
            Shape::Frame | Shape::Image if !n.text.is_empty() => 14.0 + wrap(&n.text, n.w).len() as f64 * LINE,
            _ => 0.0,
        };
        add(n.x, n.y, n.x + n.w, n.y + n.h + caption);
    }
    for i in 0..b.edges.len() {
        if let Some(c) = curve(b, i) {
            let (x, y) = bezier(c, 0.5);
            let w = b.edges[i].label.chars().count() as f64 * 3.6 + 7.0;
            add(x - w, y - 11.0, x + w, y + 11.0);
        }
    }
    for s in &b.strokes {
        let k = s.size;
        s.pts.iter().for_each(|p| add(p[0] - k, p[1] - k, p[0] + k, p[1] + k));
    }
    (r.0 <= r.2).then_some((r.0, r.1, r.2 - r.0, r.3 - r.1))
}

/// Planche complète, cadrée sur son contenu.
pub fn board_svg(p: &Project, b: &Board, paint: &Paint) -> String {
    let (x, y, w, h) = bounds(b).unwrap_or((0.0, 0.0, 320.0, 200.0));
    let (x, y, w, h) = (x - 20.0, y - 20.0, w + 40.0, h + 40.0);
    let bg = if paint.css_vars {
        String::new()
    } else {
        format!(r##"<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff"/>"##)
    };
    format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x:.1} {y:.1} {w:.1} {h:.1}" width="{w:.0}" height="{h:.0}" font-family="Familjen Grotesk, sans-serif">{bg}{}{}</svg>"#,
        nodes_svg(p, b, paint),
        strokes_svg(b, paint)
    )
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BoardTemplate {
    Blank,
    Relations,
    Storyboard,
    MindMap,
    Choices,
    GameLoop,
}

/// (modèle, nom, description)
pub const BOARD_TEMPLATES: [(BoardTemplate, &str, &str); 6] = [
    (BoardTemplate::Blank, "Page blanche", "Pour dessiner ou schématiser librement"),
    (BoardTemplate::Relations, "Carte des relations", "Créée à partir de vos fiches et de leurs liens"),
    (BoardTemplate::Storyboard, "Storyboard", "Six cadres légendés à remplir au doigt"),
    (BoardTemplate::MindMap, "Carte mentale", "Une idée au centre, quatre branches"),
    (BoardTemplate::Choices, "Arbre de choix", "Embranchements et fins multiples"),
    (BoardTemplate::GameLoop, "Boucle de jeu", "Action, récompense, progression"),
];

pub fn from_template(p: &Project, t: BoardTemplate) -> Board {
    let title = BOARD_TEMPLATES.iter().find(|x| x.0 == t).map(|x| x.1).unwrap_or("");
    let mut b = Board { id: new_id(), title: title.into(), ..Default::default() };
    if t == BoardTemplate::Blank {
        b.title = format!("Planche {}", p.boards.len() + 1);
    }
    let node = |b: &mut Board, s, x, y, text: &str| {
        let n = new_node(s, x, y, text);
        let id = n.id.clone();
        b.nodes.push(n);
        id
    };
    let link = |b: &mut Board, from: &Id, to: &Id, label: &str| {
        b.edges.push(Edge { id: new_id(), from: from.clone(), to: to.clone(), label: label.into() });
    };
    match t {
        BoardTemplate::Blank => {}
        BoardTemplate::Relations => return relation_map(p, b),
        BoardTemplate::Storyboard => {
            for i in 0..6 {
                let (x, y) = ((i % 2) as f64 * 290.0, (i / 2) as f64 * 210.0);
                node(&mut b, Shape::Frame, x, y, &format!("Plan {}", i + 1));
            }
        }
        BoardTemplate::MindMap => {
            let title = if p.title.trim().is_empty() { "Idée" } else { p.title.trim() };
            let c = node(&mut b, Shape::Pill, 0.0, 0.0, title);
            for (x, y, l) in
                [(-130.0, -140.0, "Qui ?"), (130.0, -140.0, "Où ?"), (-130.0, 140.0, "Pourquoi ?"), (130.0, 140.0, "Et si… ?")]
            {
                let n = node(&mut b, Shape::Note, x, y, l);
                link(&mut b, &c, &n, "");
            }
        }
        BoardTemplate::Choices => {
            let start = node(&mut b, Shape::Box, 0.0, 0.0, "Début");
            let q = node(&mut b, Shape::Diamond, 0.0, 140.0, "Quel choix ?");
            let l = node(&mut b, Shape::Box, -120.0, 300.0, "Conséquence A");
            let r = node(&mut b, Shape::Box, 120.0, 300.0, "Conséquence B");
            let fl = node(&mut b, Shape::Pill, -120.0, 420.0, "Fin 1");
            let fr = node(&mut b, Shape::Pill, 120.0, 420.0, "Fin 2");
            link(&mut b, &start, &q, "");
            link(&mut b, &q, &l, "Accepter");
            link(&mut b, &q, &r, "Refuser");
            link(&mut b, &l, &fl, "");
            link(&mut b, &r, &fr, "");
        }
        BoardTemplate::GameLoop => {
            let ids = [(0.0, -140.0, "Explorer"), (150.0, 0.0, "Affronter un défi"), (0.0, 140.0, "Récolter"), (-150.0, 0.0, "S'améliorer")]
                .map(|(x, y, l)| node(&mut b, Shape::Pill, x, y, l));
            for i in 0..4 {
                link(&mut b, &ids[i], &ids[(i + 1) % 4], "");
            }
        }
    }
    b
}

/// Place les fiches liées en ovale, plus haut que large comme un téléphone. Sans aucune relation, prend les personnages.
fn relation_map(p: &Project, mut b: Board) -> Board {
    let linked = |c: &&Card| !p.relations(&c.id).is_empty();
    let mut cards: Vec<&Card> = p.cards.iter().filter(linked).collect();
    if cards.is_empty() {
        cards = p.cards.iter().filter(|c| c.kind == CardKind::Character).collect();
    }
    let n = cards.len();
    // Assez grand pour que deux voisins ne se touchent pas.
    let r = if n < 2 { 0.0 } else { (240.0 / (2.0 * (std::f64::consts::PI / n as f64).sin())).max(170.0) };
    for (i, c) in cards.iter().enumerate() {
        let a = i as f64 / n as f64 * std::f64::consts::TAU - std::f64::consts::FRAC_PI_2;
        b.nodes.push(card_node(p, &c.id, a.cos() * r * 0.8, a.sin() * r * 1.25));
    }
    sync_relations(p, &mut b);
    b
}

/// Ajoute les flèches manquantes entre les fiches déjà posées. Rend le nombre d'ajouts.
pub fn sync_relations(p: &Project, b: &mut Board) -> usize {
    let mut added = 0;
    let at = |b: &Board, card: &str| b.nodes.iter().find(|n| n.card.as_deref() == Some(card)).map(|n| n.id.clone());
    for c in &p.cards {
        for l in &c.links {
            if let (Some(from), Some(to)) = (at(b, &c.id), at(b, &l.to)) {
                if !b.edges.iter().any(|e| e.from == from && e.to == to && e.label == l.label) {
                    b.edges.push(Edge { id: new_id(), from, to, label: l.label.clone() });
                    added += 1;
                }
            }
        }
    }
    added
}

/// Tissage propre à chaque projet : même id, même motif.
pub fn weave(id: &str, cols: usize, rows: usize) -> String {
    let mut h = id.bytes().fold(0xcbf2_9ce4_8422_2325u64, |h, b| (h ^ b as u64).wrapping_mul(0x100_0000_01b3));
    let mut next = |n: u64| {
        h ^= h << 13;
        h ^= h >> 7;
        h ^= h << 17;
        h % n
    };
    let period = 4 + next(5) as usize;
    let step = 1 + next(period as u64 - 1) as usize;
    let mirror = next(2) == 0;
    let width = 1 + next(period as u64 / 2) as usize;
    let mut out = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {} {}" preserveAspectRatio="xMidYMid slice" fill="currentColor" aria-hidden="true">"#,
        cols * 10,
        rows * 10
    );
    for y in 0..rows {
        for x in 0..cols {
            let fx = if mirror && x % (period * 2) >= period { period * 2 - 1 - x % (period * 2) } else { x };
            let over = (fx + y * step) % period < width;
            let (px, py) = (x * 10, y * 10);
            // Fil de chaîne (vertical, clair) ou de trame (horizontal, sombre).
            if over {
                let _ = write!(out, r#"<rect x="{}" y="{py}" width="7" height="10" opacity=".34"/>"#, px + 1);
            } else {
                let _ = write!(out, r#"<rect x="{px}" y="{}" width="10" height="7" opacity=".08"/>"#, py + 1);
            }
        }
    }
    out + "</svg>"
}
