use crate::kit::*;
use crate::state::*;
use leptos::prelude::*;
use std::collections::BTreeMap;
use trame_core::board::weave;
use trame_core::template::*;
use trame_core::*;

pub const COVERS: [(&str, &str); 8] = [
    ("red", "Rouge"),
    ("orange", "Orange"),
    ("yellow", "Jaune"),
    ("green", "Vert"),
    ("teal", "Canard"),
    ("blue", "Bleu"),
    ("purple", "Violet"),
    ("grey", "Gris"),
];

#[component]
pub fn ColorRow(value: Signal<String>, #[prop(into)] on: Callback<String>) -> impl IntoView {
    view! {
        <div class="colors" role="group" aria-label="Couleur">
            {COVERS.iter().map(|(k, name)| view! {
                <button style=format!("background:var(--{k})") aria-label=*name aria-pressed=move || (value.get() == *k).to_string()
                    on:click=move |_| on.run(k.to_string())></button>
            }).collect_view()}
        </div>
    }
}

fn ago(t: f64) -> String {
    let days = ((js_sys::Date::now() - t) / 86_400_000.0).floor() as i64;
    match days {
        ..=0 => "aujourd'hui".into(),
        1 => "hier".into(),
        2..=30 => format!("il y a {days} jours"),
        _ => format!("il y a {} mois", days / 30),
    }
}

#[component]
pub fn Home() -> impl IntoView {
    let a = app();
    let creating = RwSignal::new(false);
    view! {
        <main class="home">
            <header class="brand">
                <h1>"Trame"</h1>
                <FileButton accept=".json,application/json" class="btn quiet" on=move |f| run(a.import(f))>"Importer"</FileButton>
            </header>
            <div class="covers">
                <For each=move || a.metas.get() key=|m| (m.id.clone(), m.updated as u64) children=move |m| {
                    let id = m.id.clone();
                    let kind = words(m.kind).kind;
                    view! {
                        <button class="cover" style=format!("--p:var(--{0});--on-p:var(--on-{0})", m.color)
                            on:click=move |_| a.go(Route::Project(id.clone(), Page::Tab(Tab::Concept)))>
                            <span class="cloth" inner_html=weave(&m.id, 36, 20)></span>
                            <b>{named(&m.title)}</b>
                            <span>{format!("{kind}, modifié {}", ago(m.updated))}</span>
                            <span>{format!("{}, {}, {}", plural(m.words, "mot", "mots"), plural(m.cards, "fiche", "fiches"), plural(m.boards, "planche", "planches"))}</span>
                        </button>
                    }
                } />
            </div>
            <Show when=move || a.metas.with(Vec::is_empty)>
                <p class="empty">"Aucun projet pour l'instant. Créez le premier, ou importez une sauvegarde."</p>
            </Show>
        </main>
        <footer class="dock"><button class="btn" on:click=move |_| creating.set(true)>{icon("plus")}"Nouveau projet"</button></footer>
        <Sheet open=creating title="Nouveau projet"><NewProject /></Sheet>
    }
}

#[component]
fn NewProject() -> impl IntoView {
    let a = app();
    let title = RwSignal::new(String::new());
    let kind = RwSignal::new(ProjectKind::Novel);
    let color = RwSignal::new("teal".to_string());
    let structure = RwSignal::new(Some(suggested_structure(ProjectKind::Novel)));
    let create = move |_| {
        let mut p =
            Project { title: title.get().trim().into(), kind: kind.get(), color: color.get(), ..Default::default() };
        if let Some(i) = structure.get() {
            apply_structure(&mut p, &STRUCTURES[i]);
        }
        run(async move {
            let id = a.add_project(p, BTreeMap::new()).await;
            a.go(Route::Project(id, Page::Tab(Tab::Concept)));
        });
    };
    view! {
        <Field id="new-title" label="Titre" hint="Même provisoire" long=false value=String::new() on=move |v| title.set(v) />
        <h3>"C'est…"</h3>
        <div class="chips">
            {PROJECT_KINDS.map(|k| view! {
                <button class="chip" aria-pressed=move || (kind.get() == k).to_string() on:click=move |_| {
                    kind.set(k);
                    structure.set((k != ProjectKind::Free).then(|| suggested_structure(k)));
                }>{words(k).kind}</button>
            }).collect_view()}
        </div>
        <h3>"Structure de départ"</h3>
        <StructureList chosen=structure />
        <h3>"Couleur"</h3>
        <ColorRow value=color.into() on=move |c| color.set(c) />
        <button class="btn wide" on:click=create>"Créer le projet"</button>
    }
}

#[component]
pub fn StructureList(chosen: RwSignal<Option<usize>>) -> impl IntoView {
    view! {
        <div class="choices">
            {STRUCTURES.iter().enumerate().map(|(i, s)| view! {
                <button aria-pressed=move || (chosen.get() == Some(i)).to_string() on:click=move |_| chosen.set(Some(i))>
                    <b>{s.name}</b><small>{s.about}</small>
                </button>
            }).collect_view()}
            <button aria-pressed=move || chosen.get().is_none().to_string() on:click=move |_| chosen.set(None)>
                <b>"Aucune"</b><small>"Partir d'une page vide"</small>
            </button>
        </div>
    }
}
