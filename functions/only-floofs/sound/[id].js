// Cloudflare Pages Function: server-renders a shared Sound Page for
// dumhawk.com/only-floofs/sound/{id} with Open Graph tags, inline looping
// Zoomie preview, clip grid, and store badges.
//
// Deploy: functions/only-floofs/sound/[id].js in fordhamt/dumhawk.

import { shareKey, visible, publicPost, shareResponse } from "../_public-share.js";

const API = "https://d36iyq17my087a.cloudfront.net";
const APP_ID = "6781334218";
const SITE = "https://dumhawk.com";
const ICON = "https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/1f/13/e1/1f13e100-24bd-728e-a871-36814f0c9526/AppIcon-0-0-1x_U007epad-0-1-85-220.png/120x120bb.jpg";
const BADGE = "https://tools.applemediaservices.com/api/badges/download-on-the-app-store/black/en-us?size=250x83";
const PLAY_BADGE = "https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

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

function renderPage(sound, canonical) {
  const clips = Array.isArray(sound?.clips) ? sound.clips : [];
  const lead = clips[0] || null;
  const title = sound?.title || "Original sound";
  const petName = sound?.petName || lead?.pet?.name || "";
  const count = Number(sound?.count || clips.length || 0);
  const previewVideo = lead?.clipBrandURL || lead?.clipURL || null;
  const poster = lead?.imageURL || lead?.thumbURL || `${SITE}/assets/floofs/loki-main.jpg`;
  const ogImg = lead?.cardURL || poster;

  const pageTitle = `${title} on Only Floofs`;
  const cardTitle = `🎵 ${title} on Only Floofs`;
  const desc = count > 0
    ? `${count} Zoomie${count === 1 ? "" : "s"} using ${title}${petName ? ` started by ${petName}` : ""} on Only Floofs.`
    : "Watch and remix trending pet Zoomies sounds on Only Floofs.";

  const stores = storeUrls("of_sound");
  const storeHtml = `<div class="stores"><a class="store" id="app-store-link" href="${esc(stores.ios)}" aria-label="Download Only Floofs on the App Store"><img src="${BADGE}" alt="Download on the App Store"></a>`
    + `<a class="store" id="play-store-link" href="${esc(stores.android)}" aria-label="Get Only Floofs on Google Play"><img src="${PLAY_BADGE}" alt="Get it on Google Play" style="height:60px;margin:-10px 0"></a></div>`;

  const gridHtml = clips.length > 1 ? `<div class="grid">${clips.slice(0, 6).map((c) => {
    const thumb = c.thumbURL || c.imageURL;
    if (!thumb) return "";
    return `<a class="tile" href="/only-floofs/p/${esc(encodeURIComponent(c.id))}" title="${esc(c.pet?.name || "Zoomie")}"><img loading="lazy" src="${esc(thumb)}" alt="${esc(c.pet?.name || "Zoomie")}"><span class="play">▶</span></a>`;
  }).join("")}</div>` : "";

  return `<!DOCTYPE html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<link rel="icon" href="${SITE}/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${ICON}">
<title>${esc(pageTitle)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${clips.length ? "index,follow" : "noindex,follow"}">
<link rel="canonical" href="${esc(canonical)}">
<meta name="apple-itunes-app" content="app-id=${APP_ID}, app-clip-bundle-id=com.onlyfloofs.app.Clip, app-argument=${esc(canonical)}">
<meta property="og:site_name" content="Only Floofs">
<meta property="og:title" content="${esc(cardTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="${previewVideo ? "video.other" : "website"}">
<meta property="og:image" content="${esc(ogImg)}">
${previewVideo ? `<meta property="og:video" content="${esc(previewVideo)}">
<meta property="og:video:secure_url" content="${esc(previewVideo)}">
<meta property="og:video:type" content="video/mp4">
<meta property="og:video:width" content="1080">
<meta property="og:video:height" content="1920">
` : ""}<meta property="og:url" content="${esc(canonical)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(cardTitle)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(ogImg)}">
<style>
*{box-sizing:border-box}html,body{margin:0;min-height:100%}
body{font:16px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#f2f2f7;
 background:
  radial-gradient(900px 500px at 50% -10%, rgba(219,62,177,.24), transparent 60%),
  radial-gradient(700px 460px at 50% 4%, rgba(65,182,230,.16), transparent 55%),
  #0b0b0f;
 min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px}
.card{min-width:0;overflow-wrap:anywhere;width:100%;max-width:380px;text-align:center}
.brand{display:inline-flex;align-items:center;gap:9px;margin-bottom:14px}
.brand img{width:30px;height:30px;border-radius:8px}
.brand span{font-size:16px;font-weight:800;letter-spacing:.2px;color:#fff}
.header{display:flex;align-items:center;gap:14px;text-align:left;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:14px;margin-bottom:14px}
.wave{width:56px;height:56px;border-radius:14px;background:linear-gradient(135deg,#DB3EB1,#41B6E6);display:flex;align-items:center;justify-content:center;font-size:24px;flex:0 0 auto}
h1{font-size:18px;font-weight:800;margin:0 0 2px;color:#fff}
.meta{margin:0;font-size:13px;color:#b9b3c7}
.count{margin:2px 0 0;font-size:12.5px;font-weight:700;color:#1FEFC0}
.frame{position:relative;border-radius:22px;overflow:hidden;border:1px solid rgba(255,255,255,.1);background:#000;box-shadow:0 22px 54px rgba(0,0,0,.5)}
video{display:block;width:100%;aspect-ratio:9/16;max-height:66vh;object-fit:contain;background:#000}
.unmute{position:absolute;top:12px;right:12px;z-index:2;border:1px solid rgba(255,255,255,.25);background:rgba(15,15,22,.72);color:#fff;font:600 13px/1 -apple-system,BlinkMacSystemFont,sans-serif;padding:8px 12px;border-radius:999px;cursor:pointer}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:14px}
.tile{position:relative;display:block;aspect-ratio:9/16;border-radius:10px;overflow:hidden;background:#16161f}
.tile img{width:100%;height:100%;object-fit:cover;display:block}
.play{position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.65);color:#fff;font-size:10px;padding:2px 6px;border-radius:999px}
.stores{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;margin-top:18px}
.store{display:inline-block;line-height:0}
.store img{height:48px;width:auto}
.sub{margin:12px 0 0;color:#9a93ad;font-size:12.5px}
</style></head><body><main class="card">
  <div class="brand"><img src="${ICON}" alt="" width="30" height="30"><span>Only Floofs</span></div>
  <div class="header">
    <div class="wave" aria-hidden="true">🎵</div>
    <div>
      <h1>${esc(title)}</h1>
      ${petName ? `<p class="meta">Started by ${esc(petName)}</p>` : ""}
      <p class="count">${count} Zoomie${count === 1 ? "" : "s"}</p>
    </div>
  </div>
  ${previewVideo ? `<div class="frame"><video id="sound-video" src="${esc(previewVideo)}" poster="${esc(poster)}" autoplay muted loop playsinline></video><button type="button" hidden id="unmute-btn" class="unmute">Tap for sound</button></div>` : ""}
  ${gridHtml}
  ${storeHtml}
  <p class="sub">Open Only Floofs to use this sound in your own Zoomie.</p>
</main><script>(function(){var v=document.getElementById("sound-video"),b=document.getElementById("unmute-btn");if(v&&b){b.hidden=false;var sync=function(){b.textContent=v.muted?"Tap for sound":"Sound on";};b.addEventListener("click",function(){v.muted=!v.muted;if(!v.muted){v.play().catch(function(){});}sync();});sync();}var ref=new URLSearchParams(location.search).get("ref");if(!ref||!/^[A-Z0-9]{4,12}$/i.test(ref))return;ref=ref.toUpperCase();var play=document.getElementById("play-store-link");if(play){var url=new URL(play.href);var data=new URLSearchParams(url.searchParams.get("referrer")||"");data.set("ref",ref);url.searchParams.set("referrer",data.toString());play.href=url.toString();}})();</script></body></html>`;
}

export async function onRequest(context) {
  const slug = shareKey(context.params?.id);
  const canonical = `${SITE}/only-floofs/sound/${encodeURIComponent(slug)}`;
  let sound = null;
  if (slug) {
    for (let attempt = 0; attempt < 2 && !sound; attempt++) {
      try {
        const res = await fetch(`${API}/sounds/${encodeURIComponent(slug)}`, {
          headers: { accept: "application/json" },
        });
        if (res.ok) sound = await res.json();
      } catch { /* retry once */ }
    }
  }
  if (!slug || !visible(sound) || shareKey(sound.id) !== slug ||
      !Array.isArray(sound.clips)) return shareResponse();
  const clips = sound.clips.filter(c => publicPost(c) && c.kind === "clip" &&
    shareKey(c.soundId) === slug && (c.clipBrandURL || c.clipURL));
  // Title, creator and preview all derive from the original lead.
  if (!clips.length || clips[0] !== sound.clips[0]) return shareResponse();
  const count = clips.length === sound.clips.length ? sound.count : clips.length;
  return shareResponse(renderPage({...sound, clips, count}, canonical));
}
