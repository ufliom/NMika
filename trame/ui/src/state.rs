//! État de l'application : projet ouvert, navigation, enregistrement automatique.

use crate::store;
use gloo_timers::future::TimeoutFuture;
use leptos::prelude::*;
use leptos::task::spawn_local;
use std::collections::BTreeMap;
use trame_core::ai::Proposal;
use trame_core::export::{self, Format};
use trame_core::*;
use wasm_bindgen::{JsCast, JsValue};
use wasm_bindgen_futures::JsFuture;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tab {
    Concept,
    Story,
    World,
    Boards,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Page {
    Tab(Tab),
    Scene(Id),
    Card(Id),
    Board(Id),
    Search,
    Trash,
    Gaps,
    Ai,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Route {
    Home,
    Project(Id, Page),
}

impl Route {
    pub fn parse(hash: &str) -> Route {
        let mut it = hash.trim_start_matches('#').split('-');
        let (Some("p"), Some(id)) = (it.next(), it.next()) else { return Route::Home };
        let page = match (it.next(), it.next()) {
            (Some("recit"), _) => Page::Tab(Tab::Story),
            (Some("univers"), _) => Page::Tab(Tab::World),
            (Some("planches"), _) => Page::Tab(Tab::Boards),
            (Some("recherche"), _) => Page::Search,
            (Some("corbeille"), _) => Page::Trash,
            (Some("questions"), _) => Page::Gaps,
            (Some("ia"), _) => Page::Ai,
            (Some("s"), Some(x)) => Page::Scene(x.into()),
            (Some("f"), Some(x)) => Page::Card(x.into()),
            (Some("b"), Some(x)) => Page::Board(x.into()),
            _ => Page::Tab(Tab::Concept),
        };
        Route::Project(id.into(), page)
    }

    fn hash(&self) -> String {
        match self {
            Route::Home => "#".into(),
            Route::Project(id, page) => {
                let end = match page {
                    Page::Tab(Tab::Concept) => String::new(),
                    Page::Tab(Tab::Story) => "-recit".into(),
                    Page::Tab(Tab::World) => "-univers".into(),
                    Page::Tab(Tab::Boards) => "-planches".into(),
                    Page::Search => "-recherche".into(),
                    Page::Trash => "-corbeille".into(),
                    Page::Gaps => "-questions".into(),
                    Page::Ai => "-ia".into(),
                    Page::Scene(x) => format!("-s-{x}"),
                    Page::Card(x) => format!("-f-{x}"),
                    Page::Board(x) => format!("-b-{x}"),
                };
                format!("#p-{id}{end}")
            }
        }
    }

    fn parent(&self) -> Route {
        match self {
            Route::Project(id, page) => {
                let tab = match page {
                    Page::Scene(_) => Tab::Story,
                    Page::Card(_) => Tab::World,
                    Page::Board(_) => Tab::Boards,
                    Page::Search | Page::Trash | Page::Gaps | Page::Ai => Tab::Concept,
                    Page::Tab(_) => return Route::Home,
                };
                Route::Project(id.clone(), Page::Tab(tab))
            }
            Route::Home => Route::Home,
        }
    }
}

#[derive(Clone, PartialEq)]
pub struct Meta {
    pub id: Id,
    /// Id commun aux copies du même projet sur plusieurs appareils.
    pub root: Id,
    pub title: String,
    pub kind: ProjectKind,
    pub color: String,
    pub updated: f64,
    pub words: usize,
    pub cards: usize,
    pub boards: usize,
}

impl From<&Project> for Meta {
    fn from(p: &Project) -> Meta {
        Meta {
            id: p.id.clone(),
            root: p.root().to_string(),
            title: p.title.clone(),
            kind: p.kind,
            color: p.color.clone(),
            updated: p.updated,
            words: p.words(),
            cards: p.cards.len(),
            boards: p.boards.len(),
        }
    }
}

#[derive(Clone, PartialEq)]
pub struct Incoming {
    pub project: Project,
    pub images: BTreeMap<Id, String>,
    /// Copie déjà présente sur cet appareil.
    pub twin: Meta,
}

#[derive(Clone)]
pub struct Toast {
    pub text: String,
    pub undo: bool,
}

#[derive(Clone, Copy)]
pub struct App {
    pub ready: RwSignal<bool>,
    pub metas: RwSignal<Vec<Meta>>,
    pub project: RwSignal<Option<Project>>,
    /// Images du projet ouvert, encodées (pour l'export)…
    pub images: RwSignal<BTreeMap<Id, String>>,
    /// …et leurs adresses blob: (pour l'affichage).
    pub urls: RwSignal<BTreeMap<Id, String>>,
    pub route: RwSignal<Route>,
    pub toast: RwSignal<Option<Toast>>,
    /// Sauvegarde lue, en attente de « remplacer » ou « garder les deux ».
    pub incoming: RwSignal<Option<Incoming>>,
    /// Change à chaque modification ; sert à n'enregistrer qu'après une pause.
    edits: StoredValue<u64>,
    saved: StoredValue<u64>,
    toasts: StoredValue<u64>,
    depth: StoredValue<u32>,
}

pub fn app() -> App {
    expect_context::<App>()
}

fn js_str(e: JsValue) -> String {
    e.as_string().unwrap_or_else(|| format!("{e:?}"))
}

fn project_key(id: &str) -> String {
    format!("p/{id}")
}

fn image_key(project: &str, id: &str) -> String {
    format!("a/{project}/{id}")
}

impl App {
    pub fn new() -> App {
        App {
            ready: RwSignal::new(false),
            metas: RwSignal::new(vec![]),
            project: RwSignal::new(None),
            images: RwSignal::new(BTreeMap::new()),
            urls: RwSignal::new(BTreeMap::new()),
            route: RwSignal::new(Route::parse(&location().hash().unwrap_or_default())),
            toast: RwSignal::new(None),
            incoming: RwSignal::new(None),
            edits: StoredValue::new(0),
            saved: StoredValue::new(0),
            toasts: StoredValue::new(0),
            depth: StoredValue::new(0),
        }
    }

    pub async fn boot(self) {
        match self.load_metas().await {
            Ok(()) => {
                let seen = store::get("seen").await.ok().flatten().is_some();
                if self.metas.with_untracked(Vec::is_empty) && !seen {
                    let p = trame_core::sample::sample();
                    self.add_project(p, BTreeMap::new()).await;
                    let _ = store::put("seen", "1").await;
                }
            }
            Err(e) => self.say(format!("Le stockage est inaccessible : rien ne sera gardé. ({e})")),
        }
        self.open_route().await;
        self.ready.set(true);
    }

    async fn load_metas(self) -> Result<(), String> {
        let mut metas = vec![];
        let mut broken = 0;
        for key in store::keys("p/").await? {
            match store::get(&key).await?.map(|s| serde_json::from_str::<Project>(&s)) {
                Some(Ok(p)) => metas.push(Meta::from(&p)),
                // On n'y touche pas : le fichier reste récupérable.
                Some(Err(_)) => broken += 1,
                None => {}
            }
        }
        metas.sort_by(|a, b| b.updated.total_cmp(&a.updated));
        self.metas.set(metas);
        if broken > 0 {
            self.say(format!("{broken} projet(s) illisible(s). Les fichiers sont conservés."));
        }
        Ok(())
    }

    /// Charge le projet demandé par l'adresse s'il n'est pas déjà ouvert.
    pub async fn open_route(self) {
        let Route::Project(id, _) = self.route.get_untracked() else { return };
        if self.project.with_untracked(|p| p.as_ref().is_some_and(|p| p.id == id)) {
            return;
        }
        self.flush().await;
        let loaded = match store::get(&project_key(&id)).await {
            Ok(Some(s)) => serde_json::from_str::<Project>(&s).ok(),
            _ => None,
        };
        let Some(p) = loaded else {
            self.say("Ce projet est introuvable.");
            self.swap(Route::Home);
            return;
        };
        let mut images = BTreeMap::new();
        for i in p.used_images() {
            if let Ok(Some(data)) = store::get(&image_key(&id, &i)).await {
                images.insert(i, data);
            }
        }
        self.show(p, images);
    }

    fn show(self, p: Project, images: BTreeMap<Id, String>) {
        self.urls.with_untracked(|u| u.values().for_each(|u| drop(web_sys::Url::revoke_object_url(u))));
        self.urls.set(images.iter().filter_map(|(k, v)| Some((k.clone(), blob_url(v)?))).collect());
        self.images.set(images);
        self.project.set(Some(p));
    }

    // --- Navigation -----------------------------------------------------

    pub fn go(self, r: Route) {
        if self.route.get_untracked() == r {
            return;
        }
        self.depth.update_value(|d| *d += 1);
        if let Ok(h) = window().history() {
            let _ = h.push_state_with_url(&JsValue::NULL, "", Some(&r.hash()));
        }
        self.route.set(r);
        spawn_local(self.open_route());
    }

    /// Change d'écran sans ajouter d'étape au bouton retour (onglets).
    pub fn swap(self, r: Route) {
        if let Ok(h) = window().history() {
            let _ = h.replace_state_with_url(&JsValue::NULL, "", Some(&r.hash()));
        }
        self.route.set(r);
    }

    pub fn page(self, page: Page) {
        if let Some(id) = self.peek(|p| p.id.clone()) {
            self.go(Route::Project(id, page));
        }
    }

    pub fn tab(self, tab: Tab) {
        if let Some(id) = self.peek(|p| p.id.clone()) {
            self.swap(Route::Project(id, Page::Tab(tab)));
        }
    }

    pub fn back(self) {
        if self.depth.get_value() > 0 {
            let _ = window().history().and_then(|h| h.back());
        } else {
            self.swap(self.route.get_untracked().parent());
        }
    }

    /// Bouton retour du téléphone ou de l'app.
    pub fn popped(self) {
        self.depth.update_value(|d| *d = d.saturating_sub(1));
        self.route.set(Route::parse(&location().hash().unwrap_or_default()));
        spawn_local(self.open_route());
    }

    // --- Projet ouvert --------------------------------------------------

    pub fn with<T>(self, f: impl FnOnce(&Project) -> T) -> Option<T> {
        self.project.with(|p| p.as_ref().map(f))
    }

    pub fn peek<T>(self, f: impl FnOnce(&Project) -> T) -> Option<T> {
        self.project.with_untracked(|p| p.as_ref().map(f))
    }

    pub fn edit<T>(self, f: impl FnOnce(&mut Project) -> T) -> Option<T> {
        let mut out = None;
        self.project.update(|p| {
            if let Some(p) = p {
                out = Some(f(p));
                p.updated = js_sys::Date::now();
            }
        });
        self.edits.update_value(|e| *e += 1);
        let now = self.edits.get_value();
        spawn_local(async move {
            TimeoutFuture::new(600).await;
            if self.edits.get_value() == now {
                self.flush().await;
            }
        });
        out
    }

    /// Comme `edit`, quand le résultat n'intéresse personne.
    pub fn mutate<T>(self, f: impl FnOnce(&mut Project) -> T) {
        let _ = self.edit(f);
    }

    /// Enregistre tout de suite s'il y a des changements.
    pub async fn flush(self) {
        let now = self.edits.get_value();
        if self.saved.get_value() == now {
            return;
        }
        let Some((id, json, meta)) =
            self.peek(|p| (p.id.clone(), serde_json::to_string(p).expect("projet sérialisable"), Meta::from(p)))
        else {
            return;
        };
        self.saved.set_value(now);
        self.metas.update(|m| {
            m.retain(|x| x.id != id);
            m.insert(0, meta);
        });
        if let Err(e) = store::put(&project_key(&id), &json).await {
            // Remet « à enregistrer » pour réessayer à la prochaine modification.
            self.saved.set_value(now.wrapping_sub(1));
            self.say(format!("Enregistrement impossible : {e}"));
        }
    }

    pub async fn add_project(self, mut p: Project, images: BTreeMap<Id, String>) -> Id {
        let now = js_sys::Date::now();
        p.updated = now;
        if p.created == 0.0 {
            p.created = now;
        }
        let id = p.id.clone();
        for (k, v) in &images {
            if let Err(e) = store::put(&image_key(&id, k), v).await {
                self.say(format!("Image non enregistrée : {e}"));
            }
        }
        let json = serde_json::to_string(&p).expect("projet sérialisable");
        if let Err(e) = store::put(&project_key(&id), &json).await {
            self.say(format!("Enregistrement impossible : {e}"));
        }
        self.flush().await;
        self.metas.update(|m| m.insert(0, Meta::from(&p)));
        self.show(p, images);
        id
    }

    pub async fn delete_project(self, id: Id) {
        // Plus rien à enregistrer : une sauvegarde en attente recréerait le projet.
        self.saved.set_value(self.edits.get_value());
        // Efface d'abord, affiche ensuite : l'écran ne doit pas annoncer une suppression non faite.
        if let Err(e) = store::del(&project_key(&id)).await {
            self.say(format!("Suppression impossible : {e}"));
            return;
        }
        self.swap(Route::Home);
        self.project.set(None);
        self.metas.update(|m| m.retain(|x| x.id != id));
        self.say("Projet supprimé");
        for prefix in [format!("a/{id}/"), format!("r/{id}/")] {
            for k in store::keys(&prefix).await.unwrap_or_default() {
                let _ = store::del(&k).await;
            }
        }
    }

    pub fn delete(self, id: &str) {
        if self.edit(|p| p.delete(id)) == Some(true) {
            self.notify("Mis à la corbeille", true);
        }
    }

    pub fn undo_delete(self) {
        self.edit(|p| p.restore(p.trash.len().saturating_sub(1)));
        self.toast.set(None);
    }

    pub fn empty_trash(self) {
        self.edit(|p| p.trash.clear());
        let Some((pid, used)) = self.peek(|p| (p.id.clone(), p.used_images())) else { return };
        spawn_local(async move {
            let prefix = format!("a/{pid}/");
            for k in store::keys(&prefix).await.unwrap_or_default() {
                if !used.contains(&k[prefix.len()..]) {
                    let _ = store::del(&k).await;
                }
            }
        });
    }

    // --- Images et fichiers ----------------------------------------------

    /// Réduit une image choisie par l'utilisateur et l'ajoute au projet. Rend (id, largeur, hauteur).
    pub async fn add_image(self, file: web_sys::File) -> Option<(Id, f64, f64)> {
        let pid = self.peek(|p| p.id.clone())?;
        match shrink(&file).await {
            Ok((data, w, h)) => {
                let id = new_id();
                if let Err(e) = store::put(&image_key(&pid, &id), &data).await {
                    self.say(format!("Image non enregistrée : {e}"));
                }
                if let Some(u) = blob_url(&data) {
                    self.urls.update(|m| drop(m.insert(id.clone(), u)));
                }
                self.images.update(|m| drop(m.insert(id.clone(), data)));
                Some((id, w, h))
            }
            Err(_) => {
                self.say("Cette image ne peut pas être lue.");
                None
            }
        }
    }

    pub async fn import(self, file: web_sys::File) {
        let text = JsFuture::from(file.text()).await.ok().and_then(|t| t.as_string()).unwrap_or_default();
        match export::import(&text) {
            Ok((project, images)) => {
                let twin = self.metas.with_untracked(|m| m.iter().find(|m| m.root == project.root()).cloned());
                match twin {
                    Some(twin) => self.incoming.set(Some(Incoming { project, images, twin })),
                    None => self.open_import(project, images).await,
                }
            }
            Err(e) => self.say(e),
        }
    }

    async fn open_import(self, p: Project, images: BTreeMap<Id, String>) {
        let id = self.add_project(p, images).await;
        self.go(Route::Project(id, Page::Tab(Tab::Concept)));
    }

    /// Termine un import en attente. Remplacer garde l'id local, donc les propositions déjà reçues.
    pub async fn finish_import(self, replace: bool) {
        let Some(Incoming { mut project, images, twin }) = self.incoming.get_untracked() else { return };
        self.incoming.set(None);
        if replace {
            // Une sauvegarde en attente de l'ancienne copie écraserait la nouvelle.
            self.saved.set_value(self.edits.get_value());
            self.project.set(None);
            project.id = twin.id.clone();
            self.metas.update(|m| m.retain(|x| x.id != twin.id));
        } else {
            // Deux copies distinctes : elles ne doivent plus être confondues ensuite.
            project.origin = project.id.clone();
        }
        self.open_import(project, images).await;
    }

    // --- Propositions de l'IA (déposées par le connecteur, sur ordinateur) ---

    pub async fn proposals(self) -> Vec<Proposal> {
        let Some(pid) = self.peek(|p| p.id.clone()) else { return vec![] };
        let mut out = vec![];
        for k in store::keys(&format!("r/{pid}/")).await.unwrap_or_default() {
            if let Some(x) = store::get(&k).await.ok().flatten().and_then(|s| serde_json::from_str(&s).ok()) {
                out.push(x);
            }
        }
        out
    }

    pub async fn close_proposal(self, x: Proposal, keep: bool) {
        let Some(pid) = self.peek(|p| p.id.clone()) else { return };
        if keep {
            self.mutate(|p| trame_core::ai::accept(p, &x));
            self.flush().await;
        }
        if let Err(e) = store::del(&format!("r/{pid}/{}", x.id)).await {
            self.say(format!("Proposition non retirée : {e}"));
        }
    }

    pub fn render(self, f: Format) -> Option<(String, String)> {
        let images = self.images.get_untracked();
        self.peek(|p| (export::file_name(p, f), export::render(p, &images, f)))
    }

    pub async fn save_file(self, name: String, mime: &'static str, content: String) {
        if store::in_app() {
            match store::invoke("export_file", &[("name", &name), ("content", &content)]).await {
                Ok(v) if v.as_bool() == Some(true) => self.say("Fichier enregistré"),
                Ok(_) => {}
                Err(e) => self.say(format!("Export impossible : {e}")),
            }
            return;
        }
        let made = (|| {
            let opts = web_sys::BlobPropertyBag::new();
            opts.set_type(mime);
            let blob = web_sys::Blob::new_with_str_sequence_and_options(&js_sys::Array::of1(&content.into()), &opts)?;
            let url = web_sys::Url::create_object_url_with_blob(&blob)?;
            let a: web_sys::HtmlAnchorElement = document().create_element("a")?.unchecked_into();
            a.set_href(&url);
            a.set_download(&name);
            a.click();
            Ok::<_, JsValue>(url)
        })();
        match made {
            Ok(url) => {
                TimeoutFuture::new(10_000).await;
                let _ = web_sys::Url::revoke_object_url(&url);
            }
            Err(e) => self.say(format!("Export impossible : {}", js_str(e))),
        }
    }

    pub async fn copy(self, text: String) {
        match JsFuture::from(window().navigator().clipboard().write_text(&text)).await {
            Ok(_) => self.say("Copié"),
            Err(_) => self.say("La copie a été refusée par le téléphone."),
        }
    }

    // --- Messages ---------------------------------------------------------

    pub fn say(self, text: impl Into<String>) {
        self.notify(text, false);
    }

    fn notify(self, text: impl Into<String>, undo: bool) {
        self.toast.set(Some(Toast { text: text.into(), undo }));
        self.toasts.update_value(|t| *t += 1);
        let n = self.toasts.get_value();
        spawn_local(async move {
            TimeoutFuture::new(6000).await;
            if self.toasts.get_value() == n {
                self.toast.set(None);
            }
        });
    }
}

const MAX_SIDE: f64 = 1280.0;

async fn shrink(file: &web_sys::File) -> Result<(String, f64, f64), JsValue> {
    let bmp: web_sys::ImageBitmap =
        JsFuture::from(window().create_image_bitmap_with_blob(file)?).await?.unchecked_into();
    let (w, h) = (bmp.width() as f64, bmp.height() as f64);
    let k = (MAX_SIDE / w.max(h)).min(1.0);
    let (w, h) = ((w * k).round().max(1.0), (h * k).round().max(1.0));
    let canvas: web_sys::HtmlCanvasElement = document().create_element("canvas")?.unchecked_into();
    canvas.set_width(w as u32);
    canvas.set_height(h as u32);
    let ctx: web_sys::CanvasRenderingContext2d =
        canvas.get_context("2d")?.ok_or(JsValue::NULL)?.unchecked_into();
    // Le JPEG n'a pas de transparence : sans fond blanc elle deviendrait noire.
    ctx.set_fill_style_str("#fff");
    ctx.fill_rect(0.0, 0.0, w, h);
    ctx.draw_image_with_image_bitmap_and_dw_and_dh(&bmp, 0.0, 0.0, w, h)?;
    Ok((canvas.to_data_url_with_type_and_encoder_options("image/jpeg", &0.82.into())?, w, h))
}

fn blob_url(data: &str) -> Option<String> {
    let (head, body) = data.split_once(',')?;
    let bin = window().atob(body).ok()?;
    let bytes: Vec<u8> = bin.chars().map(|c| c as u8).collect();
    let opts = web_sys::BlobPropertyBag::new();
    opts.set_type(head.strip_prefix("data:")?.split(';').next()?);
    let parts = js_sys::Array::of1(&js_sys::Uint8Array::from(&bytes[..]));
    let blob = web_sys::Blob::new_with_u8_array_sequence_and_options(&parts, &opts).ok()?;
    web_sys::Url::create_object_url_with_blob(&blob).ok()
}
