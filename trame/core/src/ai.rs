//! Préparer le travail d'une IA : zones floues, degré de précision, dossier et propositions.
//! Rien ici n'appelle une IA.

use crate::board::node_text;
use crate::export::{filled, or, relations_text, title};
use crate::model::*;
use crate::template::*;
use serde::{Deserialize, Serialize};
use std::fmt::Write;

pub const FREEDOMS: [Freedom; 3] = [Freedom::Faithful, Freedom::Guided, Freedom::Free];

/// (nom, explication pour l'auteur)
pub fn freedom_words(f: Freedom) -> (&'static str, &'static str) {
    match f {
        Freedom::Faithful => ("Fidèle", "L'IA suit ce qui est écrit et demande s'il manque quelque chose"),
        Freedom::Guided => ("Guidé", "Elle comble les petits détails et liste ses ajouts"),
        Freedom::Free => ("Libre", "Elle propose des idées, dans votre univers et vos règles"),
    }
}

/// Une question importante que l'auteur n'a pas encore tranchée.
#[derive(Clone, Debug, PartialEq)]
pub struct Gap {
    /// `c-champ`, `f-fiche-champ` ou `s-scène`.
    pub key: String,
    pub title: String,
    pub question: String,
    pub choice: Option<GapChoice>,
}

impl Gap {
    pub fn line(&self) -> String {
        format!("{} : {}", self.title, self.question)
    }
}

/// Seulement ce qui change vraiment le résultat : une fiche peut rester en partie vide.
fn essentials(k: CardKind) -> &'static [(&'static str, &'static str)] {
    match k {
        CardKind::Character => &[
            ("want", "Que veut ce personnage, concrètement ?"),
            ("look", "Que remarque-t-on en premier chez lui ?"),
            ("flaw", "Qu'est-ce qui se met en travers de son chemin, en lui ?"),
        ],
        CardKind::Place => &[
            ("look", "Que voit-on, qu'entend-on, que sent-on ici ?"),
            ("role", "Qu'est-ce qui doit absolument se passer ici ?"),
        ],
        CardKind::Group => &[("goal", "Que cherche ce groupe ?")],
        CardKind::Item => &[("power", "À quoi sert cet objet dans l'histoire ?"), ("cost", "Quel est son prix ou sa limite ?")],
        CardKind::Creature => &[("look", "À quoi ressemble-t-elle ?"), ("weak", "Quelle est sa faiblesse ?")],
        CardKind::Event => &[("what", "Que se passe-t-il exactement ?"), ("after", "Qu'est-ce que cela change ensuite ?")],
        CardKind::Mechanic => &[("action", "Que fait le joueur, avec ses mains ?"), ("rule", "Que répond le jeu ?")],
        CardKind::Lore => &[("what", "De quoi s'agit-il, en une phrase ?"), ("limit", "Qu'est-ce que cela ne permet pas ?")],
    }
}

fn concept_questions(k: ProjectKind) -> Vec<(&'static str, &'static str)> {
    let mut v = vec![
        ("pitch", "Qui veut quoi, et qu'est-ce qui l'en empêche ?"),
        ("theme", "De quoi cette œuvre parle-t-elle vraiment ?"),
        ("tone", "Que doit-on ressentir ?"),
    ];
    match k {
        ProjectKind::Game => v.extend([
            ("loop", "Que fait-on toutes les 30 secondes ?"),
            ("goal", "Comment gagne-t-on, comment perd-on ?"),
            ("art", "À quoi ressemble le jeu ?"),
        ]),
        ProjectKind::Film | ProjectKind::Series | ProjectKind::Comic => v.push(("look", "Quelle image a-t-on en tête en sortant ?")),
        _ => {}
    }
    v.push(("ending", "Qu'est-ce qui a changé à la fin ?"));
    v
}

pub fn gaps(p: &Project) -> Vec<Gap> {
    let mut out = vec![];
    let mut add = |key: String, value: Option<&String>, title: &str, question: &str| {
        if value.is_none_or(|v| v.trim().is_empty()) {
            let choice = p.gaps.get(&key).copied();
            out.push(Gap { key, title: title.into(), question: question.into(), choice });
        }
    };
    for (k, q) in concept_questions(p.kind) {
        add(format!("c-{k}"), p.concept.get(k), "Le projet", q);
    }
    for c in &p.cards {
        for (k, q) in essentials(c.kind) {
            add(format!("f-{}-{k}", c.id), c.fields.get(*k), or(&c.name, "Sans nom"), q);
        }
    }
    for s in &mut p.scenes().filter(|s| s.body.trim().is_empty()) {
        let q = if s.hint.is_empty() { "Que se passe-t-il ici ?" } else { &s.hint };
        add(format!("s-{}", s.id), Some(&s.summary), or(&s.title, "Sans titre"), q);
    }
    out
}

/// Range la réponse là où elle doit vivre : concept, champ de fiche ou résumé de scène.
pub fn answer(p: &mut Project, key: &str, text: &str) {
    let mut it = key.splitn(3, '-');
    match (it.next(), it.next(), it.next()) {
        (Some("c"), Some(f), None) => drop(p.concept.insert(f.into(), text.into())),
        (Some("f"), Some(id), Some(f)) => {
            if let Some(c) = p.card_mut(id) {
                c.fields.insert(f.into(), text.into());
            }
        }
        (Some("s"), Some(id), None) => {
            if let Some(s) = p.scene_mut(id) {
                s.summary = text.into();
            }
        }
        _ => return,
    }
    p.gaps.remove(key);
}

/// Ordre de grandeur : environ 3,5 caractères par token en français.
pub fn tokens(s: &str) -> usize {
    s.chars().count() * 2 / 7
}

pub const RULES: &str = "\
- L'auteur imagine, tu exécutes. Ses textes font foi : ne les réécris pas et ne les contredis pas.
- Le degré entre crochets dit jusqu'où tu peux inventer :
  - [Fidèle] : fais exactement ce qui est écrit. S'il manque une information, demande.
  - [Guidé] : comble les petits détails, puis donne la liste de tes ajouts.
  - [Libre] : propose des idées, sans contredire l'univers ni les interdits.
- Un mystère voulu reste un mystère : ne l'explique pas, signale-le si la demande t'y oblige.
- Donne une seule version, sauf si l'auteur en demande plusieurs.
- Termine toujours par la liste de ce que tu as décidé à sa place.";

/// Le projet entier, écrit pour une IA.
pub fn brief(p: &Project) -> String {
    let mut o = format!("# {} ({})\n\n", title(p), words(p.kind).kind);
    let _ = write!(o, "## Ta demande\n\n{}\n\n", or(&p.ask, "Pas encore précisée : demande à l'auteur ce qu'il veut obtenir."));
    let _ = write!(o, "## Règles\n\n{RULES}\n\nDegré général : {}\n\n", freedom_words(p.freedom).0);
    if !p.rules.trim().is_empty() {
        let _ = write!(o, "### Interdits de l'auteur\n\n{}\n\n", p.rules.trim());
    }
    let gaps = gaps(p);
    for (choice, head) in [
        (Some(GapChoice::Mystery), "Mystères voulus : n'y touche pas"),
        (Some(GapChoice::AiDecides), "À toi de décider"),
        (None, "Pas encore tranché : demande si tu en as besoin"),
    ] {
        let list: Vec<_> = gaps.iter().filter(|g| g.choice == choice).collect();
        if !list.is_empty() {
            let _ = write!(o, "### {head}\n\n");
            for g in list {
                let _ = writeln!(o, "- {}", g.line());
            }
            o.push('\n');
        }
    }
    o.push_str("## Concept\n\n");
    for (l, v) in filled(concept_fields(p.kind), &p.concept) {
        let _ = writeln!(o, "- **{l}** : {}", v.replace('\n', "\n  "));
    }
    o.push('\n');
    for k in CARD_KINDS {
        let mut cards = p.cards.iter().filter(|c| c.kind == k).peekable();
        if cards.peek().is_some() {
            let _ = write!(o, "## {}\n\n", card_words(k).1);
        }
        cards.for_each(|c| o.push_str(&card_text(p, c)));
    }
    if !p.acts.is_empty() {
        o.push_str("## Récit\n\n");
    }
    for a in &p.acts {
        let _ = write!(o, "### {}\n\n", or(&a.title, "Sans titre"));
        a.scenes.iter().for_each(|s| o.push_str(&scene_text(p, s)));
    }
    if !p.boards.is_empty() {
        o.push_str("## Planches\n\n");
    }
    p.boards.iter().for_each(|b| o.push_str(&board_text(p, b)));
    if !p.ideas.is_empty() {
        o.push_str("## Idées en vrac (pas encore retenues)\n\n");
        for i in &p.ideas {
            let _ = writeln!(o, "- {}", i.text.trim().replace('\n', "\n  "));
        }
    }
    o
}

fn degree(p: &Project, own: Option<Freedom>) -> &'static str {
    freedom_words(own.unwrap_or(p.freedom)).0
}

pub fn card_text(p: &Project, c: &Card) -> String {
    let mut o = format!("### {} [{}]\n\nid : {}\n", or(&c.name, "Sans nom"), degree(p, c.freedom), c.id);
    for (l, v) in filled(card_fields(c.kind), &c.fields) {
        let _ = writeln!(o, "- **{l}** : {}", v.replace('\n', "\n  "));
    }
    for r in relations_text(p, c) {
        let _ = writeln!(o, "- {r}");
    }
    if c.image.is_some() {
        o.push_str("- Une image de référence existe\n");
    }
    if !c.tags.is_empty() {
        let _ = writeln!(o, "- Étiquettes : {}", c.tags.join(", "));
    }
    if !c.notes.trim().is_empty() {
        let _ = write!(o, "\n{}\n", c.notes.trim());
    }
    o + "\n"
}

pub fn scene_text(p: &Project, s: &Scene) -> String {
    let mut o = format!("#### {} [{}]\n\nid : {}\n", or(&s.title, "Sans titre"), degree(p, s.freedom), s.id);
    if !s.summary.trim().is_empty() {
        let _ = write!(o, "\n> {}\n", s.summary.trim().replace('\n', "\n> "));
    }
    if !s.body.trim().is_empty() {
        let _ = write!(o, "\n{}\n", s.body.trim());
    }
    o + "\n"
}

/// Une planche en mots : cadres, éléments et flèches. Le dessin lui-même n'est que signalé.
pub fn board_text(p: &Project, b: &Board) -> String {
    let mut o = format!("### {}\n\nid : {}\n", or(&b.title, "Sans titre"), b.id);
    let name = |id: &str| b.nodes.iter().find(|n| n.id == id).map(|n| or(node_text(p, n), "(vide)").replace('\n', " "));
    let linked = |n: &Node| b.edges.iter().any(|e| e.from == n.id || e.to == n.id);
    for n in b.nodes.iter().filter(|n| !linked(n)) {
        let what = match n.shape {
            Shape::Frame => "Cadre",
            Shape::Image => "Image",
            Shape::Diamond => "Choix",
            _ => "Élément",
        };
        let _ = writeln!(o, "- {what} : {}", or(node_text(p, n), "(vide)").replace('\n', " "));
    }
    for e in &b.edges {
        if let (Some(from), Some(to)) = (name(&e.from), name(&e.to)) {
            let _ = match e.label.trim() {
                "" => writeln!(o, "- {from} → {to}"),
                l => writeln!(o, "- {from} → {l} → {to}"),
            };
        }
    }
    if !b.strokes.is_empty() {
        o.push_str("- Contient des dessins de l'auteur\n");
    }
    o + "\n"
}

/// Suggestion déposée par une IA. L'auteur l'accepte ou la refuse.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Proposal {
    pub id: Id,
    /// Fiche ou scène concernée.
    pub target: Option<Id>,
    pub title: String,
    pub text: String,
    pub why: String,
}

/// Ajoute une proposition sans toucher à ce que l'auteur a écrit, et en marquant sa provenance.
pub fn accept(p: &mut Project, x: &Proposal) {
    let text = format!("Proposé par l'IA ({}) : {}", or(&x.title, "sans titre"), x.text.trim());
    let push = |s: &mut String| {
        if !s.trim().is_empty() {
            s.push_str("\n\n");
        }
        s.push_str(&text);
    };
    let id = x.target.as_deref().unwrap_or_default();
    if let Some(c) = p.card_mut(id) {
        push(&mut c.notes);
    } else if let Some(s) = p.scene_mut(id) {
        push(&mut s.summary);
    } else {
        p.ideas.insert(0, Idea { id: new_id(), text });
    }
}
