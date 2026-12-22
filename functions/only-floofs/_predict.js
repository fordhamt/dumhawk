// Selected gallery photos only. Never fetch another page, create a ballot,
// inspect individual reactions or use saved winners from a deleted post.
export function predictEntry(post) {
  if (post?.moderation !== "approved" || post.isPrivate !== false ||
      post.pet?.isPrivate !== false || !post.pet.id || !post.id ||
      post.ghosted || post.suspended || post.duplicateOf || post.petPrivate ||
      post.deleted || post.deletedAt || (post.kind && post.kind !== "photo")) return null;
  // Require the post's actual public photo. No avatar, signed URL or other host.
  const src = post.thumbURL || post.imageURL;
  if (typeof src !== "string" || !/^https:\/\/[a-z0-9]+\.cloudfront\.net\/(?:thumb\/)?[a-zA-Z0-9_-]+$/.test(src)
      || src.slice(src.lastIndexOf("/") + 1) !== post.id) return null;
  return {
    pet: post.pet.id,
    badge: typeof post.hallOfFame === "boolean" ? Number(post.hallOfFame) : null,
    hearts: Number.isSafeInteger(post.hearts) && post.hearts >= 0 ? post.hearts : null,
  };
}

// Numeric tile offsets and public comparison values are the only game data sent
// to the browser. Prefer the first playable group so lazy photos stay nearby.
export function makePlan(tiles) {
  for (const mode of ["badge", "hearts"]) {
    const seen = new Set(), entries = [];
    for (let i = 0; i < tiles.length; i++) {
      const entry = tiles[i].prediction;
      if (entry?.[mode] == null || seen.has(entry.pet)) continue;
      seen.add(entry.pet);
      entries.push([i, entry[mode]]);
      if (entries.length < 6) continue;
      const sorted = entries.slice().sort((a,b) => a[1] - b[1]);
      const pairs = sorted.slice(0,3).map((low,j) => [low,sorted[sorted.length-3+j]]);
      if (pairs.every(([low,high]) => low[1] < high[1])) return { mode, pairs };
    }
  }
  return null;
}

export function prediction(tiles, stores) {
  const plan = makePlan(tiles);
  if (!plan) return {
    css: "#predict, #of-predict {display:none} #predict:target, #of-predict:target {display:block}",
    html: ["predict","of-predict"].map(id => `<p class="empty" id="${id}">We need a few more public photos for three clear picks. Browse the gallery or try again later.</p>`).join(""),
    script: "",
  };
  const badges = plan.mode === "badge";
  return {
    css, script,
    html: `<section id="predict" hidden aria-label="Only Floofs prediction game" data-rounds='${JSON.stringify(plan.pairs)}' data-mode="${plan.mode}">
  <button id="predict-start" type="button"><span>Can you predict the crowd?</span><strong>Play 3 picks →</strong></button>
  <div id="predict-panel" hidden>
    <div class="pr-bar"><b id="pr-progress"></b><button type="button" id="pr-close">Back to gallery</button></div>
    <h2 id="pr-question" tabindex="-1">${badges ? "Which photo earned a Pet of the Day badge?" : "Which photo has more hearts?"}</h2>
    <p id="pr-hint">Tap your pick. No sign-in, and your guesses never cast votes.</p>
    <div id="pr-choices">
      <button type="button" id="pr-left"><span></span><strong></strong></button>
      <button type="button" id="pr-right"><span></span><strong></strong></button>
    </div>
    <p id="pr-result" role="status"></p>
    <div class="pr-actions">
      <button type="button" id="pr-next" hidden>Next pair →</button>
      <button type="button" id="pr-share" hidden>Challenge a friend</button>
      <button type="button" id="pr-replay" hidden>Play again</button>
    </div>
    <p id="pr-message" role="status"></p>
    <p class="pr-note">${badges
      ? "One photo in each pair carries the public Pet of the Day badge. It goes to the eligible photo with the most hearts that day. We paired the photos here for fun."
      : "These are public photo hearts in this saved gallery view. Counts can change, and older photos have had longer to collect hearts."}</p>
    <div class="pr-stores">Want to vote? ${stores}.</div>
  </div>
</section>`,
  };
}

const css = `
#predict{margin:0 0 18px;scroll-margin-top:12px}
#predict [hidden],.grid .tile[hidden]{display:none!important}
#predict button{cursor:pointer;font:inherit;color:inherit;min-height:44px;line-height:1.3}
#predict :focus-visible{outline:3px solid #fff;outline-offset:4px}
#predict #predict-start{display:inline-flex;align-items:center;flex-wrap:wrap;text-align:left;gap:6px 16px;border:1px solid #a98dec;background:#261a40;border-radius:18px;padding:10px 14px;font-weight:650}
#predict-start strong{color:#ffdf89}
#predict-panel{max-width:620px;padding:clamp(12px,3vw,24px);border:1px solid #735b9f;border-radius:24px;background:linear-gradient(148deg,#30204e,#191a2b 65%);box-shadow:0 16px 32px #0003}
#predict-panel h2{font-size:clamp(21px,4vw,28px);line-height:1.15;letter-spacing:-.02em;margin:6px 0}
#predict p{line-height:1.45;margin:0;color:#e4dbf6;font-size:14px}
.pr-bar,.pr-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pr-bar{justify-content:space-between;font-size:14px;color:#ffdf89}
#predict #pr-close{background:none;color:#e4dbf6;text-decoration:underline;font-size:13px;border:none;padding:0}
#pr-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(8px,2vw,16px);margin:16px 0 12px}
#pr-choices button{border:2px solid #9071c5;min-width:0;overflow:hidden;background:#19162a;border-radius:17px;padding:0 0 10px;font-weight:700}
#pr-choices button:disabled{cursor:default;opacity:1}
#pr-choices button:not(:disabled):hover,#predict-start:hover{border-color:#fff}
#pr-choices img{width:100%;height:auto;aspect-ratio:1;display:block;object-fit:cover;margin-bottom:10px}
#pr-choices span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 6px}
#pr-choices strong{display:block;font-size:13px;margin:3px 0 0;color:#d6c8f6}
#pr-choices .pr-win{border-color:#ffdf89;background:#43301c}
#pr-choices .pr-win strong{color:#ffdf89}
#predict #pr-result{font-size:17px;font-weight:750;color:#ffdf89;overflow-wrap:anywhere}
#predict .pr-actions button{font-weight:700;color:#221739;background:#ffdf89;border:none;border-radius:24px;padding:10px 18px;margin-top:12px}
#predict #pr-replay{background:transparent;border:1px solid #c3adee;color:white}
#predict #pr-message{user-select:text;overflow-wrap:anywhere}
#predict #pr-message:not(:empty){margin-top:8px}
#predict .pr-note{color:#cec4e5;margin:16px 0 10px;font-size:13px}
.pr-stores{border-top:1px solid #453d57;padding-top:10px;font-size:15px}
.pr-stores a{color:#cdbdff;font-weight:700;display:inline-block;line-height:44px}
`;

const script = `<script>
(() => {
  const id = key => document.getElementById(key);
  const game = id("predict");
  const canonical = document.querySelector('link[rel="canonical"]');
  if (!game || !canonical) return;
  const url = new URL(canonical.href);
  if (url.origin !== "https://dumhawk.com" ||
      !["/only-floofs/cats","/only-floofs/dogs","/not-only-paws"].includes(url.pathname)) return;
  url.search = "";
  url.hash = "of-predict";
  const start = id("predict-start"), panel = id("predict-panel"), question = id("pr-question");
  const options = [id("pr-left"), id("pr-right")], next = id("pr-next"), replay = id("pr-replay");
  const progress = id("pr-progress"), result = id("pr-result"), message = id("pr-message");
  const share = id("pr-share"), badges = game.dataset.mode === "badge";
  const tiles = document.querySelectorAll(".grid > .tile");
  const pairs = JSON.parse(game.dataset.rounds).map(pair => pair.map(([index, value]) => {
    const tile = tiles[index];
    return { tile, img: tile?.querySelector("img"), name: tile?.querySelector(".cap b")?.textContent, value };
  }));
  const stores = panel.querySelectorAll(".pr-stores a");
  const storeLinks = [...document.querySelectorAll("a[data-apple-friend],a[data-friend]")];
  const original = storeLinks.map(a => a.href);
  // Read fixed, server-generated URLs only. Stop attributing to the game when closed.
  const direct = [...stores].map(a => a.getAttribute("href"));
  const shared = [...stores].map(a => a.dataset.appleFriend || a.dataset.friend);
  const viaFriend = location.hash === "#of-predict";
  let round = 0, score = 0, current = [], locked = true, generation = 0;
  let results = [], broken = false, timer;

  function putBack() {
    clearTimeout(timer);
    for (const {tile, img, onload, onerror} of current) {
      img.removeEventListener("load", onload);
      img.removeEventListener("error", onerror);
      tile.prepend(img);
      tile.hidden = false;
    }
    current = [];
    generation++;
  }
  function unavailable() {
    putBack();
    broken = true;
    locked = true;
    id("pr-choices").hidden = id("pr-hint").hidden = next.hidden = share.hidden = replay.hidden = true;
    progress.textContent = "Only Floofs";
    question.textContent = "This round is unavailable";
    result.textContent = "A photo could not load. Browse the gallery or try again later.";
    message.textContent = "";
    start.hidden = true;
    question.focus({preventScroll:true});
    game.scrollIntoView({block:"start"});
  }
  function prepare() {
    putBack();
    locked = true;
    next.hidden = replay.hidden = share.hidden = true;
    message.textContent = "";
    result.textContent = "Loading photos…";
    progress.textContent = "Pick " + (round + 1) + " of 3 · " + score + " correct";
    const pair = pairs[round].slice();
    if (Math.random() < 0.5) pair.reverse();
    if (pair.some(p => !p.img || !p.name || (p.img.complete && !p.img.naturalWidth))) {
      unavailable();
      return;
    }
    const token = generation;
    function ready() {
      if (generation !== token || current.length !== 2 || results.length > round ||
          !current.every(p => p.img.complete && p.img.naturalWidth > 0)) return;
      clearTimeout(timer);
      result.textContent = "";
      locked = false;
      for (const option of options) option.disabled = false;
    }
    for (const [side, p] of pair.entries()) {
      const option = options[side];
      option.disabled = true;
      option.classList.remove("pr-win");
      option.querySelector("span").textContent = p.name;
      option.querySelector("strong").textContent = "";
      const fail = () => { if (generation === token) unavailable(); };
      current.push({...p, onload:ready, onerror:fail});
      p.img.addEventListener("error",fail);
      p.img.addEventListener("load",ready);
      // Move the exact existing node. Never clone, create or rewrite an image URL.
      option.prepend(p.img);
      p.tile.hidden = true;
    }
    timer = setTimeout(() => { if (generation === token) unavailable(); }, 16000);
    ready();
    question.focus({preventScroll:true});
    game.scrollIntoView({block:"start"});
  }
  function play() {
    if (broken) return;
    start.hidden = true;
    panel.hidden = false;
    round = score = 0;
    results = [];
    // Do not use any query parameters or contents from a received link.
    const links = viaFriend ? shared : direct;
    storeLinks.forEach(link => { link.href = links[link.dataset.appleFriend ? 0 : 1]; });
    for (let i = pairs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pairs[i],pairs[j]] = [pairs[j],pairs[i]];
    }
    prepare();
  }
  function guess(side) {
    if (locked || current.length !== 2) return;
    locked = true;
    const winner = current[0].value > current[1].value ? 0 : 1;
    const right = winner === side;
    if (right) score++;
    results.push(right ? "✓" : "×");
    for (const [index,option] of options.entries()) {
      option.disabled = true;
      if (index === winner) option.classList.add("pr-win");
      const value = current[index].value;
      option.querySelector("strong").textContent = badges
        ? (value ? "★ Pet of the Day" : "No badge")
        : (index === winner ? "★ " : "") + value.toLocaleString() + (value === 1 ? " heart" : " hearts");
    }
    const done = round === 2;
    progress.textContent = done ? "Score " + score + " / 3" : "Pick " + (round + 1) + " of 3 · " + score + " correct";
    result.textContent = (right ? "You got it! " : "Good guess! ") +
      current[winner].name + (badges ? " has the badge." : " has more hearts.") +
      (done ? " " + ["Three tough calls.","You got one!","Two out of three!","Perfect score!"][score] : "");
    next.hidden = done;
    replay.hidden = share.hidden = !done;
    (done ? share : next).focus({preventScroll:true});
  }
  function close() {
    putBack();
    locked = true;
    storeLinks.forEach((link,i) => { link.href = original[i]; });
    panel.hidden = true;
    start.hidden = broken;
    if (!start.hidden) start.focus();
  }
  options.forEach((option,i) => option.addEventListener("click", () => guess(i)));
  next.addEventListener("click", () => {
    if (!locked || next.hidden || round >= 2) return;
    round++;
    prepare();
  });
  share.addEventListener("click", async () => {
    if (share.hidden || !locked || panel.hidden || results.length !== 3) return;
    const token = generation;
    const text = "I scored " + score + "/3 on Only Floofs. " + results.join(" ") +
      " Can you get all three? Pairs may change.";
    const data = {title:"Can you predict the crowd?", text, url:url.href};
    message.textContent = "";
    try {
      if (typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(data))) {
        await navigator.share(data);
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text + " " + data.url);
        if (token === generation) message.textContent = "Challenge copied.";
        return;
      }
    } catch (e) {
      if (e?.name === "AbortError") return;
    }
    if (token === generation) message.textContent = text + " " + data.url;
  });
  start.addEventListener("click", play);
  replay.addEventListener("click", play);
  id("pr-close").addEventListener("click", close);
  game.hidden = false;
  if (viaFriend || location.hash === "#predict") play();
})();
</script>`;
