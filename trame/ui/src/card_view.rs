use crate::kit::*;
use crate::scene_view::Gone;
use crate::state::*;
use leptos::prelude::*;
use trame_core::template::*;
use trame_core::*;

const BONDS: [&str; 10] =
    ["aime", "déteste", "parent de", "ami de", "rival de", "travaille pour", "possède", "vit à", "cache", "a trahi"];

#[component]
pub fn CardScreen(id: Id) -> impl IntoView {
    let a = app();
    let Some(card) = a.peek(|p| p.card(&id).cloned()).flatten() else {
        return view! { <Gone /> }.into_any();
    };
    let id = StoredValue::new(id);
    let set = move |f: &dyn Fn(&mut Card)| {
        a.edit(|p| if let Some(c) = p.card_mut(&id.get_value()) { f(c) });
    };
    let head = Memo::new(move |_| a.with(|p| p.card(&id.get_value()).map(|c| (c.kind, c.name.clone(), c.image.clone()))).flatten());
    let kind = Memo::new(move |_| head.get().map(|h| h.0).unwrap_or(CardKind::Character));
    let (menu, linking) = (RwSignal::new(false), RwSignal::new(false));
    let links = Memo::new(move |_| {
        a.with(|p| {
            p.relations(&id.get_value())
                .into_iter()
                .filter_map(|(other, label, out, i)| {
                    let c = p.card(&other)?;
                    Some((other, c.kind, c.name.clone(), c.image.clone(), label, out, i))
                })
                .collect::<Vec<_>>()
        })
        .unwrap_or_default()
    });
    let seen = Memo::new(move |_| {
        a.with(|p| {
            let me = id.get_value();
            p.scenes().filter(|s| p.scene_cards(s).contains(&me)).map(|s| (s.id.clone(), s.title.clone())).collect::<Vec<_>>()
        })
        .unwrap_or_default()
    });
    let asked = RwSignal::new(random());
    let notes = NodeRef::<leptos::html::Textarea>::new();
    let answer = move |_| {
        let q = question(kind.get_untracked(), asked.get_untracked());
        let Some(el) = notes.get_untracked() else { return };
        let mut v = el.value();
        if !v.trim().is_empty() {
            v.push_str("\n\n");
        }
        v.push_str(q);
        v.push('\n');
        el.set_value(&v);
        set(&|c| c.notes = v.clone());
        let _ = el.focus();
        asked.update(|n| *n += 1);
    };
    view! {
        <header class="bar">
            <button class="ico" aria-label="Retour" on:click=move |_| a.back()>{icon("back")}</button>
            <h1 class="kind"><i style=move || format!("background:var(--{})", card_color(kind.get()))></i>{move || card_words(kind.get()).0}</h1>
            <button class="ico" aria-label="Options" on:click=move |_| menu.set(true)>{icon("more")}</button>
        </header>
        <main>
            <section class="who">
                <FileButton accept="image/*" class="face" on=move |f| run(async move {
                    if let Some((img, _, _)) = a.add_image(f).await {
                        a.edit(|p| if let Some(c) = p.card_mut(&id.get_value()) { c.image = Some(img) });
                    }
                })>
                    {move || head.get().map(|(k, n, i)| portrait(k, n, i))}
                    <small>{move || if head.get().is_some_and(|h| h.2.is_some()) { "Changer" } else { "Ajouter une image" }}</small>
                </FileButton>
                <textarea id="card-name" rows="1" placeholder="Nom" aria-label="Nom" prop:value=card.name.clone()
                    on:input=move |e| { let v = event_target_value(&e).replace('\n', " "); set(&|c| c.name = v.clone()) }></textarea>
            </section>
            <section class="pad">
                <h2>"Liens"</h2>
                <div class="rows">
                    {move || links.get().into_iter().map(|(other, k, name, img, label, out, i)| {
                        let (o1, o2) = (other.clone(), other.clone());
                        // Dans l'autre sens, la phrase garde son sujet.
                        let line = match (out, label.is_empty()) {
                            (_, true) => "lien".to_string(),
                            (true, _) => label,
                            (false, _) => format!("{label} cette fiche"),
                        };
                        view! {
                            <div class="row">
                                <button on:click=move |_| a.page(Page::Card(o1.clone()))>
                                    {portrait(k, name.clone(), img)}
                                    {if out { view! { <span><small>{line}</small><b>{named(&name)}</b></span> }.into_any() }
                                     else { view! { <span><b>{named(&name)}</b><small>{line}</small></span> }.into_any() }}
                                </button>
                                <button class="ico" aria-label="Retirer ce lien" on:click=move |_| {
                                    let owner = if out { id.get_value() } else { o2.clone() };
                                    a.edit(|p| if let Some(c) = p.card_mut(&owner) { if i < c.links.len() { c.links.remove(i); } });
                                }>{icon("close")}</button>
                            </div>
                        }
                    }).collect_view()}
                    <button class="row add" on:click=move |_| linking.set(true)>{icon("plus")}<span>"Relier à une autre fiche"</span></button>
                </div>
                {move || card_fields(kind.get()).into_iter().map(|f| {
                    let key = f.key;
                    let v = a.peek(|p| p.card(&id.get_value()).and_then(|c| c.fields.get(key).cloned())).flatten().unwrap_or_default();
                    view! {
                        <Field id=format!("f-{key}") label=f.label hint=f.hint long=f.long value=v on=move |v: String| set(&|c| drop(c.fields.insert(key.into(), v.clone()))) />
                    }
                }).collect_view()}
                <Field id="tags" label="Étiquettes" hint="Séparées par des virgules" long=false value=card.tags.join(", ") on=move |v: String| {
                    set(&|c| {
                        c.tags = v.split(',').map(|t| t.trim().trim_start_matches('#').to_string()).filter(|t| !t.is_empty()).collect();
                        c.tags.dedup();
                    })
                } />
                <div class="field">
                    <label for="notes">"Notes"</label>
                    <textarea id="notes" node_ref=notes rows="3" prop:value=card.notes.clone()
                        on:input=move |e| { let v = event_target_value(&e); set(&|c| c.notes = v.clone()) }></textarea>
                </div>
                <div class="ask">
                    <p>{move || question(kind.get(), asked.get())}</p>
                    <button class="btn" on:click=answer>"Répondre"</button>
                    <button class="btn quiet" on:click=move |_| asked.update(|n| *n += 1)>"Autre question"</button>
                </div>
                <Show when=move || !seen.with(Vec::is_empty)>
                    <h2>"Apparaît dans"</h2>
                    <div class="chips">
                        {move || seen.get().into_iter().map(|(s, t)| view! {
                            <button class="chip" on:click=move |_| a.page(Page::Scene(s.clone()))>{named(&t)}</button>
                        }).collect_view()}
                    </div>
                </Show>
            </section>
        </main>
        <Sheet open=linking title="Relier"><LinkForm id=id.get_value() open=linking /></Sheet>
        <Sheet open=menu title="Fiche">
            <h3>"Type de fiche"</h3>
            <div class="chips">
                {CARD_KINDS.map(|k| view! {
                    <button class="chip" aria-pressed=move || (kind.get() == k).to_string() on:click=move |_| set(&|c| c.kind = k)>
                        <i style=format!("background:var(--{})", card_color(k))></i>{card_words(k).0}
                    </button>
                }).collect_view()}
            </div>
            <h3>"Liberté laissée à l'IA"</h3>
            <crate::ai_view::FreedomRow inherit=true value=Signal::derive(move || a.with(|p| p.card(&id.get_value()).and_then(|x| x.freedom)).flatten()) on=move |f| set(&|x| x.freedom = f) />
            <div class="rows">
                <Show when=move || head.get().is_some_and(|h| h.2.is_some())>
                    <button class="row" on:click=move |_| { set(&|c| c.image = None); menu.set(false); }>{icon("image")}<span><b>"Retirer l'image"</b></span></button>
                </Show>
                <button class="row danger" on:click=move |_| { a.back(); a.delete(&id.get_value()); }>{icon("trash")}<span><b>"Mettre à la corbeille"</b></span></button>
            </div>
        </Sheet>
    }
    .into_any()
}

#[component]
fn LinkForm(id: Id, open: RwSignal<bool>) -> impl IntoView {
    let a = app();
    let label = RwSignal::new(String::new());
    let name = a.peek(|p| p.card(&id).map(|c| named(&c.name))).flatten().unwrap_or_default();
    let me = id.clone();
    view! {
        <div class="field">
            <label for="bond">{format!("{name}…")}</label>
            <input id="bond" type="text" autocomplete="off" placeholder="aime, craint, est la sœur de…" prop:value=label on:input=move |e| label.set(event_target_value(&e)) />
        </div>
        <div class="chips strip small">
            {BONDS.map(|b| view! { <button class="chip" on:click=move |_| label.set(b.into())>{b}</button> }).collect_view()}
        </div>
        <CardPicker skip=id on=move |to: Id| {
            let l = Link { to, label: label.get_untracked().trim().into() };
            a.edit(|p| if let Some(c) = p.card_mut(&me) { if !c.links.contains(&l) { c.links.push(l) } });
            open.set(false);
        } />
    }
}
