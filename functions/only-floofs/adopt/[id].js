// Cloudflare Pages Function: server-renders a shared adoptable pet page for
// dumhawk.com/only-floofs/adopt/{id} with rich Open Graph, Twitter, and JSON-LD
// metadata so shelters sharing on Instagram, TikTok, X, iMessage, and Facebook
// get a crisp preview card with the pet's photo, breed, age, and shelter city.
//
// Unlike personal pet posts (where city is hidden on web for owner privacy),
// shelter adoption listings intentionally display the shelter's public city and
// state because local discoverability helps animals get adopted faster.

const API = "https://d36iyq17my087a.cloudfront.net";
const APP_ID = "6781334218";
const SITE = "https://dumhawk.com";
const ICON = "https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/1f/13/e1/1f13e100-24bd-728e-a871-36814f0c9526/AppIcon-0-0-1x_U007epad-0-1-85-220.png/120x120bb.jpg";

function storeUrls(campaign) {
  const tags = new URLSearchParams({
    utm_source: "dumhawk", utm_medium: "referral", utm_campaign: campaign,
  });
  const play = new URL("https://play.google.com/store/apps/details?id=com.onlyfloofs.app");
  for (const [k, v] of tags) play.searchParams.set(k, v);
  play.searchParams.set("referrer", tags.toString());
  return {
    ios: `https://apps.apple.com/app/apple-store/id${APP_ID}?pt=126899949&ct=${campaign}&mt=8`,
    android: play.href,
  };
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ldJson = (o) => JSON.stringify(o)
  .replace(/</g, "\\u003c")
  .replace(/>/g, "\\u003e")
  .replace(/&/g, "\\u0026");

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

function statusMeta(status) {
  if (status === "adopted") return { label: "Adopted 🎉", bg: "#124234", fg: "#5EF0B7" };
  if (status === "pending") return { label: "Adoption Pending", bg: "#4C3712", fg: "#FFD166" };
  return { label: "Available for Adoption", bg: "#17345E", fg: "#7AC7FF" };
}

export function renderAdoptPage(listing, canonical) {
  const stores = storeUrls("adopt_share");
  const name = listing?.name || "Adoptable Floof";
  const breed = listing?.primaryBreed || cap(listing?.species || "pet");
  const age = listing?.ageLabel || cap(listing?.ageBucket || "");
  const sex = listing?.sex && listing.sex !== "unknown" ? cap(listing.sex) : "";
  const size = listing?.size ? cap(listing.size) : "";
  const place = [listing?.city, listing?.region].filter(Boolean).join(", ");
  const orgName = listing?.rescue?.orgName || "Verified Rescue";
  const story = String(listing?.story || "").trim();
  const photo = listing?.imageURL || listing?.thumbURL || `${SITE}/assets/floofs/loki-main.jpg`;
  const video = listing?.videoURL || null;
  const st = statusMeta(listing?.status || "available");

  const facts = [age, sex, size, breed].filter(Boolean).join(" · ");
  const title = listing
    ? `Adopt ${name}${place ? ` in ${place}` : ""} · ${orgName} | Only Floofs`
    : "Adopt a Shelter Pet on Only Floofs";
  const cardTitle = listing
    ? `${listing.status === "adopted" ? "Adopted 🎉 " : "Adopt "}${name}${place ? ` (${place})` : ""}`
    : "Adopt a Shelter Pet on Only Floofs";
  const desc = listing
    ? `${facts}${place ? ` in ${place}` : ""}. Verified rescue listing from ${orgName} on Only Floofs.${story ? ` ${story.slice(0, 140)}` : ""}`
    : "Browse verified shelter and rescue pets with real videos, transparent home compatibility, and direct shelter contact on Only Floofs.";

  const pills = [];
  if (listing?.goodWithKids === "yes") pills.push("Good with kids");
  if (listing?.goodWithDogs === "yes") pills.push("Good with dogs");
  if (listing?.goodWithCats === "yes") pills.push("Good with cats");
  if (listing?.apartmentOk === "yes") pills.push("Apartment friendly");
  if (listing?.houseTrained) pills.push("House trained");
  if (listing?.vaccinated) pills.push("Vaccinated");
  if (listing?.spayedNeutered) pills.push("Spayed / Neutered");
  if (listing?.fosterNeeded) pills.push("Foster needed");
  if (listing?.feeWaived) pills.push("Adoption fee waived");
  else if (typeof listing?.feeAmount === "number") pills.push(`$${listing.feeAmount} adoption fee`);
  if (listing?.bondedWithName) pills.push(`Bonded with ${listing.bondedWithName}`);

  const ctaUrl = listing?.applyURL || (listing?.contactEmail ? `mailto:${listing.contactEmail}?subject=${encodeURIComponent(`Adoption inquiry for ${name}`)}` : null);

  const schema = listing ? {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: title,
    url: canonical,
    description: desc,
    image: photo,
    publisher: { "@type": "Organization", name: orgName },
  } : null;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
<meta name="robots" content="${listing ? "index,follow" : "noindex,follow"}" />
<link rel="canonical" href="${esc(canonical)}" />
<meta name="apple-itunes-app" content="app-id=${APP_ID}, app-argument=${esc(canonical)}" />
<meta property="og:site_name" content="Only Floofs" />
<meta property="og:type" content="website" />
<meta property="og:url" content="${esc(canonical)}" />
<meta property="og:title" content="${esc(cardTitle)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:image" content="${esc(photo)}" />
${video ? `<meta property="og:video" content="${esc(video)}" /><meta property="og:video:type" content="video/mp4" />` : ""}
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(cardTitle)}" />
<meta name="twitter:description" content="${esc(desc)}" />
<meta name="twitter:image" content="${esc(photo)}" />
${schema ? `<script type="application/ld+json">${ldJson(schema)}</script>` : ""}
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0B1224; color: #F5F7FF; line-height: 1.5; }
  .wrap { max-width: 560px; margin: 0 auto; padding: 18px 16px 48px; }
  .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; text-decoration: none; color: #F5F7FF; }
  .brand img { width: 34px; height: 34px; border-radius: 9px; }
  .brand strong { font-size: 16px; }
  .card { background: #141F3A; border: 1px solid rgba(255,255,255,0.09); border-radius: 22px; overflow: hidden; box-shadow: 0 20px 50px rgba(0,0,0,0.45); }
  .hero { position: relative; background: #0E172E; }
  .hero img, .hero video { display: block; width: 100%; max-height: 460px; object-fit: cover; }
  .status { position: absolute; top: 14px; left: 14px; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; letter-spacing: 0.2px; }
  .body { padding: 18px; }
  h1 { margin: 0 0 6px; font-size: 28px; line-height: 1.15; }
  .meta { color: #B9C7E8; font-size: 15px; margin: 0 0 12px; }
  .org { display: flex; align-items: center; gap: 8px; padding: 10px 12px; background: rgba(255,255,255,0.05); border-radius: 12px; margin-bottom: 14px; font-size: 14px; }
  .verified { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #154B3E; color: #5EF0B7; font-size: 11px; font-weight: 700; }
  .pills { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
  .pill { padding: 5px 10px; border-radius: 999px; background: rgba(122,199,255,0.12); color: #D9EBFF; font-size: 12px; font-weight: 600; }
  .story { font-size: 15px; color: #E4ECFF; white-space: pre-line; margin: 0 0 18px; }
  .cta { display: block; width: 100%; text-align: center; padding: 14px 18px; border-radius: 14px; background: linear-gradient(135deg, #FF4D86, #FF7A45); color: #fff; font-weight: 700; font-size: 16px; text-decoration: none; margin-bottom: 12px; }
  .stores { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 12px; }
  .store { display: block; text-align: center; padding: 11px 12px; border-radius: 12px; background: #1E2E52; color: #F5F7FF; font-weight: 600; font-size: 14px; text-decoration: none; border: 1px solid rgba(255,255,255,0.1); }
  .foot { margin-top: 14px; font-size: 12px; color: #8D9EC4; text-align: center; }
</style>
</head>
<body>
  <div class="wrap">
    <a class="brand" href="${SITE}/only-floofs/">
      <img src="${ICON}" alt="Only Floofs" />
      <strong>Only Floofs · Adopt a Pet</strong>
    </a>
    <article class="card">
      <div class="hero">
        ${video
          ? `<video src="${esc(video)}" poster="${esc(photo)}" controls playsinline muted loop></video>`
          : `<img src="${esc(photo)}" alt="${esc(`Adopt ${name}, ${breed}`)}" />`}
        <span class="status" style="background:${st.bg};color:${st.fg};">${esc(st.label)}</span>
      </div>
      <div class="body">
        <h1>${esc(name)}</h1>
        <p class="meta">${esc([facts, place].filter(Boolean).join(" · "))}</p>
        <div class="org">
          <span class="verified">Verified Rescue</span>
          <span>${esc(orgName)}</span>
        </div>
        ${pills.length ? `<div class="pills">${pills.map((p) => `<span class="pill">${esc(p)}</span>`).join("")}</div>` : ""}
        ${story ? `<p class="story">${esc(story)}</p>` : ""}
        ${ctaUrl && listing?.status !== "adopted"
          ? `<a class="cta" href="${esc(ctaUrl)}" rel="noopener noreferrer">Ask about ${esc(name)}</a>`
          : ""}
        <div class="stores">
          <a class="store" href="${esc(stores.ios)}">Open in iOS App</a>
          <a class="store" href="${esc(stores.android)}">Open in Android App</a>
        </div>
        <p class="foot">Only Floofs provides a listing venue for verified rescues and shelters. Adoption applications and fees are handled directly with ${esc(orgName)}.</p>
      </div>
    </article>
  </div>
</body>
</html>`;
}

export async function onRequestGet({ params, request }) {
  const id = String(params?.id || "").trim();
  const canonical = new URL(request.url);
  canonical.search = "";
  let listing = null;
  if (id) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await fetch(`${API}/adoptions/${encodeURIComponent(id)}`, {
          headers: { Accept: "application/json" },
        });
        if (r.ok) {
          const data = await r.json();
          listing = data?.listing || null;
          break;
        }
        if (r.status === 404) break;
      } catch { /* retry once */ }
    }
  }
  return new Response(renderAdoptPage(listing, canonical.href), {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": listing ? "public, max-age=120, s-maxage=120" : "no-store",
    },
  });
}
