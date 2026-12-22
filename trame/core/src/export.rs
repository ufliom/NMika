use crate::board::{board_svg, esc, Paint};
use crate::model::*;
use crate::template::*;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fmt::Write;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Format {
    Backup,
    Html,
    Markdown,
    Text,
    Fountain,
    Brief,
}

impl Format {
    /// (nom, description, extension, type MIME)
    pub fn info(self) -> (&'static str, &'static str, &'static str, &'static str) {
        match self {
            Format::Backup => {
                ("Sauvegarde Trame", "Tout le projet, à réimporter ici ou sur un autre téléphone", "trame.json", "application/json")
            }
            Format::Html => {
                ("Dossier illustré", "Concept, fiches, planches et texte, prêt à imprimer en PDF", "html", "text/html")
            }
            Format::Markdown => ("Markdown", "Pour Obsidian, Notion ou un autre éditeur", "md", "text/markdown"),
            Format::Text => ("Texte seul", "Le manuscrit, sans les notes ni les fiches", "txt", "text/plain"),
            Format::Fountain => ("Scénario Fountain", "Pour Final Draft, Highland, Beat…", "fountain", "text/plain"),
            Format::Brief => ("Dossier pour IA", "Votre projet, vos règles et votre demande", "ia.md", "text/markdown"),
        }
    }

    pub fn available(k: ProjectKind) -> Vec<Format> {
        let mut v = vec![Format::Backup, Format::Html, Format::Markdown, Format::Text];
        if is_screenplay(k) {
            v.push(Format::Fountain);
        }
        v
    }
}

#[derive(Serialize, Deserialize)]
struct Backup {
    trame: u32,
    project: Project,
    images: BTreeMap<Id, String>,
}

pub fn render(p: &Project, images: &BTreeMap<Id, String>, f: Format) -> String {
    match f {
        Format::Backup => {
            let used = p.used_images();
            let images = images.iter().filter(|(k, _)| used.contains(*k)).map(|(k, v)| (k.clone(), v.clone())).collect();
            serde_json::to_string(&Backup { trame: FORMAT, project: p.clone(), images }).expect("projet sérialisable")
        }
        Format::Html => html(p, images),
        Format::Markdown => markdown(p),
        Format::Text => text(p),
        Format::Fountain => fountain(p),
        Format::Brief => crate::ai::brief(p),
    }
}

/// Lit une sauvegarde. Le projet reçoit un nouvel id : remplacer l'ancienne copie est une décision de l'utilisateur.
pub fn import(json: &str) -> Result<(Project, BTreeMap<Id, String>), String> {
    let b: Backup = serde_json::from_str(json).map_err(|_| "Ce fichier n'est pas une sauvegarde Trame.".to_string())?;
    if b.trame > FORMAT {
        return Err("Cette sauvegarde vient d'une version plus récente de Trame.".into());
    }
    // Les images finissent dans des attributs : on n'accepte que des images encodées.
    if b.images.values().any(|v| !v.starts_with("data:image/")) {
        return Err("Cette sauvegarde contient une image illisible.".into());
    }
    let mut project = b.project;
    project.origin = project.root().to_string();
    project.id = new_id();
    Ok((project, b.images))
}

pub fn file_name(p: &Project, f: Format) -> String {
    format!("{}.{}", safe_name(title(p)), f.info().2)
}

/// Nom de fichier sans accents ni espaces, accepté par tous les téléphones et services.
pub fn safe_name(s: &str) -> String {
    let plain = s.chars().map(|c| {
        let a = crate::text::fold(&c.to_string());
        match a.chars().next() {
            Some(a) if a.is_ascii_alphanumeric() && c.is_uppercase() => a.to_ascii_uppercase(),
            Some(a) if a.is_ascii_alphanumeric() => a,
            _ => '-',
        }
    });
    let name = plain.collect::<String>().split('-').filter(|s| !s.is_empty()).collect::<Vec<_>>().join("-");
    if name.is_empty() {
        "projet".into()
    } else {
        name
    }
}

pub(crate) fn title(p: &Project) -> &str {
    or(&p.title, "Sans titre")
}

pub(crate) fn or<'a>(s: &'a str, d: &'a str) -> &'a str {
    if s.trim().is_empty() {
        d
    } else {
        s.trim()
    }
}

/// Champs remplis d'une fiche ou du concept, dans l'ordre du modèle.
pub(crate) fn filled<'a>(fields: Vec<Field>, v: &'a BTreeMap<String, String>) -> Vec<(&'static str, &'a str)> {
    fields
        .into_iter()
        .filter_map(|f| v.get(f.key).map(|x| (f.label, x.trim())))
        .filter(|(_, x)| !x.is_empty())
        .collect()
}

pub(crate) fn relations_text(p: &Project, c: &Card) -> Vec<String> {
    let name = |id: &str| p.card(id).map(|c| or(&c.name, "Sans nom").to_string()).unwrap_or_default();
    p.relations(&c.id)
        .into_iter()
        .map(|(other, label, out, _)| {
            let label = or(&label, "lien").to_string();
            if out {
                format!("{label} → {}", name(&other))
            } else {
                format!("{} : {label} → {}", name(&other), or(&c.name, "Sans nom"))
            }
        })
        .collect()
}

fn markdown(p: &Project) -> String {
    let mut o = format!("# {}\n\n", title(p));
    for (l, v) in filled(concept_fields(p.kind), &p.concept) {
        let _ = write!(o, "**{l}**\n\n{v}\n\n");
    }
    for k in CARD_KINDS {
        let cards: Vec<_> = p.cards.iter().filter(|c| c.kind == k).collect();
        if cards.is_empty() {
            continue;
        }
        let _ = write!(o, "## {}\n\n", card_words(k).1);
        for c in cards {
            let _ = write!(o, "### {}\n\n", or(&c.name, "Sans nom"));
            for (l, v) in filled(card_fields(k), &c.fields) {
                let _ = write!(o, "- **{l}** : {}\n", v.replace('\n', "\n  "));
            }
            for r in relations_text(p, c) {
                let _ = writeln!(o, "- {r}");
            }
            if !c.tags.is_empty() {
                let tags: Vec<_> = c.tags.iter().map(|t| format!("#{}", t.replace(' ', "-"))).collect();
                let _ = writeln!(o, "- {}", tags.join(" "));
            }
            o.push('\n');
            if !c.notes.trim().is_empty() {
                let _ = write!(o, "{}\n\n", c.notes.trim());
            }
        }
    }
    if !p.acts.is_empty() {
        o.push_str("## Récit\n\n");
    }
    for a in &p.acts {
        let _ = write!(o, "### {}\n\n", or(&a.title, "Sans titre"));
        for s in &a.scenes {
            let _ = write!(o, "#### {}\n\n", or(&s.title, "Sans titre"));
            if !s.summary.trim().is_empty() {
                let _ = write!(o, "> {}\n\n", s.summary.trim().replace('\n', "\n> "));
            }
            if !s.body.trim().is_empty() {
                let _ = write!(o, "{}\n\n", s.body.trim());
            }
        }
    }
    if !p.ideas.is_empty() {
        o.push_str("## Idées\n\n");
        for i in &p.ideas {
            let _ = writeln!(o, "- {}", i.text.trim().replace('\n', "\n  "));
        }
    }
    o
}

fn text(p: &Project) -> String {
    let mut o = format!("{}\n\n\n", title(p).to_uppercase());
    for a in &p.acts {
        let written: Vec<_> = a.scenes.iter().filter(|s| !s.body.trim().is_empty()).collect();
        if written.is_empty() {
            continue;
        }
        let _ = write!(o, "{}\n\n\n", a.title.trim().to_uppercase());
        for s in written {
            let _ = write!(o, "{}\n\n{}\n\n\n", s.title.trim(), s.body.trim());
        }
    }
    o
}

fn fountain(p: &Project) -> String {
    let mut o = format!("Title: {}\n\n", title(p));
    for a in &p.acts {
        let _ = write!(o, "# {}\n\n", or(&a.title, "Acte"));
        for s in &a.scenes {
            let _ = write!(o, "## {}\n\n", or(&s.title, "Scène"));
            if !s.summary.trim().is_empty() {
                let _ = write!(o, "= {}\n\n", s.summary.trim().replace('\n', " "));
            }
            if !s.body.trim().is_empty() {
                let _ = write!(o, "{}\n\n", s.body.trim());
            }
        }
    }
    o
}

const CSS: &str = "body{font:16px/1.6 Literata,Georgia,serif;max-width:46rem;margin:3rem auto;padding:0 1.2rem;color:#1b1a19}\
h1{font-size:2.6rem;line-height:1.05}h1,h2,h3,h4{font-family:'Familjen Grotesk',sans-serif;break-after:avoid}\
h2{margin-top:3rem;border-top:4px solid var(--c);padding-top:.6rem}dt{font-weight:600}dd{margin:0 0 .6rem}\
p,dd{white-space:pre-wrap}.card{break-inside:avoid;margin-bottom:2rem;display:flow-root}.card>img{float:right;width:9rem;margin:0 0 1rem 1rem}\
.sum{font-style:italic}figure{margin:1.5rem 0;break-inside:avoid}figure svg{max-width:100%;height:auto;max-height:22cm}";

fn html(p: &Project, images: &BTreeMap<Id, String>) -> String {
    let find = |id: &str| images.get(id).cloned();
    let paint = Paint { css_vars: false, image: &find };
    let mut o = format!(
        "<!DOCTYPE html><html lang=\"fr\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\">\
         <title>{0}</title><style>:root{{--c:{1}}}{CSS}</style><h1>{0}</h1>",
        esc(title(p)),
        paint.color(&p.color)
    );
    let dl = |o: &mut String, v: Vec<(&str, &str)>| {
        if !v.is_empty() {
            o.push_str("<dl>");
            for (l, x) in v {
                let _ = write!(o, "<dt>{l}</dt><dd>{}</dd>", esc(x));
            }
            o.push_str("</dl>");
        }
    };
    dl(&mut o, filled(concept_fields(p.kind), &p.concept));
    for k in CARD_KINDS {
        let mut cards = p.cards.iter().filter(|c| c.kind == k).peekable();
        if cards.peek().is_some() {
            let _ = write!(o, "<h2>{}</h2>", card_words(k).1);
        }
        for c in cards {
            o.push_str("<div class=\"card\">");
            if let Some(src) = c.image.as_deref().and_then(find) {
                let _ = write!(o, "<img alt=\"\" src=\"{}\">", esc(&src));
            }
            let _ = write!(o, "<h3>{}</h3>", esc(or(&c.name, "Sans nom")));
            dl(&mut o, filled(card_fields(k), &c.fields));
            for r in relations_text(p, c) {
                let _ = write!(o, "<div>{}</div>", esc(&r));
            }
            if !c.notes.trim().is_empty() {
                let _ = write!(o, "<p>{}</p>", esc(c.notes.trim()));
            }
            o.push_str("</div>");
        }
    }
    if !p.boards.is_empty() {
        o.push_str("<h2>Planches</h2>");
    }
    for b in &p.boards {
        let _ = write!(o, "<figure><h3>{}</h3>{}</figure>", esc(or(&b.title, "Sans titre")), board_svg(p, b, &paint));
    }
    for a in &p.acts {
        let _ = write!(o, "<h2>{}</h2>", esc(or(&a.title, "Sans titre")));
        for s in &a.scenes {
            let _ = write!(o, "<h3>{}</h3>", esc(or(&s.title, "Sans titre")));
            if !s.summary.trim().is_empty() {
                let _ = write!(o, "<p class=\"sum\">{}</p>", esc(s.summary.trim()));
            }
            if !s.body.trim().is_empty() {
                let _ = write!(o, "<p>{}</p>", esc(s.body.trim()));
            }
        }
    }
    o + "</html>"
}
