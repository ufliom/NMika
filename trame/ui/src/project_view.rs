use crate::home::{ColorRow, StructureList};
use crate::kit::*;
use crate::state::*;
use crate::store;
use leptos::prelude::*;
use trame_core::board::{from_template, weave, BoardTemplate, BOARD_TEMPLATES};
use trame_core::export::Format;
use trame_core::template::*;
use trame_core::text::{self, ellipsis, HitKind};
use trame_core::*;

fn kind() -> ProjectKind {
    app().peek(|p| p.kind).unwrap_or(ProjectKind::Free)
}

#[component]
pub fn ProjectScreen(tab: Tab) -> impl IntoView {
    let a = app();
    let menu = RwSignal::new(false);
    let quick = RwSignal::new(false);
    let title = Memo::new(move |_| a.with(|p| named(&p.title)).unwrap_or_default());
    let body = match tab {
        Tab::Concept => view! { <Concept /> }.into_any(),
        Tab::Story => view! { <Story /> }.into_any(),
        Tab::World => view! { <World /> }.into_any(),
        Tab::Boards => view! { <Boards /> }.into_any(),
    };
    let item = move |t: Tab, ico, label| {
        view! {
            <button aria-current=if t == tab { "page" } else { "false" } on:click=move |_| a.tab(t)>{icon(ico)}<span>{label}</span></button>
        }
    };
    view! {
        <header class="bar tinted">
            <button class="ico" aria-label="Tous les projets" on:click=move |_| a.back()>{icon("back")}</button>
            <h1>{title}</h1>
            <button class="ico" aria-label="Chercher" on:click=move |_| a.page(Page::Search)>{icon("search")}</button>
            <button class="ico" aria-label="Options du projet" on:click=move |_| menu.set(true)>{icon("more")}</button>
        </header>
        <main>{body}</main>
        <nav class="tabs">
            {item(Tab::Concept, "concept", "Concept")}
            {item(Tab::Story, "story", "Récit")}
            <button class="quick" aria-label="Ajouter" on:click=move |_| quick.set(true)>{icon("plus")}</button>
            {item(Tab::World, "world", "Univers")}
            {item(Tab::Boards, "boards", "Planches")}
        </nav>
        <Sheet open=menu title="Projet"><Menu /></Sheet>
        <Sheet open=quick title="Ajouter"><Quick open=quick /></Sheet>
    }
}

// --- Ajout rapide -----------------------------------------------------------

#[component]
fn Quick(open: RwSignal<bool>) -> impl IntoView {
    let a = app();
    let idea = RwSignal::new(String::new());
    let w = words(kind());
    let add_idea = move |_| {
        let t = idea.get_untracked().trim().to_string();
        if !t.is_empty() {
            a.edit(|p| p.ideas.insert(0, Idea { id: new_id(), text: t }));
            a.say("Idée notée dans l'onglet Concept");
            open.set(false);
        }
    };
    view! {
        <Field id="quick-idea" label="Une idée à ne pas perdre" hint="Notez-la, vous la rangerez plus tard" value=String::new() on=move |v| idea.set(v) />
        <button class="btn wide" disabled=move || idea.with(|t| t.trim().is_empty()) on:click=add_idea>"Garder cette idée"</button>
        <h3>"Ou créer"</h3>
        <div class="chips">
            <button class="chip" on:click=move |_| {
                if let Some(id) = a.edit(|p| p.add_scene(None, "")) { a.page(Page::Scene(id)); }
            }>{w.scene}</button>
            {CARD_KINDS.iter().filter(|k| **k != CardKind::Mechanic || kind() == ProjectKind::Game).map(|k| view! {
                <button class="chip" on:click=move |_| new_card(*k)>
                    <i style=format!("background:var(--{})", card_color(*k))></i>{card_words(*k).0}
                </button>
            }).collect_view()}
            <button class="chip" on:click=move |_| new_board(BoardTemplate::Blank)>"Dessin ou schéma"</button>
        </div>
    }
}

fn new_card(k: CardKind) {
    let a = app();
    if let Some(id) = a.edit(|p| p.add_card(k, "")) {
        a.page(Page::Card(id));
    }
}

fn new_board(t: BoardTemplate) {
    let a = app();
    let id = a.edit(|p| {
        let b = from_template(p, t);
        let id = b.id.clone();
        p.boards.insert(0, b);
        id
    });
    if let Some(id) = id {
        a.page(Page::Board(id));
    }
}

// --- Options du projet ------------------------------------------------------

#[component]
fn Menu() -> impl IntoView {
    let a = app();
    let export = RwSignal::new(false);
    let sure = RwSignal::new(false);
    let color = Signal::derive(move || a.with(|p| p.color.clone()).unwrap_or_default());
    let goal_text = a.peek(|p| p.goal).filter(|g| *g > 0).map(|g| g.to_string()).unwrap_or_default();
    let trash = move || a.with(|p| p.trash.len()).unwrap_or(0);
    // Dans un cadre (aperçu web), le navigateur bloque les téléchargements.
    let can_save = store::in_app() || window().parent().ok().flatten().is_none_or(|p| p == window());
    let formats = Format::available(kind()).into_iter().map(move |f| {
        let (name, about, _, mime) = f.info();
        view! {
            <div class="export">
                <b>{name}</b><small>{about}</small>
                <div>
                    {can_save.then(|| view! {
                        <button class="btn" on:click=move |_| if let Some((n, c)) = a.render(f) { run(a.save_file(n, mime, c)) }>"Enregistrer"</button>
                    })}
                    <button class="btn quiet" on:click=move |_| if let Some((_, c)) = a.render(f) { run(a.copy(c)) }>"Copier"</button>
                </div>
            </div>
        }
    }).collect_view();
    let formats = StoredValue::new(Some(formats));
    view! {
        <ColorRow value=color on=move |c| a.mutate(|p| p.color = c) />
        <Field id="goal" label="Objectif de mots" hint="0 pour ne pas en avoir" long=false
            value=goal_text
            on=move |v: String| a.mutate(|p| p.goal = v.chars().filter(char::is_ascii_digit).collect::<String>().parse().unwrap_or(0)) />
        <div class="rows">
            <button class="row" aria-expanded=move || export.get().to_string() on:click=move |_| export.update(|e| *e = !*e)>
                <span><b>"Exporter et sauvegarder"</b><small>"Vos projets ne sont que sur ce téléphone"</small></span>
            </button>
            <div class="exports" hidden=move || !export.get()>{formats.try_update_value(|f| f.take()).flatten()}</div>
            <button class="row" on:click=move |_| a.page(Page::Trash)>
                <span><b>"Corbeille"</b><small>{move || plural(trash(), "élément", "éléments")}</small></span>
            </button>
            <button class="row danger" on:click=move |_| {
                if sure.get() {
                    if let Some(id) = a.peek(|p| p.id.clone()) { run(a.delete_project(id)) }
                } else {
                    sure.set(true);
                }
            }>
                <span>
                    <b>{move || if sure.get() { "Toucher encore pour tout supprimer" } else { "Supprimer le projet" }}</b>
                    <small>"Textes, fiches, planches et images, sans retour possible"</small>
                </span>
            </button>
        </div>
    }
}

// --- Concept ----------------------------------------------------------------

#[component]
fn Concept() -> impl IntoView {
    let a = app();
    let (id, title, values) = a.peek(|p| (p.id.clone(), p.title.clone(), p.concept.clone())).unwrap_or_default();
    let count = Memo::new(move |_| a.with(|p| (p.words(), p.goal as usize)).unwrap_or_default());
    let progress = Memo::new(move |_| {
        a.with(|p| STATUSES.map(|s| p.scenes().filter(|x| x.status == s).count())).unwrap_or_default()
    });
    let ideas = Memo::new(move |_| a.with(|p| p.ideas.clone()).unwrap_or_default());
    let open_gaps = Memo::new(move |_| a.with(|p| trame_core::ai::gaps(p).iter().filter(|g| g.choice.is_none()).count()).unwrap_or(0));
    let many = words(kind()).scenes;
    view! {
        <section class="hero">
            <span class="cloth" inner_html=weave(&id, 40, 16)></span>
            <textarea id="title" rows="1" aria-label="Titre du projet" placeholder="Titre" prop:value=title
                on:input=move |e| a.mutate(|p| p.title = event_target_value(&e).replace('\n', " "))></textarea>
            <p>{move || {
                let (n, goal) = count.get();
                if goal > 0 { format!("{n} mots sur {goal}") } else { plural(n, "mot écrit", "mots écrits") }
            }}</p>
            <Show when=move || count.get().1 != 0>
                <div class="meter"><i style=move || { let (n, g) = count.get(); format!("width:{}%", (n * 100 / g.max(1)).min(100)) }></i></div>
            </Show>
        </section>
        <Show when=move || progress.get() != [0; 4]>
            <button class="progress" on:click=move |_| a.tab(Tab::Story) aria-label="Voir le récit">
                {move || STATUSES.iter().zip(progress.get()).filter(|(_, n)| *n > 0).map(|(s, n)| view! {
                    <span class=format!("st{}", *s as u8) style=format!("flex-grow:{n}")><b>{n}</b>{status_words(*s)}</span>
                }).collect_view()}
            </button>
            <p class="note">{move || format!("Avancement des {many}")}</p>
        </Show>
        <section class="pad">
            <div class="ask">
                <p>{move || match open_gaps.get() {
                    0 => "Tout est clair. Votre projet est prêt pour l'IA.".to_string(),
                    1 => "Il reste une zone floue dans votre projet.".to_string(),
                    n => format!("{n} zones floues attendent votre imagination."),
                }}</p>
                <button class="btn" disabled=move || open_gaps.get() == 0 on:click=move |_| a.page(Page::Gaps)>"Y réfléchir"</button>
                <button class="btn quiet" on:click=move |_| a.page(Page::Ai)>"Avec l'IA"</button>
            </div>
            <h2>"Idées en vrac"</h2>
            <Show when=move || ideas.with(Vec::is_empty)>
                <p class="note">"Le bouton + garde une idée ici en deux gestes."</p>
            </Show>
            <div class="ideas">
                {move || ideas.get().into_iter().map(|i| view! { <IdeaNote idea=i /> }).collect_view()}
            </div>
            <h2>"Concept"</h2>
            {concept_fields(kind()).into_iter().map(|f| {
                let key = f.key;
                view! {
                    <Field id=format!("c-{key}") label=f.label hint=f.hint long=f.long value=values.get(key).cloned().unwrap_or_default()
                        on=move |v| a.mutate(|p| p.concept.insert(key.into(), v)) />
                }
            }).collect_view()}
        </section>
    }
}

#[component]
fn IdeaNote(idea: Idea) -> impl IntoView {
    let a = app();
    let open = RwSignal::new(false);
    let id = StoredValue::new(idea.id);
    let text = StoredValue::new(idea.text);
    let one = words(kind()).scene;
    // L'idée devient une scène ou une fiche, puis quitte la liste.
    let to_scene = move |_| {
        let new = a.edit(|p| {
            let s = p.add_scene(None, "");
            p.scene_mut(&s).unwrap().summary = text.get_value();
            p.ideas.retain(|i| i.id != id.get_value());
            s
        });
        if let Some(s) = new {
            a.page(Page::Scene(s));
        }
    };
    let to_card = move |k: CardKind| {
        let new = a.edit(|p| {
            let c = p.add_card(k, "");
            p.card_mut(&c).unwrap().notes = text.get_value();
            p.ideas.retain(|i| i.id != id.get_value());
            c
        });
        if let Some(c) = new {
            a.page(Page::Card(c));
        }
    };
    view! {
        <button class="idea" on:click=move |_| open.set(true)>{text.get_value()}</button>
        <Sheet open=open title="Idée">
            <Field id="idea" label="Texte" value=text.get_value() on=move |v: String| {
                // Sans suivre le signal : la liste ne se recrée qu'à la fermeture.
                text.set_value(v);
            } />
            <button class="btn wide" on:click=move |_| {
                a.edit(|p| if let Some(i) = p.ideas.iter_mut().find(|i| i.id == id.get_value()) { i.text = text.get_value() });
            }>"Enregistrer"</button>
            <h3>"En faire…"</h3>
            <div class="chips">
                <button class="chip" on:click=to_scene>{one}</button>
                {CARD_KINDS[..6].iter().map(|k| view! {
                    <button class="chip" on:click=move |_| to_card(*k)><i style=format!("background:var(--{})", card_color(*k))></i>{card_words(*k).0}</button>
                }).collect_view()}
                <button class="chip danger" on:click=move |_| a.delete(&id.get_value())>"Supprimer"</button>
            </div>
        </Sheet>
    }
}

// --- Récit --------------------------------------------------------------------

#[component]
fn Story() -> impl IntoView {
    let a = app();
    let w = words(kind());
    let drag = RwSignal::new(None::<Drag>);
    let acts = Memo::new(move |_| a.with(|p| p.acts.clone()).unwrap_or_default());
    let structure = RwSignal::new(Some(suggested_structure(kind())));
    let edited = RwSignal::new(None::<Id>);
    let act_sheet = RwSignal::new(false);
    let add_act = move |_| {
        a.edit(|p| {
            let title = format!("{} {}", w.act, p.acts.len() + 1);
            p.acts.push(Act { id: new_id(), title, scenes: vec![] });
        });
    };
    view! {
        <Show when=move || acts.with(Vec::is_empty)>
            <section class="pad">
                <h2>"Par où commencer ?"</h2>
                <p class="note">"Une structure pose des étapes avec un conseil pour chacune. Tout reste modifiable."</p>
                <StructureList chosen=structure />
                <button class="btn wide" on:click=move |_| {
                    a.edit(|p| match structure.get_untracked() {
                        Some(i) => apply_structure(p, &STRUCTURES[i]),
                        None => drop(p.add_scene(None, "")),
                    });
                }>"Commencer"</button>
            </section>
        </Show>
        <SortArea drag on=move |(id, act, before): (Id, Id, Option<Id>)| a.mutate(|p| p.move_scene(&id, &act, before.as_deref()))>
            {move || {
                let mut n = 0;
                acts.get().into_iter().map(|act| {
                    let aid = act.id.clone();
                    let (g1, g2, g3) = (aid.clone(), aid.clone(), aid.clone());
                    let rows = act.scenes.into_iter().map(|s| {
                        n += 1;
                        let (sid, d1, d2) = (s.id.clone(), s.id.clone(), s.id.clone());
                        let sub = if s.summary.trim().is_empty() { s.hint.clone() } else { ellipsis(&s.summary, 110) };
                        let hint = s.summary.trim().is_empty();
                        let row_id = s.id.clone();
                        let words = text::count_words(&s.body);
                        view! {
                            <div class="scene" data-row=row_id
                                class:drop=move || drag.with(|d| d.as_ref().is_some_and(|d| d.over.as_ref().is_some_and(|o| o.1.as_ref() == Some(&d1))))
                                class:held=move || drag.with(|d| d.as_ref().is_some_and(|d| d.id == d2))>
                                <button on:click=move |_| a.page(Page::Scene(sid.clone()))>
                                    <span class="num">{n}</span>
                                    <span class="txt">
                                        <b>{named(&s.title)}</b>
                                        <small class:hint=hint>{sub}</small>
                                        <span class="meta"><em class=format!("st{}", s.status as u8)>{status_words(s.status)}</em>{(words > 0).then(|| plural(words, "mot", "mots"))}</span>
                                    </span>
                                </button>
                                <Grip id=s.id drag />
                            </div>
                        }
                    }).collect_view();
                    view! {
                        <section class="act" data-group=act.id.clone()
                            class:drop-end=move || drag.with(|d| d.as_ref().is_some_and(|d| d.over.as_ref().is_some_and(|o| o.0 == g1 && o.1.is_none())))>
                            <button class="acthead" on:click=move |_| { edited.set(Some(g2.clone())); act_sheet.set(true); }>
                                <h2>{named(&act.title)}</h2>{icon("more")}
                            </button>
                            <div>{rows}</div>
                            <button class="row add" on:click=move |_| {
                                if let Some(id) = a.edit(|p| p.add_scene(Some(&g3), "")) { a.page(Page::Scene(id)); }
                            }>{icon("plus")}<span>{w.new_scene}</span></button>
                        </section>
                    }
                }).collect_view()
            }}
        </SortArea>
        <Show when=move || !acts.with(Vec::is_empty)>
            <div class="pad"><button class="btn quiet wide" on:click=add_act>{format!("Ajouter : {}", w.act.to_lowercase())}</button></div>
        </Show>
        <Sheet open=act_sheet title=w.act>
            {move || edited.get().map(|id| {
                let id = StoredValue::new(id);
                let title = a.peek(|p| p.acts.iter().find(|x| x.id == id.get_value()).map(|x| x.title.clone())).flatten().unwrap_or_default();
                view! {
                    <Field id="act" label="Titre" long=false value=title on=move |v| {
                        a.edit(|p| if let Some(x) = p.acts.iter_mut().find(|x| x.id == id.get_value()) { x.title = v });
                    } />
                    <div class="chips">
                        <button class="chip" on:click=move |_| a.mutate(|p| p.move_act(&id.get_value(), -1))>"Monter"</button>
                        <button class="chip" on:click=move |_| a.mutate(|p| p.move_act(&id.get_value(), 1))>"Descendre"</button>
                        <button class="chip danger" on:click=move |_| { act_sheet.set(false); a.delete(&id.get_value()); }>"Supprimer avec son contenu"</button>
                    </div>
                }
            })}
        </Sheet>
    }
}

// --- Univers -------------------------------------------------------------------

#[component]
fn World() -> impl IntoView {
    let a = app();
    // Gardé d'une visite à l'autre tant que l'app est ouverte.
    let filter = use_context::<WorldFilter>().map(|f| f.0).unwrap_or_else(|| RwSignal::new(None));
    let tag = RwSignal::new(None::<String>);
    let drag = RwSignal::new(None::<Drag>);
    let cards = Memo::new(move |_| a.with(|p| p.cards.clone()).unwrap_or_default());
    let kinds = move || CARD_KINDS.into_iter().filter(|k| cards.with(|c| c.iter().any(|c| c.kind == *k))).collect::<Vec<_>>();
    let tags = move || {
        let set: std::collections::BTreeSet<String> = cards.with(|c| c.iter().flat_map(|c| c.tags.clone()).collect());
        set.into_iter().collect::<Vec<_>>()
    };
    let shown = move || {
        let (k, t) = (filter.get(), tag.get());
        let ok = |c: &Card| k.is_none_or(|k| c.kind == k) && t.as_ref().is_none_or(|t| c.tags.contains(t));
        cards.with(|c| c.iter().filter(|c| ok(c)).cloned().collect::<Vec<_>>())
    };
    let timeline = move || filter.get() == Some(CardKind::Event);
    view! {
        <Show when=move || !cards.with(Vec::is_empty) fallback=move || view! {
            <section class="pad">
                <h2>"Qui, où, quoi ?"</h2>
                <p class="note">"Une fiche par élément de votre univers. Chacune pose les bonnes questions, et se relie aux autres."</p>
                <div class="choices">
                    {CARD_KINDS.iter().map(|k| view! {
                        <button on:click=move |_| new_card(*k)><b>{card_words(*k).0}</b></button>
                    }).collect_view()}
                </div>
            </section>
        }>
            <div class="chips strip" role="group" aria-label="Type de fiche">
                <button class="chip" aria-pressed=move || filter.get().is_none().to_string() on:click=move |_| filter.set(None)>"Tout"</button>
                {move || kinds().into_iter().map(|k| view! {
                    <button class="chip" aria-pressed=move || (filter.get() == Some(k)).to_string() on:click=move |_| filter.set(Some(k))>
                        <i style=format!("background:var(--{})", card_color(k))></i>{card_words(k).1}
                    </button>
                }).collect_view()}
            </div>
            <Show when=move || !tags().is_empty()>
                <div class="chips strip small" role="group" aria-label="Étiquettes">
                    {move || tags().into_iter().map(|t| {
                        let (t1, t2) = (t.clone(), t.clone());
                        view! {
                            <button class="chip" aria-pressed=move || (tag.get().as_ref() == Some(&t1)).to_string()
                                on:click=move |_| tag.update(|x| *x = if x.as_ref() == Some(&t2) { None } else { Some(t2.clone()) })>{format!("#{t}")}</button>
                        }
                    }).collect_view()}
                </div>
            </Show>
            {move || if timeline() {
                view! {
                    <SortArea drag on=move |(id, _, before): (Id, Id, Option<Id>)| a.mutate(|p| p.move_card(&id, before.as_deref()))>
                        <div class="timeline" data-group="t">
                            {move || shown().into_iter().map(|c| {
                                let (id, d, row_id) = (c.id.clone(), c.id.clone(), c.id.clone());
                                view! {
                                    <div class="event" data-row=row_id class:drop=move || drag.with(|x| x.as_ref().is_some_and(|x| x.over.as_ref().is_some_and(|o| o.1.as_ref() == Some(&d))))>
                                        <button on:click=move |_| a.page(Page::Card(id.clone()))>
                                            <time>{c.fields.get("when").cloned().filter(|w| !w.is_empty()).unwrap_or("Date à fixer".into())}</time>
                                            <b>{named(&c.name)}</b>
                                            <small>{c.fields.get("what").map(|w| ellipsis(w, 120))}</small>
                                        </button>
                                        <Grip id=c.id drag />
                                    </div>
                                }
                            }).collect_view()}
                        </div>
                    </SortArea>
                }.into_any()
            } else {
                view! {
                    <div class="cards">
                        {move || shown().into_iter().map(|c| {
                            let id = c.id.clone();
                            let sub = ["role", "where", "when", "age", "what", "power", "goal", "action"].iter()
                                .find_map(|k| c.fields.get(*k).filter(|v| !v.trim().is_empty())).map(|s| ellipsis(s, 60));
                            view! {
                                <button class="card" on:click=move |_| a.page(Page::Card(id.clone()))>
                                    {portrait(c.kind, c.name.clone(), c.image.clone())}
                                    <b>{named(&c.name)}</b>
                                    <small>{sub.unwrap_or_else(|| card_words(c.kind).0.into())}</small>
                                </button>
                            }
                        }).collect_view()}
                    </div>
                }.into_any()
            }}
            <div class="pad"><button class="btn quiet wide" on:click=move |_| new_card(filter.get_untracked().unwrap_or(CardKind::Character))>
                {move || format!("Ajouter : {}", card_words(filter.get().unwrap_or(CardKind::Character)).0.to_lowercase())}
            </button></div>
        </Show>
    }
}

#[derive(Clone, Copy)]
pub struct WorldFilter(pub RwSignal<Option<CardKind>>);

// --- Planches --------------------------------------------------------------------

#[component]
fn Boards() -> impl IntoView {
    let a = app();
    let picking = RwSignal::new(false);
    let boards = move || {
        let urls = a.urls.get();
        a.with(|p| p.boards.iter().map(|b| (b.id.clone(), named(&b.title), board_thumb(p, b, &urls))).collect::<Vec<_>>())
            .unwrap_or_default()
    };
    let templates = move || {
        view! {
            <div class="choices">
                {BOARD_TEMPLATES.iter().map(|(t, name, about)| view! {
                    <button on:click=move |_| new_board(*t)><b>{*name}</b><small>{*about}</small></button>
                }).collect_view()}
            </div>
        }
    };
    let empty = move || a.with(|p| p.boards.is_empty()).unwrap_or(true);
    view! {
        <section class="pad">
            <Show when=empty>
                <h2>"Dessiner, relier, cadrer"</h2>
                <p class="note">"Sur une planche, le dessin au doigt et les schémas se mélangent librement."</p>
                {templates()}
            </Show>
            <Show when=move || !empty()>
                <div class="boards">
                    {move || boards().into_iter().map(|(id, title, svg)| view! {
                        <button on:click=move |_| a.page(Page::Board(id.clone()))><span class="thumb" inner_html=svg></span><b>{title}</b></button>
                    }).collect_view()}
                </div>
                <button class="btn quiet wide" on:click=move |_| picking.set(true)>"Ajouter une planche"</button>
            </Show>
        </section>
        <Sheet open=picking title="Nouvelle planche">{templates()}</Sheet>
    }
}

// --- Recherche et corbeille -----------------------------------------------------

#[component]
pub fn Search() -> impl IntoView {
    let a = app();
    let q = RwSignal::new(String::new());
    let hits = move || a.with(|p| text::search(p, &q.get())).unwrap_or_default();
    let input = NodeRef::<leptos::html::Input>::new();
    Effect::new(move |_| if let Some(i) = input.get() { let _ = i.focus(); });
    let scene = words(kind()).scene;
    view! {
        <header class="bar">
            <button class="ico" aria-label="Retour" on:click=move |_| a.back()>{icon("back")}</button>
            <input id="search" node_ref=input type="search" placeholder="Chercher partout dans le projet" aria-label="Chercher" autocomplete="off"
                on:input=move |e| q.set(event_target_value(&e)) />
        </header>
        <main>
            <div class="rows pad">
                {move || hits().into_iter().map(|h| {
                    let label = match h.kind {
                        HitKind::Card => a.peek(|p| p.card(&h.id).map(|c| card_words(c.kind).0)).flatten().unwrap_or("Fiche"),
                        HitKind::Scene => scene,
                        HitKind::Board => "Planche",
                        HitKind::Idea => "Idée",
                        HitKind::Concept => "Concept",
                    };
                    let page = match h.kind {
                        HitKind::Card => Page::Card(h.id),
                        HitKind::Scene => Page::Scene(h.id),
                        HitKind::Board => Page::Board(h.id),
                        HitKind::Idea | HitKind::Concept => Page::Tab(Tab::Concept),
                    };
                    let title = if h.title.is_empty() { None } else { Some(view! { <b>{h.title}</b> }) };
                    view! {
                        <button class="row" on:click=move |_| a.page(page.clone())><span><small>{label}</small>{title}<span class="snip">{h.snippet}</span></span></button>
                    }
                }).collect_view()}
                <Show when=move || !q.with(|q| q.trim().is_empty()) && hits().is_empty()>
                    <p class="note">"Aucun résultat. Essayez un mot plus court."</p>
                </Show>
            </div>
        </main>
    }
}

#[component]
pub fn Trash() -> impl IntoView {
    let a = app();
    let items = move || a.with(|p| p.trash.iter().map(Trashed::label).collect::<Vec<_>>()).unwrap_or_default();
    view! {
        <header class="bar">
            <button class="ico" aria-label="Retour" on:click=move |_| a.back()>{icon("back")}</button>
            <h1>"Corbeille"</h1>
        </header>
        <main>
            <div class="rows pad">
                {move || items().into_iter().enumerate().rev().map(|(i, label)| view! {
                    <div class="row"><span><b>{label}</b></span><button class="btn quiet" on:click=move |_| a.mutate(|p| p.restore(i))>"Restaurer"</button></div>
                }).collect_view()}
                <Show when=move || items().is_empty() fallback=move || view! {
                    <button class="btn quiet wide" on:click=move |_| a.empty_trash()>"Vider la corbeille"</button>
                }>
                    <p class="note">"La corbeille est vide."</p>
                </Show>
            </div>
        </main>
    }
}
