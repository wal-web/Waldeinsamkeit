const filmGrid = document.querySelector(".film-grid");
const phoneLayout = matchMedia("(max-width:620px)");

function alignFilmPanel(panel, card) {
  if (phoneLayout.matches) return;
  const rect = card.getBoundingClientRect();
  const viewport = document.documentElement.clientWidth;
  const left = rect.left > viewport - rect.right;
  const available = left ? rect.left : viewport - rect.right;
  const width = Math.min(520, available - 20);
  panel.style.setProperty("--panel-width", width + "px");
  panel.style.setProperty("--panel-left", (left ? rect.left - width - 6 : rect.right + 6) + "px");
  panel.style.setProperty("--panel-top", Math.max(12, Math.min(rect.top, innerHeight - panel.offsetHeight - 12)) + "px");
  panel.classList.toggle("from-right", left);
}

if (typeof HTMLDialogElement !== "undefined" && HTMLDialogElement.prototype.showModal) {
  filmGrid.querySelectorAll(".entry-card").forEach((card, index) => {
    const details = card.querySelector(".film-info");
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "film-trigger";
    trigger.textContent = details.querySelector("summary").textContent;
    trigger.setAttribute("aria-haspopup","dialog");
    const panel = document.createElement("dialog");
    panel.className = "film-panel";
    panel.innerHTML = '<header><h2></h2><button type="button" autofocus aria-label="Đóng">×</button></header><div class="film-info" tabindex="0"></div>';
    const heading = panel.querySelector("h2");
    heading.id = "film-title-" + index;
    heading.textContent = card.querySelector("h3").textContent;
    panel.setAttribute("aria-labelledby",heading.id);
    const body = panel.querySelector(".film-info");
    details.replaceWith(trigger);
    body.append(...Array.from(details.children).slice(1));
    filmGrid.append(panel);
    const align = () => alignFilmPanel(panel,card);
    trigger.onclick = () => {
      panel.showModal();
      body.scrollTop = 0;
      align();
      window.addEventListener("resize", align);
    };
    panel.querySelector("button").onclick = () => panel.close();
    panel.addEventListener("click", event => {
      if (event.target === panel) panel.close();
    });
    panel.addEventListener("close", () => {
      window.removeEventListener("resize",align);
      trigger.focus({preventScroll:true});
    });
  });
}
