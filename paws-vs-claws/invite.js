(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const teams = { paws: "Paws", claws: "Claws" };
  const radios = document.querySelectorAll('input[name="team"]');
  const share = byId("share");
  const status = byId("status");
  const manual = byId("manual");
  const action = byId("action");
  const nativeShare = typeof navigator.share === "function";
  const reset = () => {
    manual.hidden = true;
    manual.value = "";
    status.textContent = "";
  };

  function openInvite() {
    const sender = location.hash.slice(1);
    const invited = sender === "paws" || sender === "claws";
    byId("install").href = "https://apps.apple.com/app/apple-store/id6759199023?pt=126899949&ct=" +
      (invited ? "paws_friend" : "paws_challenge") + "&mt=8";
    const player = sender === "paws" ? "claws" : "paws";
    byId("rival").textContent = invited ? "Team " + teams[sender] + " challenges you" : "Dogs vs cats";
    for (const radio of radios) radio.checked = radio.value === player;
    reset();
  }

  share.addEventListener("click", async () => {
    if (share.disabled) return;
    const selected = document.querySelector('input[name="team"]:checked')?.value;
    const side = selected === "claws" ? "claws" : "paws";
    const other = side === "claws" ? "paws" : "claws";
    const text = "I’m Team " + teams[side] + " in Paws vs Claws. You’re Team " + teams[other] +
      "! First to clear 10 gaps in one Endless run wins. Send a screenshot of your Crossed count!";
    const url = "https://dumhawk.com/paws-vs-claws/#" + side;
    const invitation = text + "\n" + url;
    reset();
    share.disabled = true;
    try {
      if (nativeShare) {
        await navigator.share({ title: "Paws vs Claws", text, url });
      } else {
        await navigator.clipboard.writeText(invitation);
        status.textContent = "Invite copied. Paste it into a chat with a friend.";
      }
    } catch (error) {
      if (error?.name === "AbortError") return;
      // Neither a canceled sheet nor a failed share should overwrite the clipboard.
      status.textContent = "Copy this invite and send it to a friend.";
      manual.value = invitation;
      manual.hidden = false;
      manual.focus();
      manual.select();
    } finally {
      share.disabled = false;
    }
  });
  for (const radio of radios) radio.addEventListener("change", reset);
  window.addEventListener("hashchange", openInvite);
  openInvite();
  if (!nativeShare) action.textContent = "Copy challenge invite";
  byId("teams").hidden = false;
  share.hidden = false;
})();
