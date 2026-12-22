mod ai_view;
mod board_view;
mod card_view;
mod home;
mod kit;
mod project_view;
mod scene_view;
mod state;
mod store;

use kit::*;
use leptos::ev;
use leptos::prelude::*;
use state::*;
use wasm_bindgen::prelude::*;

fn main() {
    console_error_panic_hook::set_once();
    seed();
    mount_to_body(Root);
    if let Ok(Some(s)) = document().query_selector("#splash") {
        s.remove();
    }
}

fn seed() {
    let r = || (js_sys::Math::random() * u32::MAX as f64) as u64;
    trame_core::seed_ids(r() << 32 ^ r() ^ (js_sys::Date::now() as u64) << 11);
}

/// Garde l'app dans la partie visible quand le clavier s'ouvre.
fn follow_keyboard() {
    let Some(v) = window().visual_viewport() else { return };
    let vv = v.clone();
    let f = Closure::<dyn Fn()>::new(move || {
        if let Some(root) = document().document_element() {
            let root: web_sys::HtmlElement = root.unchecked_into();
            let _ = root.style().set_property("--vh", &format!("{}px", vv.height()));
        }
    });
    let _ = v.add_event_listener_with_callback("resize", f.as_ref().unchecked_ref());
    f.forget();
}

#[component]
fn Root() -> impl IntoView {
    let a = App::new();
    provide_context(a);
    provide_context(project_view::WorldFilter(RwSignal::new(None)));
    run(a.boot());
    follow_keyboard();

    let _ = window_event_listener(ev::popstate, move |_| a.popped());
    // Le téléphone peut fermer l'app dès qu'elle passe en arrière-plan.
    let _ = document().add_event_listener_with_callback(
        "visibilitychange",
        Closure::<dyn Fn()>::new(move || run(a.flush())).into_js_value().unchecked_ref(),
    );
    let _ = window_event_listener(ev::pagehide, move |_| run(a.flush()));

    // Ne change que si l'écran change vraiment, pas à chaque frappe.
    let loaded = Memo::new(move |_| a.with(|p| p.id.clone()));
    let color = Memo::new(move |_| a.with(|p| p.color.clone()).unwrap_or_default());
    let screen = move || {
        if !a.ready.get() {
            return view! { <main class="wait"></main> }.into_any();
        }
        match a.route.get() {
            Route::Home => view! { <home::Home /> }.into_any(),
            Route::Project(id, _) if loaded.get().as_ref() != Some(&id) => view! { <main class="wait"></main> }.into_any(),
            Route::Project(_, page) => match page {
                Page::Tab(t) => view! { <project_view::ProjectScreen tab=t /> }.into_any(),
                Page::Search => view! { <project_view::Search /> }.into_any(),
                Page::Gaps => view! { <ai_view::Gaps /> }.into_any(),
                Page::Ai => view! { <ai_view::AiScreen /> }.into_any(),
                Page::Trash => view! { <project_view::Trash /> }.into_any(),
                Page::Scene(id) => view! { <scene_view::SceneScreen id /> }.into_any(),
                Page::Card(id) => view! { <card_view::CardScreen id /> }.into_any(),
                Page::Board(id) => view! { <board_view::BoardScreen id /> }.into_any(),
            },
        }
    };
    view! {
        <div class="app" style=move || {
            let c = color.get();
            format!("--p:var(--{0});--on-p:var(--on-{0})", if c.is_empty() { "red" } else { &c })
        }>
            {screen}
            <ai_view::ImportChoice />
            <ToastBar />
        </div>
    }
}
