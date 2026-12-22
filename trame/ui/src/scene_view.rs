use crate::kit::*;
use crate::state::*;
use leptos::html::Textarea;
use leptos::prelude::*;
use trame_core::template::*;
use trame_core::text::count_words;
use trame_core::*;
use wasm_bindgen::JsCast;

/// Insère au curseur en gardant l'annulation du clavier.
fn insert(area: NodeRef<Textarea>, sel: Option<(u32, u32)>, text: &str) {
    let Some(el) = area.get_untracked() else { return };
    let _ = el.focus();
    if let Some((s, e)) = sel {
        let _ = el.set_selection_range(s, e);
    }
    let doc: web_sys::HtmlDocument = document().unchecked_into();
    let _ = doc.exec_command_with_show_ui_and_value("insertText", false, text);
}

#[component]
pub fn SceneScreen(id: Id) -> impl IntoView {
    let a = app();
    let Some((scene, kind)) = a.peek(|p| p.scene(&id).cloned().map(|s| (s, p.kind))).flatten() else {
        return view! { <Gone /> }.into_any();
    };
    let id = StoredValue::new(id);
    let area = NodeRef::<Textarea>::new();
    let sel = StoredValue::new(None::<(u32, u32)>);
    let (picking, menu) = (RwSignal::new(false), RwSignal::new(false));
    let w = words(kind);
    let get = move |f: fn(&Scene) -> usize| a.with(|p| p.scene(&id.get_value()).map(f)).flatten().unwrap_or(0);
    let count = Memo::new(move |_| get(|s| count_words(&s.body)));
    let status = Memo::new(move |_| get(|s| s.status as usize));
    let set = move |f: &dyn Fn(&mut Scene)| {
        a.edit(|p| if let Some(s) = p.scene_mut(&id.get_value()) { f(s) });
    };
    let cited = Memo::new(move |_| {
        a.with(|p| {
            let s = p.scene(&id.get_value())?;
            let ids = p.scene_cards(s);
            Some(ids.iter().filter_map(|c| p.card(c)).map(|c| (c.id.clone(), c.name.clone(), card_color(c.kind))).collect::<Vec<_>>())
        })
        .flatten()
        .unwrap_or_default()
    });
    let around = Memo::new(move |_| a.with(|p| p.neighbours(&id.get_value())).unwrap_or_default());
    let step = move |to: Option<Id>| if let (Some(to), Some(pid)) = (to, a.peek(|p| p.id.clone())) {
        a.swap(Route::Project(pid, Page::Scene(to)));
    };
    let screenplay = is_screenplay(kind);
    // `pointerdown` annulé : le texte garde le curseur et le clavier reste ouvert.
    let key = move |label: &'static str, text: &'static str| view! {
        <button on:pointerdown=|e| e.prevent_default() on:click=move |_| insert(area, None, text)>{label}</button>
    };
    let hint = if scene.hint.is_empty() { "Ce qui se passe, en une ou deux phrases".into() } else { scene.hint.clone() };
    view! {
        <header class="bar">
            <button class="ico" aria-label="Retour" on:click=move |_| a.back()>{icon("back")}</button>
            <button class="status" on:click=move |_| set(&|s| s.status = STATUSES[(s.status as usize + 1) % 4])
                aria-label="Changer l'avancement">
                {move || { let s = STATUSES[status.get()]; view! { <em class=format!("st{}", s as u8)>{status_words(s)}</em> } }}
            </button>
            <span class="count">{move || plural(count.get(), "mot", "mots")}</span>
            <button class="ico" aria-label="Précédent" disabled=move || around.get().0.is_none() on:click=move |_| step(around.get().0)>{icon("back")}</button>
            <button class="ico" aria-label="Suivant" disabled=move || around.get().1.is_none() on:click=move |_| step(around.get().1)>{icon("next")}</button>
            <button class="ico" aria-label="Options" on:click=move |_| menu.set(true)>{icon("more")}</button>
        </header>
        <main class="write">
            <textarea id="scene-title" class="title" rows="1" placeholder=format!("Titre : {}", w.scene.to_lowercase()) aria-label="Titre" prop:value=scene.title.clone()
                on:input=move |e| { let v = event_target_value(&e).replace('\n', " "); set(&|s| s.title = v.clone()) }></textarea>
            <textarea id="scene-summary" class="summary" rows="1" placeholder=hint aria-label="Résumé" prop:value=scene.summary.clone()
                on:input=move |e| { let v = event_target_value(&e); set(&|s| s.summary = v.clone()) }></textarea>
            <div class="chips strip small">
                {move || cited.get().into_iter().map(|(id, name, color)| view! {
                    <button class="chip" on:click=move |_| a.page(Page::Card(id.clone()))><i style=format!("background:var(--{color})")></i>{named(&name)}</button>
                }).collect_view()}
            </div>
            <textarea id="scene-body" node_ref=area class="text" class:script=screenplay aria-label="Texte" prop:value=scene.body.clone()
                placeholder=if screenplay { "INT. LIEU - JOUR" } else { "Écrivez ici" }
                on:input=move |e| { let v = event_target_value(&e); set(&|s| s.body = v.clone()) }></textarea>
        </main>
        <div class="keys" role="toolbar" aria-label="Insérer">
            <button on:pointerdown=|e| e.prevent_default() on:click=move |_| {
                sel.set_value(area.get_untracked().and_then(|t| Some((t.selection_start().ok()??, t.selection_end().ok()??))));
                picking.set(true);
            }>{icon("at")}"Fiche"</button>
            {if screenplay {
                view! { {key("INT.", "INT. ")}{key("EXT.", "EXT. ")}{key("JOUR", " - JOUR\n\n")}{key("NUIT", " - NUIT\n\n")}{key("(jeu)", "()")}{key("CUT", "CUT TO:\n\n")} }.into_any()
            } else {
                view! { {key("—", "— ")}{key("« »", "«\u{a0}\u{a0}»")}{key("…", "…")}{key("* * *", "\n\n* * *\n\n")} }.into_any()
            }}
        </div>
        <Sheet open=picking title="Insérer une fiche">
            <CardPicker on=move |c: Id| {
                let name = a.peek(|p| p.card(&c).map(|c| c.name.clone())).flatten().unwrap_or_default();
                picking.set(false);
                let name = if screenplay { name.to_uppercase() } else { name };
                insert(area, sel.get_value(), &name);
            } />
        </Sheet>
        <Sheet open=menu title=w.scene>
            <div class="chips">
                {STATUSES.map(|s| view! {
                    <button class="chip" aria-pressed=move || (status.get() == s as usize).to_string() on:click=move |_| set(&|x| x.status = s)>{status_words(s)}</button>
                }).collect_view()}
            </div>
            <h3>"Liberté laissée à l'IA"</h3>
            <crate::ai_view::FreedomRow inherit=true value=Signal::derive(move || a.with(|p| p.scene(&id.get_value()).and_then(|x| x.freedom)).flatten()) on=move |f| set(&|x| x.freedom = f) />
            <div class="rows">
                <button class="row danger" on:click=move |_| { a.back(); a.delete(&id.get_value()); }>{icon("trash")}<span><b>"Mettre à la corbeille"</b></span></button>
            </div>
        </Sheet>
    }
    .into_any()
}

#[component]
pub fn Gone() -> impl IntoView {
    let a = app();
    view! {
        <header class="bar"><button class="ico" aria-label="Retour" on:click=move |_| a.back()>{icon("back")}</button><h1>"Introuvable"</h1></header>
        <main class="pad"><p class="note">"Cet élément a été supprimé. Il est peut-être dans la corbeille du projet."</p></main>
    }
}
