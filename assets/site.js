document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "×" : "☰";
    });
  }
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
  document.querySelectorAll(".newsletter form").forEach(form => {
    form.addEventListener("submit", event => {
      event.preventDefault();
      const input = form.querySelector("input");
      if (input && input.value.trim()) {
        alert("Cảm ơn bạn nha! Đây là bản website tĩnh nên form đăng ký hiện chưa gửi email đi đâu cả.");
        form.reset();
      }
    });
  });
});

const trees = document.querySelectorAll(".main-nav > .nav-dropdown");
if (trees.length) {
  const desktop = matchMedia("(min-width:761px)");
  function alignMenu() {
    for (const tree of trees) {
      const width = tree.querySelector(".dropdown-menu .nav-dropdown") ? 570 : 190;
      tree.classList.toggle("reverse", desktop.matches && tree.getBoundingClientRect().left + width > document.documentElement.clientWidth);
    }
  }
  alignMenu();
  window.addEventListener("resize", alignMenu);
  document.fonts.ready.then(alignMenu);

  function setExpanded(item, open) {
    item.classList.toggle("expanded", open);
    item.querySelector(".branch-toggle").setAttribute("aria-expanded", String(open));
    if (!open) {
      item.querySelectorAll(".expanded").forEach(child => setExpanded(child, false));
    } else {
      for (const sibling of item.parentElement.children) {
        if (sibling !== item && sibling.classList.contains("expanded")) setExpanded(sibling, false);
      }
    }
  }
  document.querySelectorAll(".nav-dropdown").forEach(item => {
    const button = item.querySelector(".branch-toggle");
    button.addEventListener("click", () => setExpanded(item, !item.classList.contains("expanded")));
    item.addEventListener("pointerenter", event => {
      if (desktop.matches && event.pointerType === "mouse") setExpanded(item, true);
    });
    item.addEventListener("pointerleave", event => {
      if (desktop.matches && event.pointerType === "mouse") setExpanded(item, false);
    });
    item.addEventListener("focusout", event => {
      if (!item.contains(event.relatedTarget)) setExpanded(item, false);
    });
    item.addEventListener("keydown", event => {
      if (event.key === "Escape" && item.classList.contains("expanded")) {
        event.stopPropagation();
        button.focus();
        setExpanded(item, false);
      }
    });
  });
  document.addEventListener("click", event => {
    for (const tree of trees) {
      if (!tree.contains(event.target)) setExpanded(tree, false);
    }
  });
}

const titleSearch = document.querySelector(".title-search");
if (titleSearch && !document.querySelector(".film-grid")) {
  const input = titleSearch.querySelector("input");
  const cards = Array.from(document.querySelectorAll(".dou-grid article"));
  const fold = text => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
  const titles = cards.map(card => fold(card.querySelector(".entry-copy").querySelector(".tag").textContent + " " + card.querySelector("h3").textContent));
  function filterTitles() {
    const terms = fold(input.value.trim()).split(/\s+/);
    let count = 0;
    cards.forEach((card, index) => {
      card.hidden = !terms.every(term => titles[index].includes(term));
      if (!card.hidden) count++;
    });
    titleSearch.querySelector("output").textContent = count + " / " + cards.length;
    document.querySelector(".no-titles").hidden = count > 0;
  }
  input.addEventListener("input", filterTitles);
  filterTitles();
}

function setupNotifications() {
  const nav = document.querySelector(".site-header .main-nav");
  if (!nav) return;
  const box = document.createElement("div");
  box.className = "site-notifications";
  box.innerHTML = '<button type="button" class="notice-toggle" aria-label="Thông báo" aria-expanded="false" aria-controls="notice-panel"><svg class="notice-bell" viewBox="0 0 28 28" aria-hidden="true" focusable="false"><circle cx="14" cy="5" r="2"/><circle cx="14" cy="22" r="3"/><path d="M14 5.5c-4.2 0-7 3.2-7 7.8 0 3.2-1.1 4.6-2.4 6.1-1 1.2-.4 2.6 1.2 2.6h16.4c1.6 0 2.2-1.4 1.2-2.6-1.3-1.5-2.4-2.9-2.4-6.1 0-4.6-2.8-7.8-7-7.8Z"/></svg><i hidden></i></button><section id="notice-panel" hidden aria-label="Thông báo"><h2>Thông báo</h2><ul></ul></section>';
  nav.after(box);
  const button = box.querySelector("button");
  const badge = box.querySelector("i");
  const panel = box.querySelector("section");
  const list = box.querySelector("ul");
  let seen = new Set();
  try { seen = new Set(JSON.parse(localStorage.getItem("wal-notices-seen") || "[]")); } catch {}
  let notices = [];
  function render() {
    list.replaceChildren();
    const unread = notices.filter(item => !seen.has(item.id)).length;
    badge.hidden = !unread;
    button.setAttribute("aria-label", unread ? 'Thông báo · ' + unread + ' chưa đọc' : 'Thông báo');
    for (const item of notices) {
      const row = document.createElement("li");
      const link = document.createElement("a");
      link.href = item.page;
      const caption = document.createElement("small");
      caption.textContent = item.section + " · " + new Date(item.time * 1000).toLocaleDateString("vi-VN");
      link.append(caption, item.text);
      row.append(link);
      list.append(row);
    }
    if (!notices.length) list.textContent = "Chưa có thông báo.";
    if (!panel.hidden) {
      seen = new Set(notices.map(item => item.id));
      try { localStorage.setItem("wal-notices-seen", JSON.stringify([...seen])); } catch {}
      badge.hidden = true;
      button.setAttribute("aria-label", "Thông báo");
    }
  }
  async function refresh() {
    try {
      const response = await fetch("assets/updates.json", {cache:"no-cache"});
      if (!response.ok) throw new Error();
      notices = await response.json();
      render();
    } catch {
      if (!notices.length) list.textContent = "Chưa tải được thông báo.";
    }
  }
  function close() {
    panel.hidden = true;
    button.setAttribute("aria-expanded", "false");
  }
  button.onclick = () => {
    if (!panel.hidden) return close();
    panel.hidden = false;
    button.setAttribute("aria-expanded", "true");
    render();
    refresh();
  };
  document.addEventListener("click", e => { if (!box.contains(e.target)) close(); });
  box.addEventListener("keydown", e => {
    if (e.key === "Escape") { close(); button.focus(); }
  });
  refresh();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  setInterval(() => { if (!document.hidden) refresh(); }, 300000);
}
setupNotifications();
