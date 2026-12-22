// Imported by the public collection pages only. Keep post and referral routing separate.
export const APP_ID = "6781334218";
export const APPSTORE = `https://apps.apple.com/app/only-floofs/id${APP_ID}`;
export const PLAY = "https://play.google.com/store/apps/details?id=com.onlyfloofs.app";
const APPLE_BADGE = "https://tools.applemediaservices.com/api/badges/download-on-the-app-store/black/en-us?size=250x83";
const PLAY_BADGE = "https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png";

// Only fixed campaign labels reach the stores. Never include page paths, user IDs or search text.
function playLink(campaign) {
  const tags = new URLSearchParams({
    utm_source: "dumhawk", utm_medium: "referral", utm_campaign: campaign,
  });
  const url = new URL(PLAY);
  for (const [key, value] of tags) url.searchParams.set(key, value);
  url.searchParams.set("referrer", tags.toString());
  return url.href.replaceAll("&", "&amp;");
}

export const discoveryCSS = `
.cta{margin:4px 0 18px}
.cta .download{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:4px 0 8px}
.download a{display:flex;align-items:center;min-height:44px;color:#fff}
.download img{display:block;height:40px;width:auto}
.download .play{height:62px;margin:-9px -8px}
.download button{min-height:44px;padding:0 14px;border:1px solid #9980ce;border-radius:24px;background:#241d38;color:#f6efff;font:inherit;font-size:14px;font-weight:650;cursor:pointer}
.download button:not([hidden]){display:inline-flex;align-items:center;gap:8px}
.download button:hover{background:#342851}
.download :focus-visible{outline:3px solid #c8f4ff;outline-offset:3px}
.cta .reply{display:block;color:#c9c6d4;font-size:14px;overflow-wrap:anywhere;user-select:text}
.reply:not(:empty){margin:0 0 8px}
@media(max-width:360px){.cta .download{gap:8px}.download .play{height:60px;margin:-8px -9px}}
`;

export function discovery(kind, canPick) {
  const winners = kind === "winners";
  const campaign = kind === "predict" ? "of_predict" : winners ? "of_winners" : "of_gallery";
  const ios = `href="${APPSTORE}?pt=126899949&amp;ct=${campaign}&amp;mt=8" data-apple-friend="${APPSTORE}?pt=126899949&amp;ct=${campaign}_shared&amp;mt=8"`;
  const android = `href="${playLink(campaign)}" data-friend="${playLink(campaign + "_shared")}"`;
  const question = winners ? "Who would you crown?" : "Which pet would you pick?";
  const button = canPick ? `
    <button type="button" id="ask-friend" hidden data-question="${question}">
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2"/></svg>
      <span>Ask a friend</span>
    </button>` : "";
  return {
    controls: `<div class="download">
      <a ${ios} aria-label="Download Only Floofs on the App Store"><img src="${APPLE_BADGE}" alt="Download on the App Store"></a>
      <a ${android} aria-label="Get Only Floofs on Google Play"><img class="play" src="${PLAY_BADGE}" alt="Get it on Google Play"></a>
      ${button}
    </div><span class="reply" id="pick-reply" role="status"></span>`,
    footer: `Get Only Floofs free on the <a ${ios}>App Store</a> or <a ${android}>Google Play</a>`,
  };
}

// Run after both links exist. A fixed fragment avoids a second cache key and never
// goes to the origin. Without JS both store links still work at the base campaign.
export const discoveryScript = `<script>
(() => {
  const marker = "#of-pick";
  if (location.hash === marker) {
    document.querySelectorAll(".cta a[data-apple-friend],footer a[data-apple-friend]").forEach(link => { link.href = link.dataset.appleFriend; });
    document.querySelectorAll(".cta a[data-friend],footer a[data-friend]").forEach(link => { link.href = link.dataset.friend; });
  }
  const button = document.getElementById("ask-friend");
  if (!button) return;
  const reply = document.getElementById("pick-reply");
  const canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) return;
  const url = new URL(canonical.href);
  if (url.origin !== "https://dumhawk.com") return;
  url.hash = marker;
  const data = { title: "Only Floofs", text: button.dataset.question, url: url.href };
  const native = typeof navigator.share === "function" &&
    (!navigator.canShare || navigator.canShare(data));
  const clipboard = !native && navigator.clipboard?.writeText;
  if (!native) button.querySelector("span").textContent = clipboard ? "Copy link" : "Show link";
  button.hidden = false;
  button.addEventListener("click", async () => {
    reply.textContent = "";
    try {
      if (native) return await navigator.share(data);
      if (clipboard) {
        await navigator.clipboard.writeText(data.url);
        reply.textContent = "Link copied. " + data.text;
        return;
      }
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
    reply.textContent = data.text + " " + data.url;
  });
})();
</script>`;
