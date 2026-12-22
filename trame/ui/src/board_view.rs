use crate::home::ColorRow;
use crate::kit::*;
use crate::scene_view::Gone;
use crate::state::*;
use leptos::ev::{PointerEvent, WheelEvent};
use leptos::prelude::*;
use trame_core::board::*;
use trame_core::*;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Tool {
    Hand,
    Pen,
    Marker,
    Eraser,
    Arrow,
}

/// Ce que fait le doigt posé sur la planche.
#[derive(Clone, PartialEq)]
enum Gesture {
    None,
    Pan,
    /// Nœud tenu, décalage du doigt, a bougé, était déjà choisi.
    Move { id: Id, dx: f64, dy: f64, moved: bool, again: bool },
    Resize { id: Id, dx: f64, dy: f64 },
    Draw,
    Erase { changed: bool },
    Wire { from: Id },
    Pinch,
}

#[derive(Clone, Copy, PartialEq)]
struct View {
    x: f64,
    y: f64,
    k: f64,
}

const UNDO: usize = 60;

#[component]
pub fn BoardScreen(id: Id) -> impl IntoView {
    let a = app();
    let Some(start) = a.peek(|p| p.board(&id).cloned()).flatten() else {
        return view! { <Gone /> }.into_any();
    };
    let id = StoredValue::new(id);
    let area = NodeRef::<leptos::html::Div>::new();
    let view_ = RwSignal::new(View { x: 0.0, y: 0.0, k: 1.0 });
    let tool = RwSignal::new(if start.nodes.is_empty() { Tool::Pen } else { Tool::Hand });
    let color = RwSignal::new("ink".to_string());
    let size = RwSignal::new(4.0f64);
    let sel = RwSignal::new(None::<Target>);
    let live = RwSignal::new(None::<Stroke>);
    let wire = RwSignal::new(None::<(Id, f64, f64)>);
    let fingers = StoredValue::new(Vec::<(i32, f64, f64)>::new());
    let gesture = StoredValue::new(Gesture::None);
    let pen_seen = StoredValue::new(false);
    let past = RwSignal::new(Vec::<Board>::new());
    let future = RwSignal::new(Vec::<Board>::new());
    // Les traits ne sont redessinés que s'ils changent, pas quand un nœud bouge.
    let ink_rev = RwSignal::new(0u32);
    let (menu, adding, editing, paints, picking) =
        (RwSignal::new(false), RwSignal::new(false), RwSignal::new(false), RwSignal::new(false), RwSignal::new(false));

    let peek = move || a.peek(|p| p.board(&id.get_value()).cloned()).flatten();
    let change = move |f: &mut dyn FnMut(&mut Board)| {
        a.edit(|p| if let Some(b) = p.board_mut(&id.get_value()) { f(b) });
    };
    let checkpoint = move || {
        if let Some(b) = peek() {
            past.update(|h| {
                h.push(b);
                if h.len() > UNDO {
                    h.remove(0);
                }
            });
            future.update(Vec::clear);
        }
    };
    let travel = move |from: RwSignal<Vec<Board>>, to: RwSignal<Vec<Board>>| {
        let Some(mut b) = from.try_update(Vec::pop).flatten() else { return };
        if let Some(now) = peek() {
            // Le titre n'est pas concerné par l'annulation.
            b.title = now.title.clone();
            to.update(|h| h.push(now));
        }
        change(&mut |x| *x = b.clone());
        ink_rev.update(|r| *r += 1);
        sel.set(None);
    };

    let world = move |x: f64, y: f64| {
        let v = view_.get_untracked();
        ((x - v.x) / v.k, (y - v.y) / v.k)
    };
    let local = move |cx: i32, cy: i32| {
        let r = area.get_untracked().map(|e| e.get_bounding_client_rect());
        r.map(|r| (cx as f64 - r.left(), cy as f64 - r.top())).unwrap_or_default()
    };
    let frame = move || {
        area.get_untracked().map(|e| (e.client_width() as f64, e.client_height() as f64)).unwrap_or((360.0, 600.0))
    };
    let middle = move || {
        let (w, h) = frame();
        world(w / 2.0, h / 2.0)
    };
    let fit_view = move || {
        let (w, h) = frame();
        let v = match peek().as_ref().and_then(bounds) {
            Some((x, y, bw, bh)) => {
                let k = ((w - 40.0) / bw).min((h - 40.0) / bh).clamp(0.15, 1.4);
                View { x: w / 2.0 - (x + bw / 2.0) * k, y: h / 2.0 - (y + bh / 2.0) * k, k }
            }
            None => View { x: w / 2.0, y: h / 2.0, k: 1.0 },
        };
        view_.set(v);
    };
    Effect::new(move |_| {
        if area.get().is_some() {
            // Au prochain affichage, quand la zone a sa taille.
            request_animation_frame(fit_view);
        }
    });
    let zoom = move |cx: f64, cy: f64, by: f64| {
        view_.update(|v| {
            let k = (v.k * by).clamp(0.1, 6.0);
            v.x = cx - (cx - v.x) * k / v.k;
            v.y = cy - (cy - v.y) * k / v.k;
            v.k = k;
        });
    };

    let down = move |e: PointerEvent| {
        if let Some(el) = area.get_untracked() {
            let _ = el.set_pointer_capture(e.pointer_id());
        }
        let (x, y) = local(e.client_x(), e.client_y());
        fingers.update_value(|f| f.push((e.pointer_id(), x, y)));
        let n = fingers.with_value(Vec::len);
        if n >= 2 {
            // Deuxième doigt : on zoome, et le trait commencé par le premier est oublié.
            live.set(None);
            wire.set(None);
            gesture.set_value(Gesture::Pinch);
            return;
        }
        let (wx, wy) = world(x, y);
        let is_pen = e.pointer_type() == "pen";
        if is_pen {
            pen_seen.set_value(true);
        }
        let mut t = tool.get_untracked();
        // Avec un stylet, le doigt et la paume servent seulement à déplacer la vue.
        if pen_seen.get_value() && e.pointer_type() == "touch" && matches!(t, Tool::Pen | Tool::Marker | Tool::Eraser) {
            gesture.set_value(Gesture::Pan);
            return;
        }
        // Bouton d'effacement du stylet.
        if is_pen && e.buttons() & 32 != 0 {
            t = Tool::Eraser;
        }
        let Some(b) = peek() else { return };
        gesture.set_value(match t {
            Tool::Pen | Tool::Marker => {
                sel.set(None);
                let marker = t == Tool::Marker;
                let p = if is_pen { e.pressure() as f64 } else { 0.5 };
                live.set(Some(Stroke {
                    color: color.get_untracked(),
                    size: size.get_untracked() * if marker { 5.0 } else { 1.0 },
                    marker,
                    pts: vec![[wx, wy, p]],
                }));
                Gesture::Draw
            }
            Tool::Eraser => {
                checkpoint();
                Gesture::Erase { changed: false }
            }
            Tool::Arrow => match node_at(&b, wx, wy) {
                Some(from) => {
                    wire.set(Some((from.clone(), wx, wy)));
                    Gesture::Wire { from }
                }
                None => Gesture::Pan,
            },
            Tool::Hand => {
                let k = view_.get_untracked().k;
                if let Some(Target::Node(s)) = sel.get_untracked() {
                    if let Some(n) = b.nodes.iter().find(|n| n.id == s) {
                        let (dx, dy) = (wx - n.x - n.w, wy - n.y - n.h);
                        if dx.hypot(dy) < 24.0 / k {
                            checkpoint();
                            gesture.set_value(Gesture::Resize { id: s, dx, dy });
                            return;
                        }
                    }
                }
                let hit = hit(&b, wx, wy, 14.0 / k);
                let again = hit.is_some() && hit == sel.get_untracked();
                sel.set(hit.clone());
                match hit {
                    Some(Target::Node(nid)) => {
                        let n = b.nodes.iter().find(|n| n.id == nid).unwrap();
                        Gesture::Move { dx: wx - n.x, dy: wy - n.y, id: nid, moved: false, again }
                    }
                    Some(Target::Edge(_)) => {
                        if again {
                            editing.set(true);
                        }
                        Gesture::Pan
                    }
                    None => Gesture::Pan,
                }
            }
        });
        if matches!(gesture.get_value(), Gesture::Erase { .. }) {
            rub(change, gesture, ink_rev, wx, wy, 10.0 / view_.get_untracked().k);
        }
    };

    let moved = move |e: PointerEvent| {
        let (x, y) = local(e.client_x(), e.client_y());
        let Some(i) = fingers.with_value(|f| f.iter().position(|p| p.0 == e.pointer_id())) else { return };
        let old = fingers.get_value();
        fingers.update_value(|f| (f[i].1, f[i].2) = (x, y));
        let (px, py) = (old[i].1, old[i].2);
        let (wx, wy) = world(x, y);
        match gesture.get_value() {
            Gesture::None => {}
            Gesture::Pan => view_.update(|v| {
                v.x += x - px;
                v.y += y - py;
            }),
            Gesture::Pinch => {
                let now = fingers.get_value();
                if now.len() < 2 || i > 1 {
                    return;
                }
                let m = |f: &[(i32, f64, f64)]| ((f[0].1 + f[1].1) / 2.0, (f[0].2 + f[1].2) / 2.0);
                let d = |f: &[(i32, f64, f64)]| (f[0].1 - f[1].1).hypot(f[0].2 - f[1].2).max(1.0);
                let ((ax, ay), (bx, by)) = (m(&old), m(&now));
                view_.update(|v| {
                    v.x += bx - ax;
                    v.y += by - ay;
                });
                zoom(bx, by, d(&now) / d(&old));
            }
            Gesture::Move { id, dx, dy, moved, again } => {
                if !moved {
                    let origin = peek().and_then(|b| b.nodes.iter().find(|n| n.id == id).map(|n| (n.x + dx, n.y + dy)));
                    let far = origin.is_some_and(|(ox, oy)| (wx - ox).hypot(wy - oy) * view_.get_untracked().k > 5.0);
                    if !far {
                        return;
                    }
                    checkpoint();
                    gesture.set_value(Gesture::Move { id: id.clone(), dx, dy, moved: true, again });
                }
                change(&mut |b| {
                    if let Some(n) = b.nodes.iter_mut().find(|n| n.id == id) {
                        (n.x, n.y) = ((wx - dx).round(), (wy - dy).round());
                    }
                });
            }
            Gesture::Resize { id: nid, dx, dy } => {
                a.edit(|p| {
                    let names: Vec<(Id, String)> = p.cards.iter().map(|c| (c.id.clone(), c.name.clone())).collect();
                    let Some(n) = p.board_mut(&id.get_value()).and_then(|b| b.nodes.iter_mut().find(|n| n.id == nid)) else { return };
                    let w = (wx - dx - n.x).max(60.0).round();
                    if n.shape == Shape::Image {
                        // Une image garde ses proportions.
                        n.h = (n.h * w / n.w).round();
                        n.w = w;
                        return;
                    }
                    n.w = w;
                    n.h = (wy - dy - n.y).max(30.0).round();
                    if n.shape != Shape::Frame {
                        let wanted = n.h;
                        let text = names.iter().find(|c| Some(&c.0) == n.card.as_ref()).map(|c| c.1.clone()).unwrap_or(n.text.clone());
                        fit(n, &text);
                        n.h = n.h.max(wanted);
                    }
                });
            }
            Gesture::Draw => live.update(|s| {
                if let Some(s) = s {
                    let p = if e.pointer_type() == "pen" { e.pressure() as f64 } else { 0.5 };
                    s.pts.push([wx, wy, p]);
                }
            }),
            Gesture::Erase { .. } => rub(change, gesture, ink_rev, wx, wy, 10.0 / view_.get_untracked().k),
            Gesture::Wire { from } => wire.set(Some((from, wx, wy))),
        }
    };

    let up = move |e: PointerEvent| {
        let (x, y) = local(e.client_x(), e.client_y());
        fingers.update_value(|f| f.retain(|p| p.0 != e.pointer_id()));
        let (wx, wy) = world(x, y);
        let cancelled = e.type_() == "pointercancel";
        match gesture.get_value() {
            Gesture::Draw => {
                if let Some(mut s) = live.get_untracked().filter(|_| !cancelled) {
                    s.pts = simplify(&s.pts, 0.5 / view_.get_untracked().k);
                    checkpoint();
                    change(&mut |b| b.strokes.push(s.clone()));
                    ink_rev.update(|r| *r += 1);
                }
                live.set(None);
            }
            Gesture::Erase { changed: false } => {
                past.update(|h| drop(h.pop()));
            }
            Gesture::Move { moved: false, again: true, .. } => editing.set(true),
            Gesture::Wire { from } => {
                wire.set(None);
                let to = peek().and_then(|b| node_at(&b, wx, wy)).filter(|t| *t != from && !cancelled);
                if let Some(to) = to {
                    checkpoint();
                    let e = Edge { id: new_id(), from, to, label: String::new() };
                    sel.set(Some(Target::Edge(e.id.clone())));
                    change(&mut |b| b.edges.push(e.clone()));
                    editing.set(true);
                }
            }
            _ => {}
        }
        // Après un zoom, le doigt restant déplace la vue au lieu de dessiner.
        gesture.set_value(if fingers.with_value(Vec::is_empty) { Gesture::None } else { Gesture::Pan });
    };
    let wheel = move |e: WheelEvent| {
        e.prevent_default();
        let (x, y) = local(e.client_x(), e.client_y());
        zoom(x, y, (-e.delta_y() * 0.0015).exp());
    };

    // --- Rendu ---
    let nodes = Memo::new(move |_| {
        let urls = a.urls.get();
        let find = |i: &str| urls.get(i).cloned();
        a.with(|p| p.board(&id.get_value()).map(|b| nodes_svg(p, b, &Paint { css_vars: true, image: &find }))).flatten().unwrap_or_default()
    });
    let paint = || Paint { css_vars: true, image: &|_| None };
    let ink = Memo::new(move |_| {
        ink_rev.track();
        peek().map(|b| strokes_svg(&b, &paint())).unwrap_or_default()
    });
    let drawing = move || live.with(|s| s.as_ref().map(|s| stroke_svg(s, &paint()))).unwrap_or_default();
    let overlay = move || {
        let k = view_.get().k;
        let mut out = String::new();
        a.with(|p| {
            let Some(b) = p.board(&id.get_value()) else { return };
            if let Some(n) = sel.with(|s| b.nodes.iter().find(|n| matches!(s, Some(Target::Node(i)) if *i == n.id)).cloned()) {
                let g = 5.0 / k;
                out += &format!(
                    r#"<g fill="none" stroke="var(--sel)" stroke-width="{0}"><rect x="{1}" y="{2}" width="{3}" height="{4}" rx="{g}" stroke-dasharray="{5}"/><circle cx="{6}" cy="{7}" r="{8}" fill="var(--sel)"/></g>"#,
                    2.0 / k, n.x - g, n.y - g, n.w + 2.0 * g, n.h + 2.0 * g, 6.0 / k, n.x + n.w + g, n.y + n.h + g, 8.0 / k
                );
            }
            if let Some(e) = sel.with(|s| b.edges.iter().find(|e| matches!(s, Some(Target::Edge(i)) if *i == e.id)).cloned()) {
                for n in b.nodes.iter().filter(|n| n.id == e.from || n.id == e.to) {
                    out += &format!(r#"<circle cx="{}" cy="{}" r="{}" fill="var(--sel)"/>"#, n.x + n.w / 2.0, n.y, 6.0 / k);
                }
            }
            if let Some((from, x, y)) = wire.get() {
                if let Some(n) = b.nodes.iter().find(|n| n.id == from) {
                    out += &format!(
                        r#"<path d="M{} {}L{x} {y}" stroke="var(--sel)" stroke-width="{}" stroke-dasharray="{1}"/>"#,
                        n.x + n.w / 2.0, n.y + n.h / 2.0, 3.0 / k
                    );
                }
            }
        });
        out
    };

    // --- Actions ---
    let add_node = move |n: Node| {
        checkpoint();
        tool.set(Tool::Hand);
        sel.set(Some(Target::Node(n.id.clone())));
        change(&mut |b| b.nodes.push(n.clone()));
        adding.set(false);
    };
    let add_shape = move |s: Shape| {
        let (x, y) = middle();
        add_node(new_node(s, x, y, ""));
        editing.set(true);
    };
    let add_image = move |f: web_sys::File| {
        run(async move {
            if let Some((img, w, h)) = a.add_image(f).await {
                let (x, y) = middle();
                let k = 260.0 / w.max(h);
                let mut n = new_node(Shape::Image, x, y, "");
                (n.w, n.h, n.image) = ((w * k).round(), (h * k).round(), Some(img));
                (n.x, n.y) = ((x - n.w / 2.0).round(), (y - n.h / 2.0).round());
                add_node(n);
            }
        })
    };
    let picked = Memo::new(move |_| {
        let t = sel.get()?;
        a.with(|p| {
            let b = p.board(&id.get_value())?;
            match &t {
                Target::Node(i) => b.nodes.iter().find(|n| n.id == *i).map(|n| (n.card.clone(), n.shape, n.color.clone(), true)),
                Target::Edge(i) => b.edges.iter().find(|e| e.id == *i).map(|_| (None, Shape::Box, String::new(), false)),
            }
        })
        .flatten()
    });
    let on_node = move |f: &dyn Fn(&mut Node)| {
        if let Some(Target::Node(i)) = sel.get_untracked() {
            checkpoint();
            change(&mut |b| if let Some(n) = b.nodes.iter_mut().find(|n| n.id == i) { f(n) });
        }
    };
    let drop_sel = move || {
        if let Some(t) = sel.get_untracked() {
            checkpoint();
            change(&mut |b| remove(b, &t));
            sel.set(None);
        }
    };
    let delete = move |_| drop_sel();
    // Raccourcis d'ordinateur, sauf pendant la saisie d'un texte ou dans une feuille ouverte.
    let keys = window_event_listener(leptos::ev::keydown, move |e| {
        let typing = document().active_element().is_some_and(|x| matches!(x.tag_name().as_str(), "INPUT" | "TEXTAREA"));
        if typing || document().query_selector(".sheet").ok().flatten().is_some() {
            return;
        }
        match (e.key().to_lowercase().as_str(), e.ctrl_key() || e.meta_key(), e.shift_key()) {
            ("z", true, false) => travel(past, future),
            ("z", true, true) | ("y", true, _) => travel(future, past),
            ("delete" | "backspace", false, _) => drop_sel(),
            _ => return,
        }
        e.prevent_default();
    });
    on_cleanup(move || keys.remove());
    let twin = move |_| {
        let Some(Target::Node(i)) = sel.get_untracked() else { return };
        if let Some(mut n) = peek().and_then(|b| b.nodes.into_iter().find(|n| n.id == i)) {
            n.id = new_id();
            (n.x, n.y) = (n.x + 24.0, n.y + 24.0);
            add_node(n);
        }
    };
    let save_svg = move |_| {
        let images = a.images.get_untracked();
        let find = |i: &str| images.get(i).cloned();
        let svg = a.peek(|p| p.board(&id.get_value()).map(|b| (b.title.clone(), board_svg(p, b, &Paint { css_vars: false, image: &find })))).flatten();
        if let Some((t, svg)) = svg {
            run(a.save_file(format!("{}.svg", trame_core::export::safe_name(&t)), "image/svg+xml", svg));
        }
    };
    let tool_button = move |t: Tool, ico, label| view! {
        <button aria-label=label aria-pressed=move || (tool.get() == t).to_string() on:click=move |_| {
            // Retoucher un crayon déjà choisi ouvre ses réglages.
            if tool.get_untracked() == t && matches!(t, Tool::Pen | Tool::Marker) { paints.set(true); }
            tool.set(t);
            if t != Tool::Hand { sel.set(None); }
        }>{icon(ico)}</button>
    };
    let hint = move || match tool.get() {
        Tool::Arrow => Some("Glissez d'un élément à l'autre pour les relier"),
        Tool::Eraser => Some("Passez sur un trait pour l'effacer"),
        _ => None,
    };

    view! {
        <header class="bar">
            <button class="ico" aria-label="Retour" on:click=move |_| a.back()>{icon("back")}</button>
            <input id="board-title" type="text" autocomplete="off" aria-label="Titre de la planche" placeholder="Titre" prop:value=start.title.clone()
                on:input=move |e| { let v = event_target_value(&e); change(&mut |b| b.title = v.clone()) } />
            <button class="ico" aria-label="Annuler" disabled=move || past.with(Vec::is_empty) on:click=move |_| travel(past, future)>{icon("undo")}</button>
            <button class="ico" aria-label="Rétablir" disabled=move || future.with(Vec::is_empty) on:click=move |_| travel(future, past)>{icon("redo")}</button>
            <button class="ico" aria-label="Options" on:click=move |_| menu.set(true)>{icon("more")}</button>
        </header>
        <div class="canvas" node_ref=area
            on:pointerdown=down on:pointermove=moved on:pointerup=up on:pointercancel=up on:wheel=wheel
            style=move || { let v = view_.get(); let s = 24.0 * v.k * if v.k < 0.5 { 4.0 } else { 1.0 }; format!("background-size:{s}px {s}px;background-position:{}px {}px", v.x, v.y) }>
            <svg width="100%" height="100%">
                <g transform=move || { let v = view_.get(); format!("translate({} {}) scale({})", v.x, v.y, v.k) }>
                    <g inner_html=move || nodes.get()></g>
                    <g inner_html=move || ink.get()></g>
                    <g inner_html=drawing></g>
                    <g inner_html=overlay></g>
                </g>
            </svg>
            {move || hint().map(|h| view! { <p class="hint">{h}</p> })}
        </div>
        <Show when=move || picked.get().is_some()>
            <div class="context" role="toolbar" aria-label="Élément choisi">
                {move || picked.get().map(|(card, shape, _, node)| view! {
                    {card.clone().map(|c| view! { <button on:click=move |_| a.page(Page::Card(c.clone()))>{icon("world")}"Ouvrir"</button> })}
                    {card.is_none().then(|| view! { <button on:click=move |_| editing.set(true)>{icon("text")}"Texte"</button> })}
                    {(node && card.is_none() && shape != Shape::Image).then(|| view! { <button on:click=move |_| editing.set(true)>{icon("marker")}"Style"</button> })}
                    {node.then(|| view! { <button on:click=twin>{icon("copy")}"Copier"</button> })}
                    <button on:click=delete>{icon("trash")}"Effacer"</button>
                })}
            </div>
        </Show>
        <div class="tools" role="toolbar" aria-label="Outils">
            {tool_button(Tool::Hand, "hand", "Déplacer et choisir")}
            {tool_button(Tool::Pen, "pen", "Stylo")}
            {tool_button(Tool::Marker, "marker", "Feutre")}
            {tool_button(Tool::Eraser, "eraser", "Gomme")}
            {tool_button(Tool::Arrow, "arrow", "Flèche")}
            <button class="paint" aria-label="Couleur et épaisseur" on:click=move |_| paints.set(true)>
                <i style=move || format!("background:var(--{});--d:{}px", color.get(), 8.0 + size.get() * 1.4)></i>
            </button>
            <button class="quick" aria-label="Ajouter un élément" on:click=move |_| adding.set(true)>{icon("plus")}</button>
        </div>

        <Sheet open=paints title="Couleur et épaisseur">
            <div class="colors">
                {COLORS.map(|(k, _)| view! {
                    <button style=format!("background:var(--{k})") aria-label=k aria-pressed=move || (color.get() == k).to_string() on:click=move |_| {
                        color.set(k.into());
                        if !matches!(tool.get_untracked(), Tool::Pen | Tool::Marker) { tool.set(Tool::Pen); }
                    }></button>
                }).collect_view()}
            </div>
            <div class="sizes">
                {[2.0, 4.0, 7.0, 12.0].map(|s| view! {
                    <button aria-label=format!("Épaisseur {s}") aria-pressed=move || (size.get() == s).to_string() on:click=move |_| size.set(s)>
                        <i style=format!("height:{s}px")></i>
                    </button>
                }).collect_view()}
            </div>
        </Sheet>
        <Sheet open=adding title="Ajouter à la planche">
            <div class="choices">
                <button on:click=move |_| { adding.set(false); picking.set(true); }><b>"Fiche"</b><small>"Personnage, lieu… avec ses liens"</small></button>
                <button on:click=move |_| add_shape(Shape::Note)><b>"Note"</b><small>"Papier de couleur"</small></button>
                <button on:click=move |_| add_shape(Shape::Box)><b>"Case"</b><small>"Une étape, un élément"</small></button>
                <button on:click=move |_| add_shape(Shape::Diamond)><b>"Choix"</b><small>"Un embranchement"</small></button>
                <button on:click=move |_| add_shape(Shape::Text)><b>"Titre"</b><small>"Texte sans cadre"</small></button>
                <button on:click=move |_| add_shape(Shape::Frame)><b>"Cadre"</b><small>"Plan de storyboard légendé"</small></button>
                <FileButton accept="image/*" on=add_image><b>"Image"</b><small>"Photo ou référence"</small></FileButton>
            </div>
        </Sheet>
        <Sheet open=picking title="Poser une fiche">
            <CardPicker on=move |c: Id| {
                let (x, y) = middle();
                if let Some(n) = a.peek(|p| card_node(p, &c, x, y)) {
                    add_node(n);
                    // Les liens déjà connus avec les fiches présentes apparaissent tout seuls.
                    a.edit(|p| {
                        if let Some(mut b) = p.board(&id.get_value()).cloned() {
                            sync_relations(p, &mut b);
                            *p.board_mut(&id.get_value()).unwrap() = b;
                        }
                    });
                }
                picking.set(false);
            } />
        </Sheet>
        <Sheet open=editing title="Modifier">
            {move || sel.get().map(|t| view! { <EditTarget board=id.get_value() target=t before=Callback::new(move |_| checkpoint()) /> })}
            {move || picked.get().filter(|p| p.3 && p.0.is_none() && p.1 != Shape::Image).map(|(_, shape, _, _)| view! {
                <ColorRow value=Signal::derive(move || picked.get().map(|p| p.2).unwrap_or_default()) on=move |c: String| on_node(&|n| n.color = c.clone()) />
                <div class="chips">
                    {[(Shape::Box, "Case"), (Shape::Pill, "Bulle"), (Shape::Diamond, "Choix"), (Shape::Note, "Note"), (Shape::Text, "Titre")].map(|(s, l)| view! {
                        <button class="chip" aria-pressed=(shape == s).to_string() on:click=move |_| on_node(&|n| { n.shape = s; let t = n.text.clone(); fit(n, &t); })>{l}</button>
                    }).collect_view()}
                </div>
            })}
        </Sheet>
        <Sheet open=menu title="Planche">
            <div class="rows">
                <button class="row" on:click=move |_| { fit_view(); menu.set(false); }>{icon("fit")}<span><b>"Tout voir"</b></span></button>
                <button class="row" on:click=move |_| {
                    checkpoint();
                    let n = a.edit(|p| {
                        let mut b = p.board(&id.get_value()).cloned()?;
                        let n = sync_relations(p, &mut b);
                        *p.board_mut(&id.get_value())? = b;
                        Some(n)
                    }).flatten().unwrap_or(0);
                    a.say(if n == 0 { "Tous les liens sont déjà là".to_string() } else { format!("{} depuis les fiches", plural(n, "lien ajouté", "liens ajoutés")) });
                    menu.set(false);
                }>{icon("arrow")}<span><b>"Ajouter les liens des fiches"</b><small>"Entre les fiches posées sur cette planche"</small></span></button>
                <button class="row" on:click=save_svg>{icon("image")}<span><b>"Enregistrer en image SVG"</b></span></button>
                <button class="row danger" on:click=move |_| { a.back(); a.delete(&id.get_value()); }>{icon("trash")}<span><b>"Mettre à la corbeille"</b></span></button>
            </div>
        </Sheet>
    }
    .into_any()
}

fn rub(
    change: impl Fn(&mut dyn FnMut(&mut Board)),
    gesture: StoredValue<Gesture>,
    rev: RwSignal<u32>,
    x: f64,
    y: f64,
    r: f64,
) {
    let mut hit = false;
    change(&mut |b| hit |= erase(b, x, y, r));
    if hit {
        gesture.set_value(Gesture::Erase { changed: true });
        rev.update(|v| *v += 1);
    }
}

#[component]
fn EditTarget(board: Id, target: Target, before: Callback<()>) -> impl IntoView {
    let a = app();
    let (label, hint, value) = a
        .peek(|p| {
            let b = p.board(&board)?;
            Some(match &target {
                Target::Node(i) => ("Texte", "", b.nodes.iter().find(|n| n.id == *i)?.text.clone()),
                Target::Edge(i) => ("Sur la flèche", "aime, mène à, si oui…", b.edges.iter().find(|e| e.id == *i)?.label.clone()),
            })
        })
        .flatten()
        .unwrap_or_default();
    // Toute la saisie compte pour une seule étape d'annulation.
    let first = StoredValue::new(true);
    let write = move |v: String| {
        if first.get_value() {
            before.run(());
            first.set_value(false);
        }
        a.edit(|p| {
            let Some(b) = p.board_mut(&board) else { return };
            match &target {
                Target::Node(i) => {
                    if let Some(n) = b.nodes.iter_mut().find(|n| n.id == *i) {
                        fit(n, &v);
                        n.text = v;
                    }
                }
                Target::Edge(i) => {
                    if let Some(e) = b.edges.iter_mut().find(|e| e.id == *i) {
                        e.label = v;
                    }
                }
            }
        });
    };
    view! { <Field id="node-text" label=label hint=hint value=value on=write /> }
}
