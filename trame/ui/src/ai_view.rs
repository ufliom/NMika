//! Zones floues, dossier pour IA et propositions reçues.

use crate::kit::*;
use crate::state::*;
use crate::store;
use leptos::ev;
use leptos::prelude::*;
use trame_core::ai::{self, freedom_words, Gap, Proposal, FREEDOMS};
use trame_core::export::Format;
use trame_core::*;

#[component]
pub fn FreedomRow(
    value: Signal<Option<Freedom>>,
    #[prop(into)] on: Callback<Option<Freedom>>,
    /// Ajoute le choix « Comme le projet ».
    #[prop(optional)]
    inherit: bool,
) -> impl IntoView {
    let project = move || app().with(|p| p.freedom).unwrap_or_default();
    view! {
        <div class="chips">
            {inherit.then(|| view! {
                <button class="chip" aria-pressed=move || value.get().is_none().to_string() on:click=move |_| on.run(None)>"Comme le projet"</button>
            })}
            {FREEDOMS.map(|f| view! {
                <button class="chip" aria-pressed=move || (value.get() == Some(f)).to_string() on:click=move |_| on.run(Some(f))>{freedom_words(f).0}</button>
            }).collect_view()}
        </div>
        <p class="note">{move || freedom_words(value.get().unwrap_or_else(project)).1}</p>
    }
}

/// Une question à la fois : l'auteur répond, délègue, garde le mystère ou passe.
#[component]
pub fn Gaps() -> impl IntoView {
    let a = app();
    // Liste figée à l'ouverture : répondre ne doit pas faire sauter la question sous les doigts.
    let list = StoredValue::new(
        a.peek(|p| ai::gaps(p).into_iter().filter(|g| g.choice.is_none()).collect::<Vec<Gap>>()).unwrap_or_default(),
    );
    let total = list.with_value(Vec::len);
    let at = RwSignal::new(0usize);
    let text = RwSignal::new(String::new());
    let next = move || {
        text.set(String::new());
        at.update(|i| *i += 1);
    };
    let key = move || list.with_value(|l| l.get(at.get_untracked()).map(|g| g.key.clone()));
    let choose = move |c: GapChoice| {
        if let Some(k) = key() {
            a.mutate(|p| p.gaps.insert(k, c));
        }
        next();
    };
    let keep = move |_| {
        if let Some(k) = key() {
            a.mutate(|p| ai::answer(p, &k, text.get_untracked().trim()));
        }
        next();
    };
    let decided = Memo::new(move |_| {
        a.with(|p| ai::gaps(p).into_iter().filter(|g| g.choice.is_some()).map(|g| (g.key.clone(), g.line(), g.choice)).collect::<Vec<_>>())
            .unwrap_or_default()
    });
    view! {
        <header class="bar">
            <button class="ico" aria-label="Retour" on:click=move |_| a.back()>{icon("back")}</button>
            <h1>"Zones floues"</h1>
            <span class="count end">{move || (at.get() < total).then(|| format!("{} sur {total}", at.get() + 1))}</span>
        </header>
        <main>
            {move || match list.with_value(|l| l.get(at.get()).cloned()) {
                Some(g) => view! {
                    <section class="gap">
                        <small>{g.title}</small>
                        <h2>{g.question}</h2>
                        <textarea id="gap" rows="4" aria-label="Votre réponse" placeholder="Votre réponse, même en trois mots" prop:value=text
                            on:input=move |e| text.set(event_target_value(&e))></textarea>
                        <button class="btn wide" disabled=move || text.with(|t| t.trim().is_empty()) on:click=keep>"Garder ma réponse"</button>
                        <div class="choices">
                            <button on:click=move |_| choose(GapChoice::Mystery)><b>"C'est un mystère"</b><small>"L'IA n'y touche pas"</small></button>
                            <button on:click=move |_| choose(GapChoice::AiDecides)><b>"L'IA décide"</b><small>"Je lui laisse ce choix"</small></button>
                        </div>
                        <button class="btn quiet wide" on:click=move |_| next()>"Passer"</button>
                    </section>
                }.into_any(),
                None => view! {
                    <section class="gap">
                        <h2>{if total == 0 { "Aucune question en attente" } else { "C'est tout pour cette fois" }}</h2>
                        <p class="note">"Les questions passées reviendront quand vous voudrez."</p>
                        <button class="btn wide" on:click=move |_| a.page(Page::Ai)>"Préparer le dossier pour l'IA"</button>
                    </section>
                }.into_any(),
            }}
            <Show when=move || !decided.with(Vec::is_empty)>
                <section class="pad">
                    <h2>"Déjà décidé"</h2>
                    <div class="rows">
                        {move || decided.get().into_iter().map(|(k, line, c)| view! {
                            <div class="row">
                                <span><b>{line}</b><small>{if c == Some(GapChoice::Mystery) { "Mystère voulu" } else { "L'IA décide" }}</small></span>
                                <button class="ico" aria-label="Revenir sur ce choix" on:click=move |_| a.mutate(|p| p.gaps.remove(&k))>{icon("close")}</button>
                            </div>
                        }).collect_view()}
                    </div>
                </section>
            </Show>
        </main>
    }
}

/// Le connecteur Claude n'existe que sur ordinateur.
fn on_computer() -> bool {
    store::in_app() && !window().navigator().user_agent().unwrap_or_default().contains("Android")
}

#[component]
pub fn AiScreen() -> impl IntoView {
    let a = app();
    let (ask, rules) = a.peek(|p| (p.ask.clone(), p.rules.clone())).unwrap_or_default();
    let size = Memo::new(move |_| a.with(|p| ai::tokens(&ai::brief(p))).unwrap_or(0));
    let open = Memo::new(move |_| a.with(|p| ai::gaps(p).iter().filter(|g| g.choice.is_none()).count()).unwrap_or(0));
    let freedom = Signal::derive(move || a.with(|p| p.freedom));
    let set_freedom = move |f: Option<Freedom>| a.mutate(|p| p.freedom = f.unwrap_or_default());
    let found = RwSignal::new(Vec::<Proposal>::new());
    let refresh = move || run(async move {
        let list = a.proposals().await;
        if found.with_untracked(|f| *f != list) {
            found.set(list);
        }
    });
    refresh();
    // Claude écrit pendant qu'une autre fenêtre est devant.
    let focus = window_event_listener(ev::focus, move |_| refresh());
    on_cleanup(move || focus.remove());
    let computer = on_computer();
    let request = move || {
        let title = a.peek(|p| named(&p.title)).unwrap_or_default();
        format!("Lis mon projet « {title} » dans Trame, regarde ses planches, puis réalise la demande qui s'y trouve en suivant ses règles.")
    };
    let close = move |x: Proposal, keep: bool| run(async move {
        found.update(|f| f.retain(|y| y.id != x.id));
        a.close_proposal(x, keep).await;
        if keep {
            a.say("Ajouté, avec la mention « Proposé par l'IA »");
        }
    });
    view! {
        <header class="bar">
            <button class="ico" aria-label="Retour" on:click=move |_| a.back()>{icon("back")}</button>
            <h1>"Avec l'IA"</h1>
        </header>
        <main>
            <section class="pad">
                <Show when=move || !found.with(Vec::is_empty)>
                    <h2>"Propositions reçues"</h2>
                    <div class="proposals">
                        {move || found.get().into_iter().map(|x| {
                            let about = x.target.as_ref().and_then(|t| a.peek(|p| p.card(t).map(|c| c.name.clone()).or_else(|| p.scene(t).map(|s| s.title.clone()))).flatten());
                            let (yes, no) = (x.clone(), x.clone());
                            view! {
                                <article>
                                    <h3>{x.title}</h3>
                                    {about.map(|t| view! { <small>{format!("Pour : {}", named(&t))}</small> })}
                                    <p>{x.text}</p>
                                    {(!x.why.is_empty()).then(|| view! { <p class="note">{x.why}</p> })}
                                    <button class="btn" on:click=move |_| close(yes.clone(), true)>"Garder"</button>
                                    <button class="btn quiet" on:click=move |_| close(no.clone(), false)>"Refuser"</button>
                                </article>
                            }
                        }).collect_view()}
                    </div>
                </Show>
                <h2>"Votre demande"</h2>
                <Field id="ask" label="Que doit fabriquer l'IA ?" hint="Une maquette 3D du phare dans Blender, le premier niveau jouable…" value=ask on=move |v| a.mutate(|p| p.ask = v) />
                <Field id="rules" label="Ce qu'elle ne doit pas faire" hint="Ne change pas la fin, ne montre jamais Yann…" value=rules on=move |v| a.mutate(|p| p.rules = v) />
                <h2>"Degré de précision"</h2>
                <FreedomRow value=freedom on=set_freedom />
                <p class="note">"Chaque fiche et chaque scène peut avoir son propre degré, dans son menu."</p>
                <Show when=move || open.get() != 0>
                    <button class="row" on:click=move |_| a.page(Page::Gaps)>
                        <span><b>{move || plural(open.get(), "zone floue", "zones floues")}</b><small>"Y répondre maintenant évite des erreurs, donc des tokens"</small></span>{icon("next")}
                    </button>
                </Show>
                {if computer {
                    view! {
                        <h2>"Travailler avec Claude"</h2>
                        <p class="note">"Le connecteur Trame doit être installé dans Claude. Copiez cette demande, puis collez-la dans Claude."</p>
                        <button class="btn wide" on:click=move |_| run(a.copy(request()))>"Copier la demande"</button>
                    }.into_any()
                } else {
                    view! {
                        <h2>"Donner le projet à une IA"</h2>
                        <p class="note">"Sur ordinateur, exportez une « Sauvegarde Trame » et importez-la dans Trame pour PC : Claude y lit le projet directement."</p>
                        <button class="btn wide" on:click=move |_| export(Format::Backup)>"Envoyer vers l'ordinateur"</button>
                    }.into_any()
                }}
                <button class="btn quiet wide" on:click=move |_| if let Some((_, c)) = a.render(Format::Brief) { run(a.copy(c)) }>"Copier le dossier pour une autre IA"</button>
                <p class="note after">{move || format!("Le dossier fait environ {} tokens, sans compter les images.", round(size.get()))}</p>
            </section>
        </main>
    }
}

fn export(f: Format) {
    let a = app();
    if let Some((name, content)) = a.render(f) {
        run(a.save_file(name, f.info().3, content));
    }
}

fn round(n: usize) -> usize {
    (n + 50) / 100 * 100
}

/// Le même projet est déjà là : le remplacer ou garder deux copies ?
#[component]
pub fn ImportChoice() -> impl IntoView {
    let a = app();
    let open = RwSignal::new(false);
    Effect::new(move |_| open.set(a.incoming.with(Option::is_some)));
    Effect::new(move |_| if !open.get() && a.incoming.with_untracked(Option::is_some) { a.incoming.set(None) });
    let newer = move || a.incoming.with(|i| i.as_ref().map(|i| (i.project.updated > i.twin.updated, named(&i.twin.title))));
    view! {
        <Sheet open=open title="Projet déjà présent">
            {move || newer().map(|(newer, title)| view! {
                <p>{format!("« {title} » existe déjà ici. ")}{if newer { "La sauvegarde est plus récente." } else { "Attention : la copie de cet appareil est plus récente que la sauvegarde." }}</p>
            })}
            <button class="btn wide" on:click=move |_| run(a.finish_import(true))>"Remplacer par la sauvegarde"</button>
            <button class="btn quiet wide" on:click=move |_| run(a.finish_import(false))>"Garder les deux"</button>
        </Sheet>
    }
}
