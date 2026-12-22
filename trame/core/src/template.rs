//! Contenus de départ : champs, structures narratives, planches et questions.

use crate::model::*;

pub struct Field {
    pub key: &'static str,
    pub label: &'static str,
    pub hint: &'static str,
    pub long: bool,
}

const fn f(key: &'static str, label: &'static str, hint: &'static str, long: bool) -> Field {
    Field { key, label, hint, long }
}

/// Vocabulaire du projet : une « scène » de film est un « chapitre » de roman.
pub struct Words {
    pub kind: &'static str,
    pub act: &'static str,
    pub scene: &'static str,
    /// « Nouvelle » ou « Nouveau », accordé avec `scene`.
    pub new_scene: &'static str,
    pub scenes: &'static str,
}

pub const PROJECT_KINDS: [ProjectKind; 6] = [
    ProjectKind::Novel,
    ProjectKind::Film,
    ProjectKind::Series,
    ProjectKind::Game,
    ProjectKind::Comic,
    ProjectKind::Free,
];

pub fn words(k: ProjectKind) -> Words {
    let w = |kind, act, scene, new_scene, scenes| Words { kind, act, scene, new_scene, scenes };
    match k {
        ProjectKind::Novel => w("Roman, nouvelle", "Partie", "Chapitre", "Nouveau chapitre", "chapitres"),
        ProjectKind::Film => w("Film", "Acte", "Scène", "Nouvelle scène", "scènes"),
        ProjectKind::Series => w("Série", "Épisode", "Scène", "Nouvelle scène", "scènes"),
        ProjectKind::Game => w("Jeu", "Niveau", "Séquence", "Nouvelle séquence", "séquences"),
        ProjectKind::Comic => w("BD, manga", "Chapitre", "Planche", "Nouvelle planche", "planches"),
        ProjectKind::Free => w("Autre", "Partie", "Texte", "Nouveau texte", "textes"),
    }
}

pub fn is_screenplay(k: ProjectKind) -> bool {
    matches!(k, ProjectKind::Film | ProjectKind::Series)
}

pub fn concept_fields(k: ProjectKind) -> Vec<Field> {
    let mut v = vec![
        f("pitch", "Pitch", "En une ou deux phrases : qui veut quoi, et qu'est-ce qui l'en empêche ?", true),
        f("genre", "Genre", "Fantastique, polar, comédie…", false),
        f("theme", "Thème", "De quoi ça parle vraiment ?", false),
        f("tone", "Ton et ambiance", "Sombre, tendre, absurde…", false),
    ];
    match k {
        ProjectKind::Game => v.extend([
            f("loop", "Boucle de jeu", "Que fait-on toutes les 30 secondes ? Toutes les 10 minutes ?", true),
            f("goal", "But du joueur", "Comment gagne-t-on, comment perd-on ?", true),
            f("controls", "Prise en main", "Vue, commandes, durée d'une partie", true),
            f("art", "Direction artistique", "Style visuel, musique, références", true),
            f("platform", "Support et public", "Téléphone, PC, plateau… et pour qui ?", false),
        ]),
        ProjectKind::Film | ProjectKind::Series => v.extend([
            f("format", "Format", "Court métrage de 12 min, 8 × 45 min…", false),
            f("look", "Image et son", "Lumière, cadre, musique, films de référence", true),
        ]),
        ProjectKind::Comic => v.extend([
            f("format", "Format", "Nombre de planches, noir et blanc ou couleur, sens de lecture", false),
            f("look", "Style graphique", "Trait, découpage, références", true),
        ]),
        _ => v.extend([f("voice", "Narration", "Qui raconte, à quel temps ?", false)]),
    }
    v.extend([
        f("world", "Univers", "Lieu, époque, règles du monde", true),
        f("ending", "Fin", "Comment ça se termine, et qu'est-ce qui a changé ?", true),
    ]);
    v
}

pub const CARD_KINDS: [CardKind; 8] = [
    CardKind::Character,
    CardKind::Place,
    CardKind::Group,
    CardKind::Item,
    CardKind::Creature,
    CardKind::Event,
    CardKind::Mechanic,
    CardKind::Lore,
];

/// (singulier, pluriel)
pub fn card_words(k: CardKind) -> (&'static str, &'static str) {
    match k {
        CardKind::Character => ("Personnage", "Personnages"),
        CardKind::Place => ("Lieu", "Lieux"),
        CardKind::Group => ("Groupe", "Groupes"),
        CardKind::Item => ("Objet", "Objets"),
        CardKind::Creature => ("Créature", "Créatures"),
        CardKind::Event => ("Évènement", "Évènements"),
        CardKind::Mechanic => ("Mécanique de jeu", "Mécaniques"),
        CardKind::Lore => ("Savoir", "Savoirs"),
    }
}

/// Couleur de repère d'un type de fiche (clé de palette).
pub fn card_color(k: CardKind) -> &'static str {
    match k {
        CardKind::Character => "red",
        CardKind::Place => "blue",
        CardKind::Group => "purple",
        CardKind::Item => "yellow",
        CardKind::Creature => "green",
        CardKind::Event => "orange",
        CardKind::Mechanic => "teal",
        CardKind::Lore => "grey",
    }
}

pub fn card_fields(k: CardKind) -> Vec<Field> {
    match k {
        CardKind::Character => vec![
            f("role", "Rôle", "Héroïne, rival, mentor…", false),
            f("age", "Âge et métier", "34 ans, gardienne de phare", false),
            f("look", "Apparence", "Ce qu'on remarque en premier", true),
            f("want", "Ce qu'il ou elle veut", "Un but concret", true),
            f("need", "Ce dont il ou elle a besoin", "Sans le savoir encore", true),
            f("flaw", "Faille et peur", "Ce qui se met en travers", true),
            f("secret", "Secret", "Que personne ne doit apprendre", true),
            f("voice", "Façon de parler", "Tics, vocabulaire, silences", true),
            f("past", "Passé", "Ce qui l'a mené jusqu'ici", true),
            f("arc", "Évolution", "Du début à la fin", true),
        ],
        CardKind::Place => vec![
            f("where", "Où et quand", "Au nord de l'île, en hiver", false),
            f("look", "Description", "Lumière, matières, odeurs, sons", true),
            f("role", "Rôle dans l'histoire", "Pourquoi y va-t-on ?", true),
            f("danger", "Dangers et règles", "Ce qui peut y arriver", true),
            f("past", "Histoire du lieu", "", true),
        ],
        CardKind::Group => vec![
            f("goal", "But", "Ce que le groupe cherche", true),
            f("power", "Moyens", "Force, argent, influence", true),
            f("rules", "Règles et symboles", "", true),
            f("enemy", "Alliés et ennemis", "", true),
        ],
        CardKind::Item => vec![
            f("look", "Apparence", "", true),
            f("power", "Utilité", "À quoi sert-il ?", true),
            f("cost", "Limite ou prix", "Ce qu'il coûte de s'en servir", true),
            f("owner", "Où est-il ?", "Et à qui", false),
        ],
        CardKind::Creature => vec![
            f("look", "Apparence", "", true),
            f("life", "Mode de vie", "Où elle vit, ce qu'elle mange", true),
            f("power", "Forces", "", true),
            f("weak", "Faiblesses", "", true),
        ],
        CardKind::Event => vec![
            f("when", "Date", "An 412, jour 3, il y a dix ans…", false),
            f("what", "Ce qui se passe", "", true),
            f("why", "Causes", "", true),
            f("after", "Conséquences", "", true),
        ],
        CardKind::Mechanic => vec![
            f("action", "Action du joueur", "Ce qu'il fait concrètement", true),
            f("rule", "Règle", "Ce que le jeu répond", true),
            f("reward", "Récompense et risque", "", true),
            f("evolve", "Montée en difficulté", "Comment elle se renouvelle", true),
            f("link", "Lien avec l'histoire", "", true),
        ],
        CardKind::Lore => vec![
            f("what", "En bref", "Religion, magie, technologie, langue…", true),
            f("limit", "Limites", "Ce que ça ne permet pas", true),
            f("who", "Qui le sait ?", "", true),
        ],
    }
}

pub struct Structure {
    pub name: &'static str,
    pub about: &'static str,
    /// (acte, [(étape, conseil)])
    pub acts: &'static [(&'static str, &'static [(&'static str, &'static str)])],
}

pub const STRUCTURES: [Structure; 5] = [
    Structure {
        name: "Trois actes",
        about: "8 étapes, le classique",
        acts: &[
            ("Acte 1 : la mise en place", &[
                ("Situation de départ", "Montrer le quotidien et ce qui y manque."),
                ("Élément déclencheur", "Quelque chose arrive qu'on ne peut plus ignorer."),
                ("Premier tournant", "Le personnage s'engage. Il ne peut plus revenir en arrière."),
            ]),
            ("Acte 2 : l'affrontement", &[
                ("Épreuves", "Essais, échecs, nouvelles alliances."),
                ("Point médian", "Une révélation ou un retournement change l'enjeu."),
                ("Tout est perdu", "Le plan échoue. Le prix est réel."),
            ]),
            ("Acte 3 : le dénouement", &[
                ("Climax", "Le choix final, face au plus grand obstacle."),
                ("Nouvelle situation", "Un écho à la première scène montre ce qui a changé."),
            ]),
        ],
    },
    Structure {
        name: "Voyage du héros",
        about: "12 étapes, pour l'aventure",
        acts: &[
            ("Le départ", &[
                ("Le monde ordinaire", "La vie avant l'aventure."),
                ("L'appel", "Un problème ou une promesse surgit."),
                ("Le refus", "La peur, le devoir, le doute."),
                ("Le mentor", "Quelqu'un donne un conseil, un objet, une raison."),
                ("Le seuil", "On quitte le monde connu."),
            ]),
            ("L'initiation", &[
                ("Alliés et ennemis", "On découvre les règles du nouveau monde."),
                ("L'approche", "On se prépare au plus dangereux."),
                ("L'épreuve suprême", "Une mort, réelle ou symbolique."),
                ("La récompense", "Ce qui est gagné, et ce que ça coûte."),
            ]),
            ("Le retour", &[
                ("Le chemin du retour", "Les conséquences rattrapent le héros."),
                ("La résurrection", "Dernière épreuve : a-t-il vraiment changé ?"),
                ("Le retour avec l'élixir", "Ce qu'il rapporte aux siens."),
            ]),
        ],
    },
    Structure {
        name: "Quatre temps",
        about: "Kishōtenketsu, sans conflit obligatoire",
        acts: &[(
            "Récit",
            &[
                ("Introduction", "Présenter les personnages et le lieu."),
                ("Développement", "Approfondir, sans grand changement."),
                ("Retournement", "Un élément inattendu, venu d'ailleurs."),
                ("Conclusion", "Relier le retournement au reste."),
            ],
        )],
    },
    Structure {
        name: "Épisode",
        about: "Accroche, intrigues A et B, chute",
        acts: &[(
            "Épisode 1",
            &[
                ("Accroche", "Une scène forte avant le générique."),
                ("Intrigue A", "Le problème principal de l'épisode."),
                ("Intrigue B", "Une histoire plus intime, en contrepoint."),
                ("Complication", "Les deux intrigues se gênent."),
                ("Résolution", "Le problème de l'épisode se règle."),
                ("Chute", "Une question qui donne envie du suivant."),
            ],
        )],
    },
    Structure {
        name: "Progression de jeu",
        about: "Du tutoriel au boss final",
        acts: &[
            ("Début", &[
                ("Tutoriel", "Apprendre la première mécanique en jouant."),
                ("Premier défi", "Prouver qu'elle est comprise."),
            ]),
            ("Milieu", &[
                ("Nouvelle mécanique", "Elle change la façon d'utiliser la première."),
                ("Combinaison", "Les deux mécaniques ensemble."),
                ("Retournement", "L'histoire ou les règles basculent."),
            ]),
            ("Fin", &[
                ("Montée finale", "Tout ce qui a été appris, sous pression."),
                ("Boss final", "Un dernier test de toutes les mécaniques."),
                ("Après la fin", "Épilogue, secrets, envie de recommencer."),
            ]),
        ],
    },
];

pub fn suggested_structure(k: ProjectKind) -> usize {
    match k {
        ProjectKind::Series => 3,
        ProjectKind::Game => 4,
        _ => 0,
    }
}

pub fn apply_structure(p: &mut Project, s: &Structure) {
    for (title, scenes) in s.acts {
        p.acts.push(Act {
            id: new_id(),
            title: title.to_string(),
            scenes: scenes
                .iter()
                .map(|(t, h)| Scene { id: new_id(), title: t.to_string(), hint: h.to_string(), ..Default::default() })
                .collect(),
        });
    }
}

/// Une question pour débloquer l'écriture d'une fiche.
pub fn question(k: CardKind, n: u64) -> &'static str {
    let q: &[&str] = match k {
        CardKind::Character => &[
            "Que ferait ce personnage s'il trouvait un portefeuille plein ?",
            "Quel mensonge se raconte-t-il sur lui-même ?",
            "Qu'est-ce qui le fait rire malgré lui ?",
            "Quel objet garde-t-il toujours sur lui, et pourquoi ?",
            "À qui n'a-t-il jamais demandé pardon ?",
            "Que refuserait-il de faire, même pour sauver sa vie ?",
            "Comment entre-t-il dans une pièce pleine d'inconnus ?",
            "Qui serait-il devenu si l'histoire n'avait pas commencé ?",
        ],
        CardKind::Place => &[
            "Quel bruit entend-on ici quand tout le monde se tait ?",
            "Qui n'a pas le droit d'entrer ?",
            "Qu'est-ce qui a changé ici depuis dix ans ?",
            "Où s'y cacherait un enfant ?",
            "Qu'y trouve-t-on la nuit qu'on ne voit pas le jour ?",
        ],
        CardKind::Group => &[
            "Que faut-il faire pour y entrer ? Et pour en sortir ?",
            "Quel désaccord interne pourrait le faire éclater ?",
            "Que raconte-t-on de lui qui est faux ?",
        ],
        CardKind::Item => &[
            "Qui l'a fabriqué, et pour qui ?",
            "Que se passe-t-il si on le perd ?",
            "Quelle trace d'usure raconte son histoire ?",
        ],
        CardKind::Creature => &[
            "De quoi a-t-elle peur ?",
            "Que croit-on d'elle à tort ?",
            "Comment sait-on qu'elle est proche ?",
        ],
        CardKind::Event => &[
            "Qui en profite ?",
            "Quelle version officielle en donne-t-on ?",
            "Qui aurait pu l'empêcher ?",
        ],
        CardKind::Mechanic => &[
            "Est-ce amusant sans aucune récompense ?",
            "Quelle décision intéressante oblige-t-elle à prendre ?",
            "Comment un joueur pourrait-il en abuser ?",
        ],
        CardKind::Lore => &[
            "Qu'est-ce que ça change dans la vie de tous les jours ?",
            "Qui aurait intérêt à le cacher ?",
            "Quelle exception prouve la règle ?",
        ],
    };
    q[(n % q.len() as u64) as usize]
}
