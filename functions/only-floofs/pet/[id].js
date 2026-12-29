// Cloudflare Pages Function: server-renders a shared pet profile page for
// dumhawk.com/only-floofs/pet/{id} with rich Open Graph / Twitter cards,
// ProfilePage JSON-LD, top photos/Zoomies preview grid, and store badges.
//
// Deploy: functions/only-floofs/pet/[id].js in fordhamt/dumhawk.

const API = "https://d36iyq17my087a.cloudfront.net";
const APP_ID = "6781334218";
const APPSTORE = `https://apps.apple.com/app/only-floofs/id${APP_ID}`;
const SITE = "https://dumhawk.com";
const ICON = "https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/1f/13/e1/1f13e100-24bd-728e-a871-36814f0c9526/AppIcon-0-0-1x_U007epad-0-1-85-220.png/120x120bb.jpg";
const BADGE = "https://tools.applemediaservices.com/api/badges/download-on-the-app-store/black/en-us?size=250x83";
const PLAY_BADGE = "https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ldJson = (o) => JSON.stringify(o)
  .replace(/</g, "\\u003c")
  .replace(/>/g, "\\u003e")
  .replace(/&/g, "\\u0026");

function storeUrls(campaign) {
  const tags = new URLSearchParams({
    utm_source: "dumhawk", utm_medium: "referral", utm_campaign: campaign,
  });
  const play = new URL("https://play.google.com/store/apps/details?id=com.onlyfloofs.app");
  for (const [key, value] of tags) play.searchParams.set(key, value);
  play.searchParams.set("referrer", tags.toString());
  return {
    ios: "https://apps.apple.com/app/apple-store/id" + APP_ID + "?pt=126899949&ct=" + campaign + "&mt=8",
    android: play.href,
  };
}

function renderPage(profile, canonical) {
  const pet = profile?.pet || null;
  const posts = Array.isArray(profile?.posts) ? profile.posts : [];
  const isPublic = profile?.visibility === "public" || (pet && !pet.isPrivate && posts.length > 0);
  const name = pet?.name || "A floof";
  const breed = pet?.breed || "";
  const species = pet?.species || "";
  const bio = String(pet?.bio || "").trim();
  const hearts = Number(pet?.totalHearts || 0).toLocaleString();
  const followers = Number(pet?.followers || 0).toLocaleString();
  const lead = posts[0] || null;
  const avatar = pet?.avatarURL || lead?.thumbURL || lead?.imageURL || `${SITE}/assets/floofs/loki-main.jpg`;
  const ogImg = lead?.cardURL || pet?.avatarURL || lead?.imageURL || `${SITE}/assets/floofs/loki-main.jpg`;

  const subtitle = [breed, species].filter(Boolean).join(" · ");
  const pageTitle = pet && isPublic
    ? `${name}${breed ? ` (${breed})` : ""} on Only Floofs`
    : "Only Floofs · Where pets become famous";
  const cardTitle = pet && isPublic
    ? `Follow ${name} on Only Floofs 🐾`
    : "Only Floofs · Where pets become famous";
  const desc = pet && isPublic
    ? (bio
        ? `${bio} · ${hearts} hearts and ${followers} followers on Only Floofs.`
        : `Meet ${name}${breed ? `, a ${breed}` : ""} on Only Floofs. ${hearts} hearts and ${followers} followers.`)
    : "Meet the internet's cutest pets on Only Floofs. Heart your favorites, follow the floofs you love, and share your own.";

  const robots = pet && isPublic ? "index,follow" : "noindex,follow";
  const stores = storeUrls("of_pet");
  const storeHtml = `<div class="stores"><a class="store" id="app-store-link" href="${esc(stores.ios)}" aria-label="Download Only Floofs on the App Store"><img src="${BADGE}" alt="Download on the App Store"></a>`
    + `<a class="store" id="play-store-link" href="${esc(stores.android)}" aria-label="Get Only Floofs on Google Play"><img src="${PLAY_BADGE}" alt="Get it on Google Play" style="height:60px;margin:-10px 0"></a></div>`;

  const ld = pet && isPublic ? {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "url": canonical,
    "mainEntity": {
      "@type": "Thing",
      "name": name,
      "image": avatar,
      ...(bio ? { "description": bio } : {}),
    },
    "isPartOf": {
      "@type": "MobileApplication",
      "name": "Only Floofs",
      "installUrl": APPSTORE,
    },
  } : null;

  const gridHtml = posts.length ? `<div class="grid">${posts.slice(0, 6).map((p) => {
    const thumb = p.thumbURL || p.imageURL;
    if (!thumb) return "";
    const isClip = p.kind === "clip";
    return `<a class="tile" href="/only-floofs/p/${esc(encodeURIComponent(p.id))}" title="${esc(p.caption || name)}"><img loading="lazy" src="${esc(thumb)}" alt="${esc(name)} on Only Floofs">${isClip ? `<span class="play">▶</span>` : ""}</a>`;
  }).join("")}</div>` : "";

  const bodyCard = pet && isPublic ? `
  <div class="card">
    <div class="brand"><img src="${ICON}" alt="" width="30" height="30"><span>Only Floofs</span></div>
    <div class="hero">
      <img class="avatar" src="${esc(avatar)}" alt="${esc(name)}" width="108" height="108">
      <h1>${esc(name)}</h1>
      ${subtitle ? `<p class="tag">${esc(subtitle)}</p>` : ""}
      ${bio ? `<p class="bio">${esc(bio)}</p>` : ""}
      <div class="stats">
        <div><b>${hearts}</b><span>Hearts</span></div>
        <div><b>${followers}</b><span>Followers</span></div>
        <div><b>${posts.length}</b><span>Posts</span></div>
      </div>
    </div>
    ${gridHtml}
    ${storeHtml}
    <p class="sub">Open in Only Floofs to follow ${esc(name)} and send hearts.</p>
  </div>` : `
  <div class="card">
    <div class="brand"><img src="${ICON}" alt="" width="30" height="30"><span>Only Floofs</span></div>
    <div class="hero">
      <h1>${pet?.isPrivate ? `${esc(name)} is private` : "Meet the cutest pets on the internet"}</h1>
      <p class="bio">${pet?.isPrivate ? "Open Only Floofs to view approved followers and public floofs." : "Heart your favorites, follow the floofs you love, and share your own."}</p>
    </div>
    ${storeHtml}
  </div>`;

  return `<!DOCTYPE html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<link rel="icon" href="${SITE}/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${ICON}">
<title>${esc(pageTitle)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${robots}">
<link rel="canonical" href="${esc(canonical)}">
<meta name="apple-itunes-app" content="app-id=${APP_ID}, app-clip-bundle-id=com.onlyfloofs.app.Clip, app-argument=${esc(canonical)}">
<meta property="og:site_name" content="Only Floofs">
<meta property="og:title" content="${esc(cardTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="profile">
<meta property="og:image" content="${esc(ogImg)}">
<meta property="og:url" content="${esc(canonical)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(cardTitle)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(ogImg)}">
${ld ? `<script type="application/ld+json">${ldJson(ld)}</script>` : ""}
<style>
*{box-sizing:border-box}html,body{margin:0;min-height:100%}
body{font:16px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#f2f2f7;
 background:
  radial-gradient(900px 500px at 50% -10%, rgba(219,62,177,.24), transparent 60%),
  radial-gradient(700px 460px at 50% 4%, rgba(65,182,230,.16), transparent 55%),
  #0b0b0f;
 min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px}
.card{width:100%;max-width:380px;text-align:center}
.brand{display:inline-flex;align-items:center;gap:9px;margin-bottom:16px}
.brand img{width:30px;height:30px;border-radius:8px}
.brand span{font-size:16px;font-weight:800;letter-spacing:.2px;color:#fff}
.hero{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:24px;padding:22px 18px;box-shadow:0 22px 54px rgba(0,0,0,.45)}
.avatar{width:108px;height:108px;border-radius:999px;object-fit:cover;border:3px solid #1FEFC0;box-shadow:0 10px 30px rgba(31,239,192,.25)}
h1{font-size:26px;font-weight:800;letter-spacing:-.3px;margin:12px 0 4px;color:#fff}
.tag{margin:0 0 8px;color:#1FEFC0;font-size:13px;font-weight:700}
.bio{margin:0 0 14px;color:#cbc6da;font-size:14px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08)}
.stats b{display:block;font-size:18px;font-weight:800;color:#fff}
.stats span{font-size:12px;color:#9a93ad}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:14px}
.tile{position:relative;display:block;aspect-ratio:1/1;border-radius:12px;overflow:hidden;background:#16161f}
.tile img{width:100%;height:100%;object-fit:cover;display:block}
.play{position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.65);color:#fff;font-size:10px;padding:2px 6px;border-radius:999px}
.stores{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;margin-top:18px}
.store{display:inline-block;line-height:0}
.store img{height:48px;width:auto}
.sub{margin:12px 0 0;color:#9a93ad;font-size:12.5px}
</style></head><body><main>${bodyCard}</main><script>(function(){var ref=new URLSearchParams(location.search).get("ref");if(!ref||!/^[A-Z0-9]{4,12}$/i.test(ref))return;ref=ref.toUpperCase();var play=document.getElementById("play-store-link");if(play){var url=new URL(play.href);var data=new URLSearchParams(url.searchParams.get("referrer")||"");data.set("ref",ref);url.searchParams.set("referrer",data.toString());play.href=url.toString();}})();</script></body></html>`;
}

export async function onRequest(context) {
  const id = decodeURIComponent(String(context.params?.id || "")).trim();
  const canonical = `${SITE}/only-floofs/pet/${encodeURIComponent(id)}`;
  let profile = null;
  if (id) {
    for (let attempt = 0; attempt < 2 && !profile; attempt++) {
      try {
        const res = await fetch(`${API}/pets/${encodeURIComponent(id)}?v=2`, {
          headers: { accept: "application/json" },
        });
        if (res.ok) profile = await res.json();
      } catch { /* retry once */ }
    }
  }
  const cacheable = !!(profile?.pet && profile?.visibility === "public");
  return new Response(renderPage(profile, canonical), {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": cacheable ? "public, max-age=300" : "no-store",
    },
  });
}
