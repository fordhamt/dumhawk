(() => {
  "use strict";
  const el = id => document.getElementById(id);
  const mode = document.body.dataset.mode;
  const base = "/sobremesa/";
  // A shared link contains only an optional score. The answers stay in the
  // player's browser fragment and are removed from the address after grading.
  if (el("cases")) {
    const form = el("cases");
    const picks = () => Array.from(form.querySelectorAll(":checked"), x => x.value).join("");
    const rival = () => mode === "reto" && /^#[0-3]$/.test(location.hash) ? location.hash.slice(1) : "";
    function update() {
      const n = picks().length;
      el("progress").textContent = n + " de 3 " + (n === 1 ? "respuesta" : "respuestas");
      if (mode === "reto") {
        el("mode").textContent = rival() ? "El reto · " + rival() + " de 3" : "Te han retado";
        el("lead").textContent = rival() ? "¿Puedes igualar o superar esa marca? Elige una foto por caso."
          : "Tres casos, seis coartadas. Elige una foto por caso y reta a alguien a superarte.";
      }
    }
    form.addEventListener("change", update);
    window.addEventListener("pageshow", update);
    window.addEventListener("hashchange", update);
    form.addEventListener("submit", e => {
      e.preventDefault();
      const answers = picks();
      if (!/^[AB]{3}$/.test(answers)) return;
      const dest = mode === "reto" ? "duelo/#" + (rival() ? rival() + "-" : "") : "resultado/#";
      location.assign(base + dest + answers);
    });
    update();
    el("submit").hidden = false;
    return;
  }

  let score = null;
  const answer = mode === "papel" ? null : (mode === "duelo" ? /^#(?:([0-3])-)?([AB]{3})$/ : /^#()([AB]{3})$/).exec(location.hash);
  if (answer) {
    const [,other,letters] = answer;
    const rows = document.querySelectorAll("[data-answer]");
    score = 0;
    rows.forEach((row, i) => {
      const hit = letters[i] === row.dataset.answer;
      if (hit) score++;
      row.querySelector(".mark").textContent += hit ? " · ✓ ACERTASTE" : " · ELEGISTE " + letters[i];
      row.classList.add(hit ? "right" : "miss");
    });
    el("score").textContent = score + " de 3";
    el("comment").textContent = other
      ? (score === Number(other) ? "¡Empate!" : score > Number(other) ? "¡Ganaste!" : "Esta vez ganó tu rival.") +
        " Tu rival acertó " + other + " de 3."
      : ["Hoy te engañaron hasta los huskies.", "¡Un caso resuelto! Se te escaparon dos.", "¡Casi! Solo se te escapó un caso.", "¡Pleno! No se te escapa ni una huella."][score];
  } else if (mode !== "papel") {
    el("score").textContent = "Las soluciones";
    el("comment").textContent = "Este enlace no incluye una partida. Puedes leer las pistas o jugar desde el principio.";
  }
  if (location.hash) history.replaceState(null, "", location.pathname);
  el("send").hidden = false;
  el("share").addEventListener("click", async () => {
    const url = location.origin + base + "reto/" + (score === null ? "" : "#" + score);
    const text = score === null ? "¿Quién se comió la última galleta? A ver si resuelves los tres casos."
      : "Acerté " + score + " de 3. ¿Quién se delató con la galleta? Te toca.";
    el("status").textContent = "";
    el("manual").hidden = true;
    if (navigator.share) {
      try {
        await navigator.share({title:"¿Quién fue?",text,url});
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text + " " + url);
      el("status").textContent = "Enlace copiado. Ya puedes enviarlo.";
    } catch {
      el("link").value = url;
      el("manual").hidden = false;
      el("link").select();
    }
  });
})();
