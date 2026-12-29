// Cloudflare Pages Function: serves https://dumhawk.com/sitemap.xml
//
// Why: the site had no sitemap, so Google had no map of the Only Floofs pages or
// the per-pet share pages — a big reason nothing was getting indexed. This
// generates one dynamically: the static marketing/legal pages plus every public
// pet (pulled live from the feed API), each as /only-floofs/p/{id}.
//
// Route: a file named  functions/sitemap.xml.js  is served at  /sitemap.xml .
// Deploy: drop this in the GitHub repo Cloudflare Pages builds dumhawk.com from.
// The copy in the Only-Paws repo (infra/cloudflare/...) is the source of record.
//
// NOTE on robots.txt: if Cloudflare's "Manage robots.txt" (AI Crawl Control) is
// enabled for the zone, it serves /robots.txt at the edge and overrides any file
// in the repo. Make sure that managed robots.txt allows `search` and add this
// sitemap, OR disable the managed feature so functions/robots.txt.js is served.

const SITE = "https://dumhawk.com";
const API = "https://d36iyq17my087a.cloudfront.net";

// Static pages worth indexing, with a rough priority + change cadence.
const STATIC = [
  // The brand/root page: thin but real, and the crawl entry point.
  { loc: `${SITE}/`, priority: "0.5", changefreq: "monthly" },
  { loc: `${SITE}/paws-vs-claws/`, priority: "0.8", changefreq: "monthly" },
  { loc: `${SITE}/paws-vs-claws/play/`, priority: "0.8", changefreq: "monthly" },
  { loc: `${SITE}/paws-vs-claws/daily/`, priority: "0.9", changefreq: "daily" },
  { loc: `${SITE}/paws-vs-claws/privacy`, priority: "0.2", changefreq: "monthly" },
  { loc: `${SITE}/support`, priority: "0.4", changefreq: "monthly" },
  { loc: `${SITE}/only-floofs/`, priority: "1.0", changefreq: "daily" },
  { loc: `${SITE}/only-floofs/match/`, priority: "0.8", changefreq: "monthly" },
  { loc: `${SITE}/only-floofs/es/duelos/`, priority: "0.8", changefreq: "monthly" },
  { loc: `${SITE}/sobremesa/`, priority: "0.8", changefreq: "monthly" },
  { loc: `${SITE}/only-floofs/cats`, priority: "0.9", changefreq: "daily" },
  { loc: `${SITE}/only-floofs/dogs`, priority: "0.9", changefreq: "daily" },
  { loc: `${SITE}/not-only-paws`, priority: "0.8", changefreq: "weekly" },
  // Winners pages: fresh daily/twice-weekly content, strong crawl magnets.
  { loc: `${SITE}/only-floofs/pet-of-the-day`, priority: "0.9", changefreq: "daily" },
  { loc: `${SITE}/only-floofs/funny`, priority: "0.8", changefreq: "daily" },
  { loc: `${SITE}/only-floofs/kittens`, priority: "0.8", changefreq: "daily" },
  { loc: `${SITE}/only-floofs/puppies`, priority: "0.8", changefreq: "daily" },
  { loc: `${SITE}/only-floofs/top-floofs`, priority: "0.8", changefreq: "daily" },
  { loc: `${SITE}/only-floofs/champions`, priority: "0.8", changefreq: "weekly" },
  // Extensionless canonical URLs: Cloudflare 301-redirects the .html versions to
  // these, so listing .html made Google report "Page with redirect."
  { loc: `${SITE}/only-floofs/support`, priority: "0.3", changefreq: "monthly" },
  { loc: `${SITE}/only-floofs/privacy`, priority: "0.2", changefreq: "yearly" },
  { loc: `${SITE}/only-floofs/terms`, priority: "0.2", changefreq: "yearly" },
  { loc: `${SITE}/only-floofs/child-safety`, priority: "0.2", changefreq: "yearly" },
  // Critter Derby: Pet Marble Run marketing, Twitch OBS Studio, Settle It! picker & privacy.
  { loc: `${SITE}/critter-derby/`, priority: "0.9", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/play/`, priority: "0.9", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/zh-cn/`, priority: "0.8", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/zh-tw/`, priority: "0.8", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/ja/`, priority: "0.8", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/ko/`, priority: "0.8", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/es/`, priority: "0.8", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/pt-br/`, priority: "0.8", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/de/`, priority: "0.8", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/fr/`, priority: "0.8", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/nl/`, priority: "0.8", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/twitch/`, priority: "0.8", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/settle-it/`, priority: "0.8", changefreq: "weekly" },
  { loc: `${SITE}/critter-derby/privacy/`, priority: "0.2", changefreq: "yearly" },
  // Graftborn: Walk, Hatch, Battle
  { loc: `${SITE}/graftborn/`, priority: "1.0", changefreq: "weekly" },
  { loc: `${SITE}/graftborn/support`, priority: "0.3", changefreq: "monthly" },
  { loc: `${SITE}/graftborn/privacy`, priority: "0.2", changefreq: "yearly" },
  { loc: `${SITE}/graftborn/terms`, priority: "0.2", changefreq: "yearly" },
];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slugify = (s) => String(s ?? "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

async function fetchPosts(limit = 2000) {
  // Page through the public feed until we run out or hit the cap. Keeps the
  // sitemap bounded so the function never runs long.
  const out = new Map();
  const PAGE = 100;
  for (let offset = 0; offset < limit; offset += PAGE) {
    let batch;
    try {
      const r = await fetch(`${API}/feed?limit=${PAGE}&offset=${offset}`, { cf: { cacheTtl: 300 } });
      if (!r.ok) break;
      batch = await r.json();
    } catch { break; }
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const p of batch) {
      if (p?.id && !p.isPrivate && !p.pet?.isPrivate) out.set(String(p.id), p);
    }
    if (batch.length < PAGE) break;
  }
  return out.values();
}

export const onRequestGet = async () => {
  const posts = await fetchPosts();
  const urls = [];

  for (const s of STATIC) {
    urls.push(`<url><loc>${esc(s.loc)}</loc><changefreq>${s.changefreq}</changefreq><priority>${s.priority}</priority></url>`);
  }
  const breedCount = new Map();
  const speciesCount = new Map();
  for (const p of posts) {
    const loc = `${SITE}/only-floofs/p/${encodeURIComponent(p.id)}`;
    const date = p.createdAt ? new Date(p.createdAt) : null;
    const lastmod = date && Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
    // Image extension: hand Google the actual pet photo for each page so the
    // cute cats/dogs surface in Image search, not just the web page.
    // Full-size first: Google Images prefers large images; thumb is the fallback.
    const img = p.imageURL || p.thumbURL || p.pet?.avatarURL || null;
    const petName = p.pet?.name || p.name || "";
    const imgXml = img
      ? `<image:image><image:loc>${esc(img)}</image:loc>${petName ? `<image:title>${esc(petName)} on Only Floofs</image:title>` : ""}</image:image>`
      : "";
    // Match the public profile page's indexability check. A photo with no
    // caption, breed or bio can still contribute to an eligible gallery.
    if (String(p.caption || "").trim() || p.pet?.breed || String(p.pet?.bio || "").trim()) urls.push(
      `<url><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}<changefreq>weekly</changefreq><priority>0.6</priority>${imgXml}</url>`
    );
    const breed = p.pet?.breed || p.breed;
    if (breed) { const s = slugify(breed); if (s) breedCount.set(s, (breedCount.get(s) || 0) + 1); }
    const sp = String(p.species || p.pet?.species || "").toLowerCase();
    if (sp && sp !== "cat" && sp !== "dog" && sp !== "other") { const ss = slugify(sp); if (ss) speciesCount.set(ss, (speciesCount.get(ss) || 0) + 1); }
  }

  // Breed gallery pages, but only breeds with enough photos to be a real page
  // (the breed function noindexes thin ones anyway; keep them out of the sitemap).
  for (const [slug, n] of breedCount) {
    if (n < 3) continue;
    urls.push(`<url><loc>${esc(`${SITE}/only-floofs/breed/${slug}`)}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>`);
  }
  // Per-species "animals" pages (reptiles, birds, …) with enough photos.
  for (const [slug, n] of speciesCount) {
    if (n < 3) continue;
    urls.push(`<url><loc>${esc(`${SITE}/only-floofs/animals/${slug}`)}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>`);
  }

  // Place pages (cute pets in {city/state}) with enough photos to be real.
  try {
    const r = await fetch(`${API}/leaderboards?index=1`, { cf: { cacheTtl: 3600 } });
    if (r.ok) {
      const places = (await r.json()).places || [];
      const seenPlaces = new Set();
      for (const pl of places) {
        if ((pl.count || 0) < 3) continue;
        const s2 = slugify(pl.name);
        if (!s2 || seenPlaces.has(s2)) continue;
        seenPlaces.add(s2);
        urls.push(`<url><loc>${esc(`${SITE}/only-floofs/in/${s2}`)}</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>`);
      }
    }
  } catch {}

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.join("\n")}
</urlset>`;

  return new Response(xml, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=600, s-maxage=3600",
    },
  });
};
