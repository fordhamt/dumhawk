// Share only the public post URL. The fixed fragment travels with the link,
// not with the API request, and gives a forwarded store visit its own label.
(() => {
  const button = document.getElementById("share-post");
  if (!button) return;
  const canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) return;
  const url = new URL(canonical.href);
  if (url.origin !== "https://dumhawk.com" || !/^\/only-floofs\/p\/[^/]+$/.test(url.pathname)) return;
  url.search = "";
  url.hash = "of-photo";

  // Preserve existing app referrals on the original recipient's store links.
  if (location.hash === url.hash && !new URLSearchParams(location.search).has("ref")) {
    for (const link of document.querySelectorAll(".stores a[data-forwarded]")) {
      link.href = link.dataset.forwarded;
    }
  }

  const status = document.getElementById("share-status");
  const field = document.getElementById("share-url");
  const spanish = (navigator.language || "").toLowerCase().split("-")[0] === "es";
  const label = (en, es) => spanish ? es : en;
  if (spanish) {
    button.lang = status.lang = "es";
    const invitation = document.querySelector(".invitation");
    invitation.lang = "es";
    invitation.textContent = "Vota en los duelos de mascotas de hoy.";
    const reminder = document.querySelector(".download .sub");
    reminder.lang = "es";
    reminder.replaceChildren("Después de instalar la app, vuelve a tocar el enlace original para ver a ", reminder.querySelector("bdi"), ".");
    field.setAttribute("aria-label", "Enlace público de la publicación");
  }
  button.querySelector("span").textContent = typeof navigator.share === "function"
    ? label("Share", "Compartir") : label("Copy link", "Copiar enlace");
  button.hidden = false;
  let busy = false;
  button.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    field.hidden = true;
    status.textContent = "";
    try {
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({url: url.href});
          return;
        } catch (error) {
          if (error && error.name === "AbortError") return;
          // A failed or dismissed share should never overwrite the clipboard.
        }
      } else {
        try {
          await navigator.clipboard.writeText(url.href);
          status.textContent = label("Link copied", "Enlace copiado");
          return;
        } catch { /* Manual selection also works when copying is unavailable. */ }
      }
      status.textContent = label("Copy the link below", "Copia el enlace de abajo");
      field.value = url.href;
      field.hidden = false;
      field.focus();
      field.select();
    } finally {
      busy = false;
    }
  });
})();
