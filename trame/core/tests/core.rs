use std::collections::BTreeMap;
use trame_core::ai::*;
use trame_core::board::*;
use trame_core::export::{self, Format};
use trame_core::sample::sample;
use trame_core::text::*;
use trame_core::*;

fn plain() -> Paint<'static> {
    Paint { css_vars: false, image: &|_| None }
}

#[test]
fn ids_are_unique_and_url_safe() {
    let ids: std::collections::HashSet<_> = (0..10_000).map(|_| new_id()).collect();
    assert_eq!(ids.len(), 10_000);
    assert!(ids.iter().all(|i| i.len() == 13 && i.bytes().all(|b| b.is_ascii_alphanumeric())));
}

#[test]
fn search_ignores_accents_and_ranks_titles_first() {
    let p = sample();
    let hits = search(&p, "PHARE");
    assert_eq!(hits[0].title, "Phare de Kermor");
    assert!(hits.len() > 3);
    assert_eq!(search(&p, "naufrage avel")[0].title, "Naufrage de l'Avel");
    assert_eq!(search(&p, "SCENE inconnue").len(), 0);
    assert!(search(&p, "  ").is_empty());
}

#[test]
fn citations_match_whole_words_only() {
    let t = fold("Élise, puis l'Épée de Jeanne. Marinette.");
    assert!(cites(&t, "elise"));
    assert!(cites(&t, "épée"));
    assert!(cites(&t, "Jeanne Le Goff"), "le prénom suffit");
    assert!(!cites(&t, "Marin"));
    assert!(!cites(&t, "Le Goff"), "un article ne suffit pas");
    assert!(!cites(&t, ""));
}

#[test]
fn scene_cards_come_from_text_and_manual_picks() {
    let p = sample();
    let s = &p.acts[0].scenes[0];
    let names: Vec<_> = p.scene_cards(s).iter().map(|c| p.card(c).unwrap().name.clone()).collect();
    assert!(names.contains(&"Jeanne Le Goff".to_string()));
    assert!(names.contains(&"Phare de Kermor".to_string()));
    assert!(!names.contains(&"Malo".to_string()));
}

#[test]
fn delete_then_restore_gives_back_the_same_project() {
    let p = sample();
    let ids = [&p.acts[0].id, &p.acts[0].scenes[1].id, &p.cards[1].id, &p.boards[0].id, &p.ideas[0].id];
    for id in ids {
        let mut q = p.clone();
        assert!(q.delete(id));
        assert_ne!(p, q);
        q.restore(0);
        assert_eq!(p, q);
    }
    assert!(!p.clone().delete("inconnu"));
}

#[test]
fn restoring_a_scene_whose_act_is_gone_keeps_it() {
    let mut p = sample();
    p.acts.truncate(1);
    let (act, scene) = (p.acts[0].id.clone(), p.acts[0].scenes[0].id.clone());
    p.delete(&scene);
    p.delete(&act);
    p.restore(0);
    assert!(p.scene(&scene).is_some());
}

#[test]
fn scenes_move_between_acts() {
    let mut p = sample();
    let s = p.acts[0].scenes[0].id.clone();
    let (a2, before) = (p.acts[1].id.clone(), p.acts[1].scenes[1].id.clone());
    p.move_scene(&s, &a2, Some(&before));
    assert_eq!(p.acts[1].scenes[1].id, s);
    p.move_scene(&s, &a2, None);
    assert_eq!(p.acts[1].scenes.last().unwrap().id, s);
    let same = p.clone();
    p.move_scene(&s, "inconnu", None);
    p.move_scene(&s, &a2, Some(&s));
    assert_eq!(p, same);
}

#[test]
fn backup_round_trips_with_a_new_id() {
    let mut p = sample();
    p.cards[0].image = Some("img".into());
    let images: BTreeMap<_, _> =
        [("img".to_string(), "data:image/png;base64,AA".to_string()), ("orphan".into(), "data:image/png;base64,BB".into())].into();
    let (mut q, imgs) = export::import(&export::render(&p, &images, Format::Backup)).unwrap();
    assert_ne!(p.id, q.id);
    assert_eq!(imgs.keys().collect::<Vec<_>>(), ["img"]);
    assert_eq!(q.origin, p.id);
    q.id = p.id.clone();
    q.origin.clear();
    assert_eq!(p, q);
    assert!(export::import("{}").is_err());
    assert!(export::import("pas du json").is_err());
}

#[test]
fn import_refuses_anything_but_encoded_images() {
    let mut p = sample();
    p.cards[0].image = Some("img".into());
    let bad: BTreeMap<_, _> = [("img".to_string(), "https://exemple.fr/pixel.png".to_string())].into();
    assert!(export::import(&export::render(&p, &bad, Format::Backup)).is_err());
}

#[test]
fn exports_contain_the_work_and_escape_it() {
    let mut p = sample();
    p.cards[0].name = "<script>alert(1)</script>".into();
    p.boards[0].edges[0].label = "\"><b>".into();
    let html = export::render(&p, &BTreeMap::new(), Format::Html);
    assert!(!html.contains("<script>") && !html.contains("\"><b>"));
    assert!(html.contains("Deux cent treize"));
    let md = export::render(&p, &BTreeMap::new(), Format::Markdown);
    assert!(md.contains("## Personnages") && md.contains("214 marches"));
    let fountain = export::render(&p, &BTreeMap::new(), Format::Fountain);
    assert!(fountain.starts_with("Title: Le phare") && fountain.contains("\nJEANNE\n"));
    let txt = export::render(&p, &BTreeMap::new(), Format::Text);
    assert!(txt.contains("Deux cent treize") && !txt.contains("Malo débarque"));
    assert_eq!(export::file_name(&p, Format::Text), "Le-phare-de-Kermor-exemple.txt");
}

#[test]
fn wrapping_keeps_every_letter() {
    let t = "Un anticonstitutionnellementtrèslong mot\net une autre ligne";
    let w = wrap(t, 100.0);
    assert!(w.iter().all(|l| l.chars().count() <= 12), "{w:?}");
    let strip = |s: &str| s.chars().filter(|c| !c.is_whitespace()).collect::<String>();
    assert_eq!(strip(&w.concat()), strip(t));
}

#[test]
fn hit_testing_finds_nodes_edges_and_nothing() {
    let p = sample();
    let mut b = Board::default();
    b.nodes = vec![new_node(Shape::Box, 0.0, 0.0, "A"), new_node(Shape::Box, 0.0, 300.0, "B")];
    let (a, z) = (b.nodes[0].id.clone(), b.nodes[1].id.clone());
    b.edges.push(Edge { id: "e".into(), from: a.clone(), to: z, label: String::new() });
    assert_eq!(hit(&b, 0.0, 0.0, 10.0), Some(Target::Node(a.clone())));
    assert_eq!(hit(&b, 6.0, 150.0, 10.0), Some(Target::Edge("e".into())));
    assert_eq!(hit(&b, 200.0, 150.0, 10.0), None);
    remove(&mut b, &Target::Node(a));
    assert!(b.edges.is_empty(), "une flèche sans départ disparaît");
    assert!(board_svg(&p, &b, &plain()).contains(">B<"));
}

#[test]
fn opposite_arrows_do_not_overlap() {
    let mut b = Board::default();
    b.nodes = vec![new_node(Shape::Box, 0.0, 0.0, "A"), new_node(Shape::Box, 0.0, 300.0, "B")];
    let (a, z) = (b.nodes[0].id.clone(), b.nodes[1].id.clone());
    b.edges = vec![
        Edge { id: "1".into(), from: a.clone(), to: z.clone(), label: String::new() },
        Edge { id: "2".into(), from: z, to: a, label: String::new() },
    ];
    let found: Vec<_> = [-18.0, 18.0].iter().map(|x| hit(&b, *x, 150.0, 6.0)).collect();
    assert!(found[0].is_some() && found[1].is_some() && found[0] != found[1], "{found:?}");
}

#[test]
fn eraser_removes_only_touched_strokes() {
    let line = |y: f64| Stroke { size: 4.0, pts: vec![[0.0, y, 0.5], [100.0, y, 0.5]], ..Default::default() };
    let mut b = Board { strokes: vec![line(0.0), line(50.0)], ..Default::default() };
    assert!(!erase(&mut b, 50.0, 25.0, 8.0));
    assert!(erase(&mut b, 50.0, 48.0, 8.0));
    assert_eq!(b.strokes, vec![line(0.0)]);
}

#[test]
fn simplify_keeps_corners_and_drops_the_rest() {
    let mut pts: Vec<[f64; 3]> = (0..=50).map(|i| [i as f64, 0.0, 0.5]).collect();
    pts.extend((1..=50).map(|i| [50.0, i as f64, 0.5]));
    assert_eq!(simplify(&pts, 0.5), vec![[0.0, 0.0, 0.5], [50.0, 0.0, 0.5], [50.0, 50.0, 0.5]]);
    assert_eq!(simplify(&[[1.0, 1.0, 0.5]], 0.5).len(), 1);
    assert!(simplify(&[], 0.5).is_empty());
}

#[test]
fn every_board_template_draws_and_relations_stay_in_sync() {
    let p = sample();
    for (t, _, _) in BOARD_TEMPLATES {
        let mut b = from_template(&p, t);
        let svg = board_svg(&p, &b, &plain());
        assert!(!svg.contains("NaN") && !svg.contains("inf"), "{t:?}");
        assert!(t != BoardTemplate::Relations || b.edges.len() == 4);
        let before = b.edges.len();
        assert_eq!(sync_relations(&p, &mut b), 0);
        assert_eq!(b.edges.len(), before);
    }
    // Un projet vide ne doit pas faire échouer la carte des relations.
    assert!(from_template(&Project::default(), BoardTemplate::Relations).nodes.is_empty());
}

#[test]
fn old_or_partial_files_still_open() {
    let p: Project = serde_json::from_str(r#"{"id":"x","title":"T","acts":[{"id":"a","scenes":[{"id":"s"}]}]}"#).unwrap();
    assert_eq!(p.scenes().count(), 1);
}

#[test]
fn gaps_follow_answers_and_choices() {
    let mut p = sample();
    let all = gaps(&p);
    let g = all.iter().find(|g| g.title == "Malo" && g.question.contains("veut")).expect("Malo ne veut encore rien");
    assert!(!all.iter().any(|g| g.title == "Jeanne Le Goff" && g.question.contains("veut")), "déjà rempli");
    answer(&mut p, &g.key, "Prouver sa valeur");
    let malo = p.cards.iter().find(|c| c.name == "Malo").unwrap();
    assert_eq!(malo.fields["want"], "Prouver sa valeur");
    assert!(!gaps(&p).iter().any(|x| x.key == g.key));
    let other = gaps(&p)[0].clone();
    p.gaps.insert(other.key.clone(), GapChoice::Mystery);
    assert_eq!(gaps(&p)[0].choice, Some(GapChoice::Mystery));
    answer(&mut p, &other.key, "Réponse");
    assert!(p.gaps.is_empty(), "répondre annule le choix");
    // Une clé inconnue (fiche supprimée entre-temps) ne fait rien.
    answer(&mut p, "f-inconnu-want", "x");
}

#[test]
fn brief_states_freedom_mysteries_and_request() {
    let mut p = sample();
    p.ask = "Un plan Blender du phare".into();
    p.rules = "Ne montre jamais Yann".into();
    p.freedom = Freedom::Faithful;
    p.cards[2].freedom = Some(Freedom::Free);
    let g = gaps(&p);
    p.gaps.insert(g[0].key.clone(), GapChoice::Mystery);
    p.gaps.insert(g[1].key.clone(), GapChoice::AiDecides);
    let b = brief(&p);
    for part in ["Un plan Blender du phare", "Ne montre jamais Yann", "Degré général : Fidèle", "Malo [Libre]", "Jeanne Le Goff → sœur de → Yann", "La montre arrêtée."] {
        assert!(b.contains(part), "manque : {part}");
    }
    assert!(b.contains(&format!("### Mystères voulus : n'y touche pas\n\n- {}", g[0].line())));
    assert!(b.contains(&format!("### À toi de décider\n\n- {}", g[1].line())));
    assert!(tokens(&b) > 500);
}

#[test]
fn proposals_are_marked_and_never_replace_text() {
    let mut p = sample();
    let id = p.cards[0].id.clone();
    p.cards[0].notes = "À moi".into();
    let mut x = Proposal { id: "1".into(), target: Some(id), title: "Montre".into(), text: "Elle repart".into(), ..Default::default() };
    accept(&mut p, &x);
    assert_eq!(p.cards[0].notes, "À moi\n\nProposé par l'IA (Montre) : Elle repart");
    x.target = Some("supprimé".into());
    accept(&mut p, &x);
    assert_eq!(p.ideas[0].text, "Proposé par l'IA (Montre) : Elle repart");
}

#[test]
fn a_project_from_0_1_still_opens() {
    let p = sample();
    let mut v = serde_json::to_value(&p).unwrap();
    for k in ["origin", "freedom", "ask", "rules", "gaps"] {
        assert!(v.as_object_mut().unwrap().remove(k).is_some());
    }
    v["cards"].as_array_mut().unwrap().iter_mut().for_each(|c| drop(c.as_object_mut().unwrap().remove("freedom")));
    for a in v["acts"].as_array_mut().unwrap() {
        a["scenes"].as_array_mut().unwrap().iter_mut().for_each(|s| drop(s.as_object_mut().unwrap().remove("freedom")));
    }
    assert_eq!(serde_json::from_value::<Project>(v).unwrap(), p);
}
