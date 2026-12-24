// Lets people finish the sticker page on the home page: a click on an open slot sticks an answer in,
// and another click peels it off. Without this script the page is still complete, with four slots
// left open.
const album = document.getElementById("album");
const count = document.getElementById("count");

if (album && count) {
  document.getElementById("hint")?.removeAttribute("hidden");
  const total = album.children.length;
  let left = album.querySelectorAll(".open").length;

  const tell = () => {
    const need = left === 1 ? "1 needs you" : `${left} need you`;
    count.textContent =
      left === 0
        ? `All ${total} in. Now you hit submit.`
        : `${total - left} of ${total} in. ${need}.`;
  };
  /** Runs once the sticker has stopped moving, which is at once for people who want less motion. */
  const whenStill = (sticker, done) =>
    Promise.allSettled(sticker.getAnimations().map(({ finished }) => finished)).then(done);

  for (const place of album.querySelectorAll(".open")) {
    const name = place.querySelector("small")?.textContent ?? "";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "try";
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", `${name}: stick in “${place.dataset.answer}”`);
    button.append(...place.childNodes);

    const sticker = document.createElement("span");
    sticker.className = "stuck from-you";
    const answer = document.createElement("b");
    answer.textContent = place.dataset.answer ?? "";
    const label = document.createElement("small");
    label.textContent = name;
    sticker.append(answer, label);

    let isIn = false;
    button.addEventListener("click", () => {
      isIn = !isIn;
      left += isIn ? -1 : 1;
      button.setAttribute("aria-pressed", String(isIn));
      tell();
      sticker.classList.toggle("peeling", !isIn);
      if (isIn) {
        button.append(sticker);
        // The slot keeps its open look until the sticker covers it.
        whenStill(sticker, () => place.classList.toggle("open", !isIn));
      } else {
        place.classList.add("open");
        whenStill(sticker, () => {
          if (!isIn) sticker.remove();
        });
      }
    });
    place.append(button);
  }
}
