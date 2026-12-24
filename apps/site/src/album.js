// Lets people finish the sticker page on the home page: a click on an open slot sticks an answer in,
// and another click peels it off. Without this script the page is still complete, with four slots
// left open.
const album = document.getElementById("album");
const count = document.getElementById("count");

if (album && count) {
  document.getElementById("hint")?.removeAttribute("hidden");
  const total = album.children.length;
  const open = [...album.querySelectorAll(".open")];

  const tell = () => {
    const left = open.filter((place) => place.classList.contains("open")).length;
    const need = left === 1 ? "1 needs you" : `${left} need you`;
    count.textContent =
      left === 0
        ? `All ${total} in. Now you hit submit.`
        : `${total - left} of ${total} in. ${need}.`;
  };

  for (const place of open) {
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

    button.addEventListener("click", () => {
      const isOpen = place.classList.toggle("open");
      button.setAttribute("aria-pressed", String(!isOpen));
      if (isOpen) sticker.remove();
      else button.append(sticker);
      tell();
    });
    place.append(button);
  }
}
