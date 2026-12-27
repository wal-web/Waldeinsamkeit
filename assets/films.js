// Move each synced episode into its regular list exactly one day after discovery.
function groupSyncedEpisodes(info) {
  const recent = info.querySelector(".synced-episodes");
  if (!recent) return;
  const heading = recent.previousElementSibling;
  heading.textContent = "Tập mới cập nhật";
  function regroup() {
    let next = Infinity;
    for (const link of [...recent.children]) {
      const remaining = Date.parse(link.dataset.added) + 86400000 - Date.now();
      if (remaining > 0) {
        next = Math.min(next, remaining);
        continue;
      }
      const number = Number(link.textContent.match(/Tập (\d+)/)?.[1]);
      const ranges = [...info.children].filter(el => el.matches("details") &&
        /^Tập \d+(?:–\d+)?$/.test(el.querySelector("summary")?.textContent.trim()));
      let target;
      if (ranges.length) {
        const start = Math.floor((number - 1) / 10) * 10 + 1;
        let range = ranges.find(el => Number(el.querySelector("summary").textContent.match(/\d+/)[0]) === start);
        if (!range) {
          range = document.createElement("details");
          range.className = "film-extras";
          range.innerHTML = '<summary></summary><div class="dou-parts"></div>';
          info.insertBefore(range, ranges.find(el => parseInt(el.querySelector("summary").textContent.slice(4)) > start) || heading);
        }
        target = range.querySelector(".dou-parts");
        const end = Math.max(number, ...[...target.children].map(el => Number(el.textContent.match(/\d+/)[0])));
        range.querySelector("summary").textContent = start === end ? "Tập " + start : "Tập " + start + "–" + end;
      } else {
        target = [...info.children].find(el => el !== recent && el.matches(".dou-parts") &&
          [...el.children].some(a => /^(Mùa \d+ · )?Tập \d+/.test(a.textContent.trim())));
        if (!target) {
          target = document.createElement("div");
          target.className = "dou-parts";
          info.insertBefore(target, heading);
        }
      }
      const order = el => {
        const match = el.textContent.trim().match(/^(?:Mùa (\d+) · )?Tập (\d+)/);
        return match ? Number(match[1] || 1) * 1000 + Number(match[2]) : Infinity;
      };
      target.insertBefore(link, [...target.children].find(a => order(a) > order(link)) || null);
    }
    heading.hidden = recent.hidden = !recent.children.length;
    if (Number.isFinite(next)) setTimeout(regroup, Math.min(next + 1, 2147483647));
  }
  regroup();
}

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
    groupSyncedEpisodes(body);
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
} else {
  filmGrid.querySelectorAll(".film-info").forEach(groupSyncedEpisodes);
}

// Notification links can be opened from any page, including the film catalogue.
const requestedFilm = new URLSearchParams(location.search).get("film");
if (requestedFilm) {
  const card = [...filmGrid.querySelectorAll("[data-film]")].find(item => item.dataset.film === requestedFilm);
  if (card) {
    card.scrollIntoView({block:"center"});
    const trigger = card.querySelector(".film-trigger");
    if (trigger) trigger.click();
    else card.querySelector("details").open = true;
  }
}

const lockedFilm = document.querySelector(".locked-film");
if (lockedFilm) {
  const input = lockedFilm.querySelector("input");
  const toggle = lockedFilm.querySelector(".password-toggle");
  toggle.addEventListener("click", () => {
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    toggle.textContent = reveal ? "Ẩn mật khẩu" : "Hiện mật khẩu";
  });
  lockedFilm.closest("dialog")?.addEventListener("close", () => {
    input.type = "password";
    toggle.textContent = "Hiện mật khẩu";
  });
  lockedFilm.addEventListener("submit", async event => {
    event.preventDefault();
    const status = lockedFilm.querySelector('[role="status"]');
    if (!window.crypto?.subtle) {
      status.textContent = "Vui lòng mở trang bằng HTTPS để mở khóa.";
      return;
    }
    const button = lockedFilm.querySelector('button[type="submit"]');
    button.disabled = true;
    status.textContent = "Đang mở danh sách tập…";
    const bytes = value => Uint8Array.from(atob(value), ch => ch.charCodeAt(0));
    try {
      const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(input.value.trim()), "PBKDF2", false, ["deriveKey"]);
      const key = await crypto.subtle.deriveKey(
        {name:"PBKDF2", salt:bytes(lockedFilm.dataset.salt), iterations:600000, hash:"SHA-256"},
        material, {name:"AES-GCM", length:256}, false, ["decrypt"]
      );
      const plain = await crypto.subtle.decrypt({name:"AES-GCM", iv:bytes(lockedFilm.dataset.iv)}, key, bytes(lockedFilm.dataset.episodes));
      const ids = JSON.parse(new TextDecoder().decode(plain));
      const list = document.createElement("div");
      list.className = "dou-parts";
      ids.forEach((id, index) => {
        const link = document.createElement("a");
        link.href = "https://www.youtube.com/watch?v=" + encodeURIComponent(id);
        link.target = "_blank";
        link.rel = "noopener";
        link.textContent = "Tập " + (index + 1);
        list.append(link);
      });
      input.value = "";
      const heading = document.createElement("h3");
      heading.textContent = "Danh sách tập Alex Cole";
      heading.tabIndex = -1;
      lockedFilm.replaceWith(heading, list);
      heading.focus();
    } catch {
      status.textContent = "Mật khẩu chưa đúng. Thử lại nhé.";
    } finally {
      button.disabled = false;
    }
  });
}
