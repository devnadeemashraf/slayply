// Small conveniences. Every page works without them.

// The film gets one clear button in place of the browser's controls, which cover the picture.
for (const reel of document.querySelectorAll(".reel")) {
  const film = reel.querySelector("video");
  if (!film) continue;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "reel-play";
  const words = document.createElement("span");
  button.append(words);
  const tell = () => {
    words.textContent = film.paused ? "Play the film" : "Pause";
    reel.toggleAttribute("data-playing", !film.paused);
  };
  button.addEventListener("click", () => {
    if (film.paused) film.play().catch(() => {});
    else film.pause();
  });
  film.addEventListener("play", tell);
  film.addEventListener("pause", tell);
  film.controls = false;
  tell();
  reel.append(button);
}

// "Watch it work" goes to the film and starts it. Only one of the two films is on screen.
document.querySelector('a[href="#film"]')?.addEventListener("click", () => {
  const shown = [...document.querySelectorAll(".reel")].find((reel) => reel.offsetWidth > 0);
  shown
    ?.querySelector("video")
    ?.play()
    .catch(() => {});
});

// The menu closes once a link has been followed or something else was clicked.
const menu = document.querySelector(".menu");
document.addEventListener("click", ({ target }) => {
  if (menu?.open && target instanceof Element && !target.closest(".menu summary"))
    menu.open = false;
});
document.addEventListener("keydown", ({ key }) => {
  if (key !== "Escape" || !menu?.open) return;
  menu.open = false;
  menu.querySelector("summary")?.focus();
});

// The extension needs a computer, so a phone gets a way to pass the page on.
const send = document.getElementById("send");
if (send && matchMedia("(pointer: coarse) and (max-width: 640px)").matches) {
  send.hidden = false;
  const url = location.href.split("#")[0];
  send.querySelector("button")?.addEventListener("click", async () => {
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        send.querySelector("span").textContent = "Link copied";
      }
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (error.name !== "AbortError") {
        send.querySelector("span").textContent =
          "That didn't work. Copy the link from the address bar.";
      }
    }
  });
}
