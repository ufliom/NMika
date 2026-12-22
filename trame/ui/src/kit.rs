//! Petites pièces d'interface partagées par les écrans.

use crate::state::*;
use leptos::ev;
use leptos::prelude::*;
use leptos::task::spawn_local;
use trame_core::board::{self, Paint};
use trame_core::template;
use trame_core::text::fold;
use trame_core::*;
use wasm_bindgen::JsCast;

pub fn icon(name: &str) -> impl IntoView + use<> {
    let d = match name {
        "back" => "M15 5l-7 7 7 7",
        "plus" => "M12 5v14M5 12h14",
        "more" => "M5 12h.01M12 12h.01M19 12h.01",
        "search" => "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5",
        "close" => "M6 6l12 12M18 6L6 18",
        "concept" => "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.3 1 2.200h5.200c0-.9.4-1.7 1-2.200A6 6 0 0 0 12 3z",
        "story" => "M5 4h9l5 5v11H5zM14 4v5h5M8.5 13h7M8.5 16.500h5",
        "world" => "M12 3.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.500c.6-4 3.7-6 7.5-6s6.9 2 7.5 6",
        "boards" => "M4 4h7v6H4zM13 14h7v6h-7zM7.5 10v7H13",
        "grip" => "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
        "hand" => "M12 3v18M3 12h18M12 3l-2.5 2.500M12 3l2.5 2.500M12 21l-2.5-2.500M12 21l2.5-2.500M3 12l2.5-2.500M3 12l2.5 2.500M21 12l-2.5-2.500M21 12l-2.5 2.5",
        "pen" => "M4 20l1-4.500L16 4.500l3.5 3.500L8.5 19zM13.5 7l3.5 3.5",
        "marker" => "M8 14l7.5-9.5 4 3.200L12 17zM8 14l-1.5 4.500L12 17M4 21h9",
        "eraser" => "M8.5 19.500l-5-5L13 5l6.5 6.5-8 8zM8.5 9.500l6.5 6.500M11 19.500h9",
        "arrow" => "M5 19L18 6M9 6h9v9",
        "undo" => "M9 7L4.5 11.5 9 16M5 11.500h9a5 5 0 0 1 0 10h-2",
        "redo" => "M15 7l4.5 4.500L15 16M19 11.500h-9a5 5 0 0 0 0 10h2",
        "trash" => "M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13",
        "image" => "M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.500L20 17M15.5 9h.01",
        "next" => "M9 5l7 7-7 7",
        "at" => "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM16 8v5.500a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1",
        "fit" => "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
        "text" => "M5 6V5h14v1M12 5v14M9.5 19h5",
        "copy" => "M8 8h12v12H8zM4 16V4h12",
        _ => "",
    };
    view! {
        <svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d=d></path>
        </svg>
    }
}

/// Panneau qui monte du bas de l'écran.
#[component]
pub fn Sheet(open: RwSignal<bool>, #[prop(into)] title: String, children: ChildrenFn) -> impl IntoView {
    let title = StoredValue::new(title);
    let children = StoredValue::new(children);
    // Un changement d'écran ferme le panneau.
    let route = app().route;
    Effect::new(move |prev: Option<Route>| {
        let r = route.get();
        if prev.is_some_and(|p| p != r) {
            open.set(false);
        }
        r
    });
    let esc = window_event_listener(ev::keydown, move |e| {
        if e.key() == "Escape" {
            open.set(false);
        }
    });
    on_cleanup(move || esc.remove());
    view! {
        <Show when=move || open.get()>
            <div class="veil" on:click=move |_| open.set(false)></div>
            <section class="sheet" role="dialog" aria-modal="true" aria-label=title.get_value()>
                <header>
                    <h2>{title.get_value()}</h2>
                    <button class="ico" aria-label="Fermer" on:click=move |_| open.set(false)>{icon("close")}</button>
                </header>
                <div class="body">{children.with_value(|c| c())}</div>
            </section>
        </Show>
    }
}

/// Champ de texte. La valeur initiale est lue une fois : la frappe ne recrée pas le champ.
#[component]
pub fn Field(
    #[prop(into)] id: String,
    #[prop(into)] label: String,
    #[prop(into, optional)] hint: String,
    value: String,
    #[prop(default = true)] long: bool,
    #[prop(into)] on: Callback<String>,
) -> impl IntoView {
    let field = if long {
        view! {
            <textarea id=id.clone() rows="1" placeholder=hint prop:value=value on:input=move |e| on.run(event_target_value(&e))></textarea>
        }
        .into_any()
    } else {
        view! {
            <input id=id.clone() type="text" autocomplete="off" placeholder=hint prop:value=value on:input=move |e| on.run(event_target_value(&e)) />
        }
        .into_any()
    };
    view! { <div class="field"><label for=id>{label}</label>{field}</div> }
}

/// Bouton qui ouvre le sélecteur de fichiers du téléphone.
#[component]
pub fn FileButton(
    accept: &'static str,
    #[prop(into, optional)] class: String,
    #[prop(into)] on: Callback<web_sys::File>,
    children: Children,
) -> impl IntoView {
    view! {
        <label class=format!("file {class}")>
            <input type="file" accept=accept on:change=move |e| {
                let input: web_sys::HtmlInputElement = event_target(&e);
                if let Some(f) = input.files().and_then(|f| f.get(0)) {
                    on.run(f);
                }
                input.set_value("");
            } />
            {children()}
        </label>
    }
}

/// Portrait d'une fiche, ou son initiale sur la couleur du type.
pub fn portrait(kind: CardKind, name: String, image: Option<Id>) -> impl IntoView {
    let a = app();
    let color = format!("--c:var(--{})", template::card_color(kind));
    move || {
        let src = image.as_ref().and_then(|i| a.urls.with(|u| u.get(i).cloned()));
        match src {
            Some(s) => view! { <img class="por" alt="" src=s /> }.into_any(),
            None => {
                let l: String = name.trim().chars().next().unwrap_or('?').to_uppercase().collect();
                view! { <span class="por" style=color.clone() aria-hidden="true">{l}</span> }.into_any()
            }
        }
    }
}

/// Choix d'une fiche, avec filtre et création rapide.
#[component]
pub fn CardPicker(#[prop(into)] on: Callback<Id>, #[prop(optional)] skip: Option<Id>) -> impl IntoView {
    let a = app();
    let q = RwSignal::new(String::new());
    let list = move || {
        let f = fold(&q.get());
        a.with(|p| {
            p.cards
                .iter()
                .filter(|c| Some(&c.id) != skip.as_ref() && fold(&c.name).contains(f.trim()))
                .map(|c| (c.id.clone(), c.kind, c.name.clone(), c.image.clone()))
                .collect::<Vec<_>>()
        })
        .unwrap_or_default()
    };
    let create = move |_| {
        let name = q.get_untracked().trim().to_string();
        if let Some(id) = a.edit(|p| p.add_card(CardKind::Character, &name)) {
            on.run(id);
        }
    };
    view! {
        <input id="pick" type="search" placeholder="Chercher ou créer une fiche" autocomplete="off" aria-label="Chercher ou créer une fiche"
            on:input=move |e| q.set(event_target_value(&e)) />
        <div class="rows">
            {move || list().into_iter().map(|(id, kind, name, image)| view! {
                <button class="row" on:click=move |_| on.run(id.clone())>
                    {portrait(kind, name.clone(), image)}
                    <span><b>{named(&name)}</b><small>{template::card_words(kind).0}</small></span>
                </button>
            }).collect_view()}
            <Show when=move || !q.with(|q| q.trim().is_empty())>
                <button class="row add" on:click=create>{icon("plus")}<span>"Créer le personnage « "{move || q.get()}" »"</span></button>
            </Show>
        </div>
    }
}

pub fn named(s: &str) -> String {
    if s.trim().is_empty() {
        "Sans nom".into()
    } else {
        s.to_string()
    }
}

pub fn plural(n: usize, one: &str, many: &str) -> String {
    format!("{n} {}", if n < 2 { one } else { many })
}

pub fn board_thumb(p: &Project, b: &Board, urls: &std::collections::BTreeMap<Id, String>) -> String {
    let find = |id: &str| urls.get(id).cloned();
    board::board_svg(p, b, &Paint { css_vars: true, image: &find })
}

pub fn status_words(s: Status) -> &'static str {
    match s {
        Status::Idea => "Idée",
        Status::Draft => "Brouillon",
        Status::Review => "À relire",
        Status::Done => "Fini",
    }
}

pub const STATUSES: [Status; 4] = [Status::Idea, Status::Draft, Status::Review, Status::Done];

#[component]
pub fn ToastBar() -> impl IntoView {
    let a = app();
    view! {
        <div class="toast" role="status" class:on=move || a.toast.with(Option::is_some)>
            {move || a.toast.get().map(|t| view! {
                <span>{t.text}</span>
                {t.undo.then(|| view! { <button on:click=move |_| a.undo_delete()>"Annuler"</button> })}
            })}
        </div>
    }
}

// --- Réordonner au doigt ---------------------------------------------------

/// Élément en cours de déplacement et endroit visé (groupe, élément qui suivra).
#[derive(Clone, PartialEq)]
pub struct Drag {
    pub id: Id,
    pub over: Option<(Id, Option<Id>)>,
}

/// Liste réordonnable : les lignes portent `data-row`, les groupes `data-group`.
#[component]
pub fn SortArea(
    drag: RwSignal<Option<Drag>>,
    /// (élément, groupe visé, élément qui suivra)
    #[prop(into)]
    on: Callback<(Id, Id, Option<Id>)>,
    children: Children,
) -> impl IntoView {
    let moved = move |e: ev::PointerEvent| {
        if drag.with_untracked(Option::is_none) {
            return;
        }
        let (x, y) = (e.client_x() as f32, e.client_y() as f32);
        if let Some(s) = document().query_selector("main").ok().flatten() {
            let r = s.get_bounding_client_rect();
            let y = y as f64;
            let step = if y < r.top() + 70.0 { -14.0 } else if y > r.bottom() - 70.0 { 14.0 } else { 0.0 };
            if step != 0.0 {
                s.set_scroll_top(s.scroll_top() + step as i32);
            }
        }
        let Some(el) = document().element_from_point(x, y) else { return };
        let Some(group) = el.closest("[data-group]").ok().flatten() else { return };
        let g = group.get_attribute("data-group").unwrap_or_default();
        let row = el.closest("[data-row]").ok().flatten();
        let before = match row {
            Some(r) => {
                let b = r.get_bounding_client_rect();
                if (y as f64) < b.top() + b.height() / 2.0 {
                    r.get_attribute("data-row")
                } else {
                    r.next_element_sibling().and_then(|n| n.get_attribute("data-row"))
                }
            }
            // Au-dessus du titre d'un groupe : première place.
            None => group.query_selector("[data-row]").ok().flatten().and_then(|r| r.get_attribute("data-row")),
        };
        let over = Some((g, before));
        if drag.with_untracked(|d| d.as_ref().is_some_and(|d| d.over != over)) {
            drag.update(|d| d.as_mut().unwrap().over = over);
        }
    };
    let drop = move |_| {
        if let Some(Drag { id, over: Some((g, before)) }) = drag.get_untracked() {
            on.run((id, g, before));
        }
        drag.set(None);
    };
    view! {
        <div on:pointermove=moved on:pointerup=drop on:pointercancel=move |_| drag.set(None)>{children()}</div>
    }
}

#[component]
pub fn Grip(id: Id, drag: RwSignal<Option<Drag>>) -> impl IntoView {
    view! {
        <span class="grip" title="Déplacer" on:click=|e| e.stop_propagation() on:pointerdown=move |e: ev::PointerEvent| {
            e.prevent_default();
            let el: web_sys::Element = e.current_target().unwrap().unchecked_into();
            let _ = el.set_pointer_capture(e.pointer_id());
            drag.set(Some(Drag { id: id.clone(), over: None }));
        }>{icon("grip")}</span>
    }
}

pub fn run<F: std::future::Future<Output = ()> + 'static>(f: F) {
    spawn_local(f);
}
