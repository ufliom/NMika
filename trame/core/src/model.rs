use serde::{Deserialize, Serialize};
use std::cell::Cell;
use std::collections::BTreeMap;

pub type Id = String;

/// Version du format de sauvegarde. À augmenter si un champ change de sens.
pub const FORMAT: u32 = 1;

thread_local!(static SEED: Cell<u64> = const { Cell::new(0x9E37_79B9_7F4A_7C15) });

/// À appeler une fois au démarrage avec une valeur aléatoire.
pub fn seed_ids(seed: u64) {
    SEED.with(|s| s.set(seed));
}

/// Nombre pseudo-aléatoire (splitmix64).
pub fn random() -> u64 {
    SEED.with(|s| {
        let n = s.get().wrapping_add(0x9E37_79B9_7F4A_7C15);
        s.set(n);
        let mut z = n;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    })
}

/// Identifiant en lettres minuscules et chiffres : utilisable dans un nom de fichier et une URL.
pub fn new_id() -> Id {
    let mut n = random();
    let mut s = String::with_capacity(13);
    for _ in 0..13 {
        s.push(char::from_digit((n % 36) as u32, 36).unwrap());
        n /= 36;
    }
    s
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum ProjectKind {
    Novel,
    Film,
    Series,
    Game,
    Comic,
    Free,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub enum CardKind {
    Character,
    Place,
    Group,
    Item,
    Creature,
    Event,
    Mechanic,
    Lore,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum Status {
    #[default]
    Idea,
    Draft,
    Review,
    Done,
}

/// Jusqu'où une IA peut inventer.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum Freedom {
    Faithful,
    #[default]
    Guided,
    Free,
}

/// Réponse de l'auteur à une zone floue qu'il ne remplit pas.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum GapChoice {
    AiDecides,
    Mystery,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Project {
    pub format: u32,
    pub id: Id,
    pub kind: ProjectKind,
    pub title: String,
    pub color: String,
    pub created: f64,
    pub updated: f64,
    /// Réponses aux champs de concept, par clé (voir `template::concept_fields`).
    pub concept: BTreeMap<String, String>,
    pub goal: u32,
    pub acts: Vec<Act>,
    pub cards: Vec<Card>,
    pub boards: Vec<Board>,
    pub ideas: Vec<Idea>,
    pub trash: Vec<Trashed>,
    /// Id d'origine, gardé d'un appareil à l'autre pour reconnaître le même projet.
    pub origin: Id,
    pub freedom: Freedom,
    /// Ce que l'IA doit fabriquer, et ce qui lui est interdit.
    pub ask: String,
    pub rules: String,
    /// Choix sur les zones floues, par clé (voir `ai::gaps`).
    pub gaps: BTreeMap<String, GapChoice>,
}

impl Default for Project {
    fn default() -> Self {
        Project {
            format: FORMAT,
            id: new_id(),
            kind: ProjectKind::Free,
            title: String::new(),
            color: "red".into(),
            created: 0.0,
            updated: 0.0,
            concept: BTreeMap::new(),
            goal: 0,
            acts: vec![],
            cards: vec![],
            boards: vec![],
            ideas: vec![],
            trash: vec![],
            origin: String::new(),
            freedom: Freedom::default(),
            ask: String::new(),
            rules: String::new(),
            gaps: BTreeMap::new(),
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Act {
    pub id: Id,
    pub title: String,
    pub scenes: Vec<Scene>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Scene {
    pub id: Id,
    pub title: String,
    /// Conseil venu du modèle de structure, jamais exporté.
    pub hint: String,
    pub summary: String,
    pub body: String,
    pub status: Status,
    /// Fiches ajoutées à la main ; celles citées dans le texte sont détectées seules.
    pub cards: Vec<Id>,
    /// Remplace le degré du projet pour cette scène.
    pub freedom: Option<Freedom>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Card {
    pub id: Id,
    pub kind: CardKind,
    pub name: String,
    #[serde(default)]
    pub fields: BTreeMap<String, String>,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub image: Option<Id>,
    #[serde(default)]
    pub links: Vec<Link>,
    /// Remplace le degré du projet pour cette fiche.
    #[serde(default)]
    pub freedom: Option<Freedom>,
}

/// Relation dirigée entre deux fiches : « self est `label` de/pour `to` ».
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Link {
    pub to: Id,
    pub label: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Idea {
    pub id: Id,
    pub text: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Board {
    pub id: Id,
    pub title: String,
    pub nodes: Vec<Node>,
    pub edges: Vec<Edge>,
    pub strokes: Vec<Stroke>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum Shape {
    #[default]
    Box,
    Pill,
    Diamond,
    Note,
    Text,
    /// Cadre de storyboard : la légende est sous le cadre.
    Frame,
    Image,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Node {
    pub id: Id,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub shape: Shape,
    pub text: String,
    pub color: String,
    pub card: Option<Id>,
    pub image: Option<Id>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Edge {
    pub id: Id,
    pub from: Id,
    pub to: Id,
    pub label: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Stroke {
    pub color: String,
    pub size: f64,
    pub marker: bool,
    /// x, y, pression (0 à 1).
    pub pts: Vec<[f64; 3]>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub enum Trashed {
    Act { at: usize, act: Act },
    Scene { act: Id, at: usize, scene: Scene },
    Card { at: usize, card: Card },
    Board { at: usize, board: Board },
    Idea { at: usize, idea: Idea },
}

impl Trashed {
    pub fn label(&self) -> String {
        let s = match self {
            Trashed::Act { act, .. } => &act.title,
            Trashed::Scene { scene, .. } => &scene.title,
            Trashed::Card { card, .. } => &card.name,
            Trashed::Board { board, .. } => &board.title,
            Trashed::Idea { idea, .. } => &idea.text,
        };
        if s.trim().is_empty() {
            "Sans titre".into()
        } else {
            crate::text::ellipsis(s, 60)
        }
    }
}

impl Project {
    /// Id commun à toutes les copies de ce projet.
    pub fn root(&self) -> &str {
        if self.origin.is_empty() {
            &self.id
        } else {
            &self.origin
        }
    }

    pub fn card(&self, id: &str) -> Option<&Card> {
        self.cards.iter().find(|c| c.id == id)
    }
    pub fn card_mut(&mut self, id: &str) -> Option<&mut Card> {
        self.cards.iter_mut().find(|c| c.id == id)
    }
    pub fn board(&self, id: &str) -> Option<&Board> {
        self.boards.iter().find(|b| b.id == id)
    }
    pub fn board_mut(&mut self, id: &str) -> Option<&mut Board> {
        self.boards.iter_mut().find(|b| b.id == id)
    }
    pub fn scenes(&self) -> impl Iterator<Item = &Scene> {
        self.acts.iter().flat_map(|a| a.scenes.iter())
    }
    pub fn scene(&self, id: &str) -> Option<&Scene> {
        self.scenes().find(|s| s.id == id)
    }
    pub fn scene_mut(&mut self, id: &str) -> Option<&mut Scene> {
        self.acts.iter_mut().flat_map(|a| a.scenes.iter_mut()).find(|s| s.id == id)
    }

    /// Scène précédente et suivante, en traversant les actes.
    pub fn neighbours(&self, id: &str) -> (Option<Id>, Option<Id>) {
        let ids: Vec<&Id> = self.scenes().map(|s| &s.id).collect();
        match ids.iter().position(|i| *i == id) {
            Some(i) => (
                i.checked_sub(1).map(|j| ids[j].clone()),
                ids.get(i + 1).map(|s| (*s).clone()),
            ),
            None => (None, None),
        }
    }

    /// Ajoute une scène à la fin d'un acte (le dernier si `act` est absent ; créé au besoin).
    pub fn add_scene(&mut self, act: Option<&str>, title: &str) -> Id {
        if self.acts.is_empty() {
            let title = format!("{} 1", crate::template::words(self.kind).act);
            self.acts.push(Act { id: new_id(), title, scenes: vec![] });
        }
        let last = self.acts.len() - 1;
        let i = act.and_then(|a| self.acts.iter().position(|x| x.id == a)).unwrap_or(last);
        let id = new_id();
        self.acts[i].scenes.push(Scene { id: id.clone(), title: title.into(), ..Default::default() });
        id
    }

    pub fn add_card(&mut self, kind: CardKind, name: &str) -> Id {
        let id = new_id();
        self.cards.push(Card {
            id: id.clone(),
            kind,
            name: name.into(),
            fields: BTreeMap::new(),
            notes: String::new(),
            tags: vec![],
            image: None,
            links: vec![],
            freedom: None,
        });
        id
    }

    /// Déplace une scène devant `before`, ou à la fin de `act` si `before` est absent.
    pub fn move_scene(&mut self, id: &str, act: &str, before: Option<&str>) {
        if before == Some(id) || !self.acts.iter().any(|a| a.id == act) {
            return;
        }
        let Some(scene) = self.acts.iter_mut().find_map(|a| {
            let i = a.scenes.iter().position(|s| s.id == id)?;
            Some(a.scenes.remove(i))
        }) else {
            return;
        };
        let a = self.acts.iter_mut().find(|a| a.id == act).unwrap();
        let i = before.and_then(|b| a.scenes.iter().position(|s| s.id == b)).unwrap_or(a.scenes.len());
        a.scenes.insert(i, scene);
    }

    /// Déplace une fiche devant une autre (ordre de la chronologie), ou à la fin.
    pub fn move_card(&mut self, id: &str, before: Option<&str>) {
        if before == Some(id) {
            return;
        }
        let Some(i) = self.cards.iter().position(|c| c.id == id) else { return };
        let card = self.cards.remove(i);
        let j = before.and_then(|b| self.cards.iter().position(|c| c.id == b)).unwrap_or(self.cards.len());
        self.cards.insert(j, card);
    }

    pub fn move_act(&mut self, id: &str, delta: isize) {
        if let Some(i) = self.acts.iter().position(|a| a.id == id) {
            let j = i as isize + delta;
            if j >= 0 && (j as usize) < self.acts.len() {
                self.acts.swap(i, j as usize);
            }
        }
    }

    /// Met un élément à la corbeille, quel que soit son type. Rend `false` si l'id est inconnu.
    /// Les relations vers une fiche supprimée sont gardées mais ignorées : la restaurer les rétablit.
    pub fn delete(&mut self, id: &str) -> bool {
        let t = if let Some(at) = self.acts.iter().position(|x| x.id == id) {
            Trashed::Act { at, act: self.acts.remove(at) }
        } else if let Some(at) = self.cards.iter().position(|x| x.id == id) {
            Trashed::Card { at, card: self.cards.remove(at) }
        } else if let Some(at) = self.boards.iter().position(|x| x.id == id) {
            Trashed::Board { at, board: self.boards.remove(at) }
        } else if let Some(at) = self.ideas.iter().position(|x| x.id == id) {
            Trashed::Idea { at, idea: self.ideas.remove(at) }
        } else if let Some(t) = self.acts.iter_mut().find_map(|a| {
            let at = a.scenes.iter().position(|x| x.id == id)?;
            Some(Trashed::Scene { act: a.id.clone(), at, scene: a.scenes.remove(at) })
        }) {
            t
        } else {
            return false;
        };
        self.trash.push(t);
        true
    }

    /// Remet à sa place l'élément `index` de la corbeille.
    pub fn restore(&mut self, index: usize) {
        if index >= self.trash.len() {
            return;
        }
        match self.trash.remove(index) {
            Trashed::Act { at, act } => self.acts.insert(at.min(self.acts.len()), act),
            Trashed::Card { at, card } => self.cards.insert(at.min(self.cards.len()), card),
            Trashed::Board { at, board } => self.boards.insert(at.min(self.boards.len()), board),
            Trashed::Idea { at, idea } => self.ideas.insert(at.min(self.ideas.len()), idea),
            Trashed::Scene { act, at, scene } => {
                if self.acts.is_empty() {
                    self.acts.push(Act { id: act.clone(), title: "Récupéré".into(), scenes: vec![] });
                }
                let i = self.acts.iter().position(|a| a.id == act).unwrap_or(self.acts.len() - 1);
                let list = &mut self.acts[i].scenes;
                list.insert(at.min(list.len()), scene);
            }
        }
    }

    /// Relations vues depuis une fiche : (autre fiche, libellé, sortante, position dans `links`).
    pub fn relations(&self, id: &str) -> Vec<(Id, String, bool, usize)> {
        let mut out = vec![];
        for c in &self.cards {
            for (i, l) in c.links.iter().enumerate() {
                if c.id == id && self.card(&l.to).is_some() {
                    out.push((l.to.clone(), l.label.clone(), true, i));
                } else if l.to == id {
                    out.push((c.id.clone(), l.label.clone(), false, i));
                }
            }
        }
        out
    }

    /// Fiches d'une scène : ajoutées à la main, puis citées dans le titre, le résumé ou le texte.
    pub fn scene_cards(&self, scene: &Scene) -> Vec<Id> {
        let mut out: Vec<Id> = scene.cards.iter().filter(|c| self.card(c).is_some()).cloned().collect();
        let text = crate::text::fold(&format!("{}\n{}\n{}", scene.title, scene.summary, scene.body));
        for c in &self.cards {
            if !out.contains(&c.id) && crate::text::cites(&text, &c.name) {
                out.push(c.id.clone());
            }
        }
        out
    }

    pub fn words(&self) -> usize {
        self.scenes().map(|s| crate::text::count_words(&s.body)).sum()
    }

    /// Images encore utilisées, corbeille comprise.
    pub fn used_images(&self) -> std::collections::BTreeSet<Id> {
        let trashed_cards = self.trash.iter().filter_map(|t| match t {
            Trashed::Card { card, .. } => Some(card),
            _ => None,
        });
        let trashed_boards = self.trash.iter().filter_map(|t| match t {
            Trashed::Board { board, .. } => Some(board),
            _ => None,
        });
        let cards = self.cards.iter().chain(trashed_cards).filter_map(|c| c.image.clone());
        let boards = self.boards.iter().chain(trashed_boards);
        cards.chain(boards.flat_map(|b| b.nodes.iter().filter_map(|n| n.image.clone()))).collect()
    }
}
