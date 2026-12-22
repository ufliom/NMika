//! Projet d'exemple, montré au premier lancement.

use crate::board::*;
use crate::model::*;

pub fn sample() -> Project {
    let mut p = Project {
        kind: ProjectKind::Film,
        title: "Le phare de Kermor (exemple)".into(),
        color: "red".into(),
        goal: 1500,
        ..Default::default()
    };
    for (k, v) in [
        ("pitch", "Une gardienne de phare reçoit chaque nuit, par radio, la voix d'un marin disparu quarante ans plus tôt. Pour le sauver, il faudrait éteindre le phare."),
        ("genre", "Fantastique"),
        ("theme", "Laisser partir ceux qu'on aime"),
        ("tone", "Lent, salé, inquiétant puis tendre"),
        ("format", "Court métrage de 20 min"),
        ("look", "Nuit bleue, une seule lampe rouge dans le cadre. Souffle de la radio presque tout le temps."),
        ("world", "Île de Kermor, novembre 1987. Le bateau de ravitaillement passe le jeudi."),
    ] {
        p.concept.insert(k.into(), v.into());
    }

    let mut card = |kind, name: &str, fields: &[(&str, &str)], tags: &[&str]| {
        let id = p.add_card(kind, name);
        let c = p.card_mut(&id).unwrap();
        c.fields = fields.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect();
        c.tags = tags.iter().map(|t| t.to_string()).collect();
        id
    };
    let jeanne = card(
        CardKind::Character,
        "Jeanne Le Goff",
        &[
            ("role", "Héroïne"),
            ("age", "58 ans, dernière gardienne du phare"),
            ("look", "Grande, ciré trop large, une montre d'homme arrêtée à 3 h 12"),
            ("want", "Que le phare ne soit jamais automatisé"),
            ("need", "Accepter la mort de son frère"),
            ("secret", "C'est elle qui était de garde la nuit du naufrage"),
        ],
        &["phare"],
    );
    let yann = card(
        CardKind::Character,
        "Yann",
        &[
            ("role", "La voix à la radio"),
            ("age", "22 ans, marin sur l'Avel"),
            ("voice", "Plaisante quand il a peur. Dit « ma grande »."),
        ],
        &["1947"],
    );
    let malo = card(
        CardKind::Character,
        "Malo",
        &[
            ("role", "Allié encombrant"),
            ("age", "26 ans, technicien venu automatiser le phare"),
            ("flaw", "Ne sait pas se taire"),
        ],
        &["continent"],
    );
    let phare = card(
        CardKind::Place,
        "Phare de Kermor",
        &[
            ("where", "Pointe ouest de l'île"),
            ("look", "214 marches, odeur de gasoil et de sel, vitres qui chantent par vent d'ouest"),
            ("danger", "La lanterne ne doit jamais s'éteindre"),
        ],
        &["phare"],
    );
    let radio = card(
        CardKind::Item,
        "Radio à lampes",
        &[
            ("power", "Capte une fréquence qui n'existe plus"),
            ("cost", "Chaque appel fait baisser la lumière du phare"),
        ],
        &["phare", "1947"],
    );
    card(CardKind::Event, "Naufrage de l'Avel", &[("when", "3 novembre 1947"), ("what", "Le phare reste noir onze minutes. Neuf marins disparaissent.")], &["1947"]);
    card(CardKind::Event, "Arrivée de Malo", &[("when", "Jeudi 5 novembre 1987"), ("what", "Il apporte l'ordre d'automatisation.")], &[]);
    card(CardKind::Event, "Dernier appel", &[("when", "Nuit du 8 novembre 1987"), ("what", "Jeanne doit choisir.")], &[]);

    for (from, to, label) in
        [(&jeanne, &yann, "sœur de"), (&malo, &jeanne, "admire"), (&jeanne, &phare, "garde"), (&yann, &radio, "parle par")]
    {
        p.card_mut(from).unwrap().links.push(Link { to: to.clone(), label: label.into() });
    }

    let scene = |title: &str, summary: &str, body: &str, status| Scene {
        id: new_id(),
        title: title.into(),
        summary: summary.into(),
        body: body.into(),
        status,
        ..Default::default()
    };
    p.acts = vec![
        Act {
            id: new_id(),
            title: "Acte 1".into(),
            scenes: vec![
                scene(
                    "La ronde",
                    "Jeanne monte allumer la lanterne. On comprend qu'elle parle seule depuis longtemps.",
                    "INT. PHARE DE KERMOR, ESCALIER - NUIT\n\nDes pas lents sur la pierre. JEANNE monte, une main au mur. Elle compte à voix basse.\n\nJEANNE\nDeux cent douze. Deux cent treize.\n\nElle s'arrête avant la dernière marche. En bas, dans la cuisine, la radio éteinte grésille.",
                    Status::Done,
                ),
                scene("La voix", "La radio s'allume seule. Yann demande la météo du 3 novembre 1947.", "INT. CUISINE DU PHARE - NUIT\n\nYANN (À LA RADIO)\nKermor, Kermor, ici l'Avel. On ne voit plus votre feu.", Status::Draft),
                scene("Le bateau du jeudi", "Malo débarque avec l'ordre d'automatisation.", "", Status::Idea),
            ],
        },
        Act {
            id: new_id(),
            title: "Acte 2".into(),
            scenes: vec![
                scene("Onze minutes", "Malo trouve le registre de 1947. Une page manque.", "", Status::Idea),
                scene("La lumière baisse", "Plus Yann parle, plus le phare faiblit. Un chalutier est en route.", "", Status::Idea),
            ],
        },
        Act { id: new_id(), title: "Acte 3".into(), scenes: vec![scene("Dernier appel", "Jeanne dit à Yann la vérité, puis raccroche.", "", Status::Idea)] },
    ];
    p.ideas = vec![
        Idea { id: new_id(), text: "Et si la montre de Jeanne repartait à la dernière image ?".into() },
        Idea { id: new_id(), text: "Son : le vent s'arrête chaque fois que Yann parle.".into() },
    ];

    let mut map = from_template(&p, BoardTemplate::Relations);
    map.title = "Qui est lié à qui".into();
    let mut story = from_template(&p, BoardTemplate::Storyboard);
    story.title = "Ouverture".into();
    story.nodes.truncate(4);
    for (n, t) in story.nodes.iter_mut().zip([
        "Plan large. Le phare balaie la mer.",
        "L'escalier, vu d'en haut.",
        "La montre arrêtée.",
        "La radio grésille, éteinte.",
    ]) {
        n.text = t.into();
    }
    sketch(&mut story);
    p.boards = vec![map, story];
    p
}

/// Petits croquis dans les quatre cadres du storyboard.
fn sketch(b: &mut Board) {
    let origins: Vec<(f64, f64)> = b.nodes.iter().map(|n| (n.x, n.y)).collect();
    let mut draw = |frame: usize, color: &str, size: f64, marker: bool, pts: &[(f64, f64)]| {
        let (ox, oy) = origins[frame];
        let pts = pts.iter().map(|(x, y)| [ox + x, oy + y, 0.5]).collect();
        b.strokes.push(Stroke { color: color.into(), size, marker, pts });
    };
    draw(0, "yellow", 22.0, true, &[(178.0, 40.0), (100.0, 52.0), (18.0, 74.0)]);
    draw(0, "blue", 18.0, true, &[(10.0, 122.0), (80.0, 116.0), (150.0, 124.0), (244.0, 118.0)]);
    draw(0, "ink", 3.0, false, &[(166.0, 112.0), (168.0, 80.0), (172.0, 50.0)]);
    draw(0, "ink", 3.0, false, &[(196.0, 112.0), (193.0, 80.0), (190.0, 50.0)]);
    draw(0, "ink", 3.0, false, &[(166.0, 50.0), (181.0, 48.0), (196.0, 50.0)]);
    draw(0, "red", 9.0, false, &[(178.0, 40.0), (185.0, 40.0)]);
    draw(0, "ink", 3.0, false, &[(140.0, 114.0), (164.0, 108.0), (200.0, 109.0), (226.0, 116.0)]);
    let spiral: Vec<(f64, f64)> = (0..70)
        .map(|i| {
            let a = i as f64 * 0.32;
            let r = 8.0 + i as f64 * 0.8;
            (128.0 + a.cos() * r * 1.4, 72.0 + a.sin() * r)
        })
        .collect();
    draw(1, "ink", 3.0, false, &spiral);
    draw(1, "red", 8.0, false, &[(171.0, 88.0), (174.0, 91.0)]);
    let circle: Vec<(f64, f64)> =
        (0..=24).map(|i| i as f64 / 24.0 * std::f64::consts::TAU).map(|a| (128.0 + a.cos() * 42.0, 72.0 + a.sin() * 42.0)).collect();
    draw(2, "ink", 4.0, false, &circle);
    draw(2, "ink", 4.0, false, &[(128.0, 72.0), (152.0, 74.0)]);
    draw(2, "red", 3.0, false, &[(128.0, 72.0), (138.0, 42.0)]);
    draw(2, "grey", 24.0, true, &[(128.0, 6.0), (128.0, 28.0)]);
    draw(2, "grey", 24.0, true, &[(128.0, 116.0), (128.0, 138.0)]);
    draw(3, "ink", 3.0, false, &[(62.0, 44.0), (194.0, 42.0)]);
    draw(3, "ink", 3.0, false, &[(194.0, 42.0), (196.0, 112.0)]);
    draw(3, "ink", 3.0, false, &[(196.0, 112.0), (60.0, 114.0)]);
    draw(3, "ink", 3.0, false, &[(60.0, 114.0), (62.0, 44.0)]);
    for y in [60.0, 72.0, 84.0, 96.0] {
        draw(3, "grey", 3.0, false, &[(74.0, y), (128.0, y)]);
    }
    draw(3, "red", 12.0, false, &[(164.0, 74.0), (165.0, 74.0)]);
    draw(3, "blue", 2.5, false, &[(206.0, 60.0), (214.0, 78.0), (206.0, 96.0)]);
    draw(3, "blue", 2.5, false, &[(218.0, 50.0), (230.0, 78.0), (218.0, 106.0)]);
}
