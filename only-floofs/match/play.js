import {rounds, pathFor, nextDeck, playState, code, comparison, shareURL, campaign} from "./pairs.js";
const el = id => document.getElementById(id);
const lang = document.documentElement.lang;
const tr = (en, es) => lang === "es" ? es : en;
const results = document.body.dataset.page === "results";
const query = new URLSearchParams(location.search);
const incoming = query.get("invite") === "1";
const open = playState(location.hash, results, incoming);
// Keep the public placement on this player's game only. Never copy incoming URLs.
const fromChannel = open && !incoming && !open.friend &&
  query.getAll("via").length === 1 && query.get("via") === "youtube";
const sourceQuery = fromChannel ? "?via=youtube" : "";
const other = tr("es","en");
const base = pathFor(lang,false);
const announce = text => { el("status").textContent = text; };

function setup(storeTag) {
  const apple = new URL(el("apple").href);
  const google = new URL(el("google").href);
  apple.searchParams.set("ct",storeTag);
  google.searchParams.set("utm_campaign",storeTag);
  const referral = new URLSearchParams(google.searchParams.get("referrer"));
  referral.set("utm_campaign",storeTag);
  if (fromChannel) {
    for (const params of [google.searchParams, referral]) {
      params.set("utm_source","youtube");
      params.set("utm_medium","social");
    }
  }
  google.searchParams.set("referrer",referral.toString());
  el("apple").href = apple.href;
  el("google").href = google.href;
}
function showGame(data, items) {
  const buttons = [el("left"),el("right")];
  const back = el("back");
  let picks = data.pending, generation = 0, ready = false;
  const hint = data.friend
    ? tr("Your friend picked first. Choose five to reveal your match.","Tu amigo ya eligió. Haz cinco elecciones para comparar.")
    : tr("Pick one photo per pair. Then see if a friend picks the same five.","Elige una foto de cada pareja. Después compara tus cinco favoritas con las de un amigo.");
  el("hint").textContent=hint;
  function draw(focus) {
    const current = ++generation;
    ready = false;
    const i = picks.length;
    // Keep the channel shortcut out of invitations and in-progress games.
    const mystery = el("mystery");
    if (mystery) mystery.hidden = !fromChannel || i !== 0 || data.deck !== 0;
    el("switch").href=pathFor(other,false)+(data.friend ? "?invite=1" : sourceQuery)+code(data.deck,data.friend)+(picks ? "~"+picks : "");
    const round = items[i];
    back.disabled = i === 0;
    el("counter").textContent = tr("Pair ","Duelo ") + (i+1) + tr(" of 5"," de 5");
    el("question").textContent = round.question;
    [...el("progress").children].forEach((bar,j) => {bar.className = j < i ? "done" : j === i ? "now" : ""});
    el("retry").hidden = true;
    announce("");
    const failsafe = setTimeout(fail,12000);
    let loaded = 0;
    function fail() {
      if(current !== generation || ready) return;
      announce(tr("A photo didn’t load. Try again to keep your picks.","Falta una foto. Inténtalo de nuevo sin perder tus elecciones."));
      el("retry").hidden = false;
    }
    buttons.forEach((button,j)=>{
      const card = round.cards[j], img = new Image();
      button.disabled = true;
      button.querySelector("strong").textContent = card.name;
      img.alt = card.alt;
      img.width=img.height=480;
      img.onload=()=>{
        if(current !== generation || ++loaded < 2) return;
        clearTimeout(failsafe);
        el("retry").hidden = true;
        announce("");
        el("choices").classList.add("loaded");
        setTimeout(()=>{
          if (current !== generation) return;
          ready=true;
          buttons.forEach(b=>b.disabled=false);
          if (i<4) items[i+1].cards.forEach(c=>{ const a=new Image();a.src=c.src; });
        },focus ? 220 : 0);
      };
      img.onerror=()=>{clearTimeout(failsafe);fail();};
      el("choices").classList.remove("loaded");
      button.querySelector(".portrait").replaceChildren(img);
      img.src=card.src;
    });
    if(focus) {
      el("question").focus({preventScroll:true});
      if(el("round").getBoundingClientRect().top < 0) el("round").scrollIntoView({block:"start"});
    }
  }
  buttons.forEach((button,index)=>button.addEventListener("click",()=>{
    if(!ready) return;
    ready=false;
    picks += index;
    if (picks.length===5) {
      buttons.forEach(b=>b.disabled=true);
      location.assign(pathFor(lang,true)+sourceQuery+code(data.deck,picks,data.friend));
    } else draw(true);
  }));
  back.addEventListener("click",()=>{ if(picks.length) {picks=picks.slice(0,-1);draw(true);} });
  el("retry").addEventListener("click",()=>draw(true));
  el("round").hidden=false;
  draw(false);
}
function addShare(button,url,message) {
  const native = typeof navigator.share==="function";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      announce(tr("Link copied. Send it to a friend.","Enlace copiado. Envíalo a un amigo."));
    } catch {
      const field=el("manual");
      field.value=url; field.hidden=false; field.focus();field.select();
      announce(tr("Copy this link to share.","Copia este enlace para compartirlo."));
    }
  };
  button.onclick=async()=>{
    el("manual").hidden=true;
    announce("");
    const info={title:document.title, text:message, url};
    try {
      if(native && (!navigator.canShare || navigator.canShare(info))) {
        await navigator.share(info);
        return;
      }
    } catch(error) {
      if(error.name==="AbortError")return;
    }
    await copy();
  };
}
function showResults(data,items) {
  const {deck,mine,friend}=data;
  const matches=friend ? comparison(mine,friend) : null;
  const score=matches?.filter(Boolean).length;
  const header=el("headline");
  header.textContent=matches
    ? tr("You matched on ","Coincidieron en ") + score + tr(" of 5"," de 5")
    : tr("You’ve got your five!","¡Ya tienes tus cinco!");
  el("message").textContent=matches
    ? (score===5 ? tr("Five identical picks. Try a new set together.","Cinco elecciones idénticas. Prueben otra ronda.") :
       score===0 ? tr("Ten favorites between you. No pet left out!","Entre los dos eligieron las diez fotos.") :
       tr("A heart marks the photos you both chose.","El corazón señala las fotos que eligieron los dos."))
    : tr("Send a friend the same pairs. They’ll see your picks on their results page.","Envía los mismos duelos. Verán tus elecciones al terminar la partida.");
  const grid=el("comparison");
  function row(picks,label,isMine) {
    const list=document.createElement("ol");
    list.setAttribute("aria-label",label);
    items.forEach((item,i)=>{
      const pet=item.cards[Number(picks[i])];
      const tile=document.createElement("li"), img=new Image();
      img.alt=pet.alt;img.width=img.height=132;img.src=pet.src;
      tile.append(img);
      if(matches?.[i]) {
        tile.className="matched";
        if(isMine) {
          const badge=document.createElement("span");
          badge.textContent="♥";
          badge.setAttribute("aria-hidden","true");
          img.alt+=". "+tr("You both chose this one","Coincidieron");
          tile.append(badge);
        }
      }
      list.append(tile);
    });
    const text=document.createElement("h2");
    text.textContent=label;
    grid.append(text,list);
  }
  row(mine,tr("Your picks","Tus favoritas"),true);
  if(friend) row(friend,tr("Their picks","Sus favoritas"),false);
  const primary=el("primary"),secondary=el("secondary");
  const invite=shareURL(lang,deck,mine);
  const invitation=tr("Which five pet photos would you choose? Let’s compare.","¿Qué cinco fotos de mascotas elegirías? Comparemos.");
  if(friend) {
    primary.textContent=tr("Send our result","Enviar nuestro resultado");
    addShare(primary,shareURL(lang,deck,mine,friend),tr("Our match score is ","Coincidimos en ")+score+tr(" out of 5."," de 5."));
    secondary.textContent=tr("Challenge someone else","Retar a otra persona");
    addShare(secondary,invite,invitation);
    secondary.hidden=false;
  } else {
    addShare(primary,invite,invitation);
    el("pass").href=base+"?invite=1"+code(deck,mine);
    el("pass").hidden=false;
  }
  el("replay").href=base+sourceQuery+code(nextDeck(deck));
  el("finish").hidden=false;
}
if(open) {
  const items=rounds(open.deck,lang);
  if (results) el("switch").href=pathFor(other,true)+(incoming ? "?invite=1" : sourceQuery)+code(open.deck,open.mine,open.friend);
  setup(fromChannel ? (lang==="es" ? "of_yt_pair_es" : "of_yt_pair_en") : campaign(lang,open.friend));
  if(results) showResults(open,items);
  else showGame(open,items);
} else {
  el("missing").hidden=false;
}
// A second invitation may point at the current document with a different fragment.
addEventListener("hashchange",()=>location.reload());
addEventListener("pageshow",event=>{ if(event.persisted && !results)location.reload(); });
