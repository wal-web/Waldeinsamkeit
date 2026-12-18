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
