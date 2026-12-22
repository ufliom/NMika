use crate::model::*;

/// Minuscules sans accents, pour chercher « epee » et trouver « Épée ».
/// Chaque caractère en donne exactement un : les positions restent valables.
pub fn fold(s: &str) -> String {
    s.chars()
        .map(|c| {
            let c = c.to_lowercase().next().unwrap_or(c);
            match c {
                'à' | 'â' | 'ä' | 'á' | 'ã' | 'å' => 'a',
                'é' | 'è' | 'ê' | 'ë' => 'e',
                'î' | 'ï' | 'í' | 'ì' => 'i',
                'ô' | 'ö' | 'ó' | 'ò' | 'õ' => 'o',
                'ù' | 'û' | 'ü' | 'ú' => 'u',
                'ç' => 'c',
                'ñ' => 'n',
                'ÿ' | 'ý' => 'y',
                '’' => '\'',
                _ => c,
            }
        })
        .collect()
}

/// Vrai si `name` apparaît comme mot entier dans `folded` (déjà passé par `fold`).
/// Le prénom seul suffit pour « Jeanne Le Goff », sauf s'il fait moins de 3 lettres.
pub fn cites(folded: &str, name: &str) -> bool {
    let name = fold(name.trim());
    if name.chars().count() < 2 {
        return false;
    }
    if whole_word(folded, &name) {
        return true;
    }
    const ARTICLES: [&str; 14] =
        ["le", "la", "les", "un", "une", "des", "the", "du", "de", "mon", "ma", "son", "sa", "ses"];
    match name.split_once(' ') {
        Some((first, _)) => {
            first.chars().count() >= 3 && !ARTICLES.contains(&first) && is_proper(first) && whole_word(folded, first)
        }
        None => false,
    }
}

/// Écarte les premiers mots trop courants pour désigner une fiche à eux seuls.
fn is_proper(w: &str) -> bool {
    const COMMON: [&str; 16] = [
        "phare", "maison", "ville", "foret", "chateau", "ile", "port", "village", "salle", "petit", "petite", "grand",
        "grande", "vieux", "vieille", "guerre",
    ];
    !COMMON.contains(&w)
}

fn whole_word(hay: &str, needle: &str) -> bool {
    hay.match_indices(needle).any(|(i, m)| {
        let before = hay[..i].chars().next_back();
        let after = hay[i + m.len()..].chars().next();
        !before.is_some_and(char::is_alphanumeric) && !after.is_some_and(char::is_alphanumeric)
    })
}

pub fn count_words(s: &str) -> usize {
    s.split_whitespace().filter(|w| w.chars().any(char::is_alphanumeric)).count()
}

pub fn ellipsis(s: &str, max: usize) -> String {
    let s = s.trim().replace('\n', " ");
    if s.chars().count() <= max {
        s
    } else {
        s.chars().take(max.saturating_sub(1)).collect::<String>().trim_end().to_string() + "…"
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum HitKind {
    Card,
    Scene,
    Board,
    Idea,
    Concept,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Hit {
    pub kind: HitKind,
    pub id: Id,
    pub title: String,
    pub snippet: String,
    score: u8,
}

/// Recherche dans tout le projet. Tous les mots doivent être présents, titres d'abord.
pub fn search(p: &Project, query: &str) -> Vec<Hit> {
    let q = fold(query);
    let words: Vec<&str> = q.split_whitespace().collect();
    if words.is_empty() {
        return vec![];
    }
    let mut hits = vec![];
    let mut push = |kind, id: &str, title: &str, body: String| {
        let (ft, fb) = (fold(title), fold(&body));
        if words.iter().all(|w| ft.contains(w) || fb.contains(w)) {
            let score = if ft.starts_with(words[0]) {
                0
            } else if ft.contains(words[0]) {
                1
            } else {
                2
            };
            hits.push(Hit { kind, id: id.into(), title: title.into(), snippet: snippet(&body, &fb, words[0]), score });
        }
    };
    for c in &p.cards {
        let mut body: Vec<&str> = c.fields.values().map(String::as_str).collect();
        body.push(&c.notes);
        body.extend(c.tags.iter().map(String::as_str));
        push(HitKind::Card, &c.id, &c.name, body.join("\n"));
    }
    for s in p.scenes() {
        push(HitKind::Scene, &s.id, &s.title, format!("{}\n{}", s.summary, s.body));
    }
    for b in &p.boards {
        let body: Vec<&str> =
            b.nodes.iter().map(|n| n.text.as_str()).chain(b.edges.iter().map(|e| e.label.as_str())).collect();
        push(HitKind::Board, &b.id, &b.title, body.join("\n"));
    }
    for i in &p.ideas {
        push(HitKind::Idea, &i.id, "", i.text.clone());
    }
    for f in crate::template::concept_fields(p.kind) {
        if let Some(v) = p.concept.get(f.key) {
            push(HitKind::Concept, f.key, f.label, v.clone());
        }
    }
    hits.sort_by_key(|h| h.score);
    hits
}

fn snippet(body: &str, folded: &str, word: &str) -> String {
    let at = folded.find(word).map(|b| folded[..b].chars().count()).unwrap_or(0);
    // Recule d'environ 24 caractères, puis jusqu'au début d'un mot.
    let chars: Vec<char> = body.chars().collect();
    let mut start = at.saturating_sub(24);
    while start > 0 && start < at && !chars[start - 1].is_whitespace() {
        start += 1;
    }
    let s: String = chars.iter().skip(start).take(110).collect();
    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    if start > 0 {
        format!("…{s}")
    } else {
        s
    }
}
