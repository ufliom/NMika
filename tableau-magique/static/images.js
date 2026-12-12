/* Recherche d'illustrations libres sur Wikipédia / Wikimedia Commons.
   Pas de clé d'API nécessaire ; on garde le lien vers la source (crédit). */
(function () {
  const cache = new Map();

  async function fetchJson(url, ms = 6000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  // Article Wikipédia le plus pertinent qui possède une image principale.
  async function fromWikipedia(lang, query) {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*` +
      `&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=5` +
      `&prop=pageimages&piprop=thumbnail&pithumbsize=1000&redirects=1`;
    const data = await fetchJson(url);
    const pages = Object.values((data.query && data.query.pages) || {})
      .sort((a, b) => (a.index || 0) - (b.index || 0));
    const hit = pages.find((p) => p.thumbnail && p.thumbnail.source && !/logo|flag|drapeau/i.test(p.thumbnail.source));
    if (!hit) return null;
    return {
      url: hit.thumbnail.source,
      credit: `Wikipédia · ${hit.title}`,
      link: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, "_"))}`,
    };
  }

  async function fromCommons(query) {
    const url = "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*" +
      `&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(query + " filetype:bitmap")}&gsrlimit=5` +
      "&prop=imageinfo&iiprop=url&iiurlwidth=1000";
    const data = await fetchJson(url);
    const pages = Object.values((data.query && data.query.pages) || {})
      .sort((a, b) => (a.index || 0) - (b.index || 0));
    const hit = pages.find((p) => p.imageinfo && p.imageinfo[0] && p.imageinfo[0].thumburl);
    if (!hit) return null;
    return {
      url: hit.imageinfo[0].thumburl,
      credit: "Wikimedia Commons",
      link: hit.imageinfo[0].descriptionurl,
    };
  }

  async function find(query) {
    query = (query || "").trim();
    // Une page Claude (artifact) ne peut pas charger d'images extérieures : illustration de secours.
    if (!query || (window.TMAI && window.TMAI.inArtifact)) return null;
    if (cache.has(query)) return cache.get(query);
    const job = (async () => {
      for (const attempt of [() => fromWikipedia("fr", query), () => fromWikipedia("en", query), () => fromCommons(query)]) {
        try {
          const res = await attempt();
          if (res) return res;
        } catch (e) { /* source suivante */ }
      }
      return null;
    })();
    cache.set(query, job);
    return job;
  }

  window.TMImages = { find };
})();
