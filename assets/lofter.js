const fold = s => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replaceAll("đ","d");
const dialog = document.querySelector("#reader");
const frame = dialog?.querySelector("iframe");
if (dialog) {
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.addEventListener("close", () => frame.removeAttribute("src"));
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
}

function setupLibrary(lib) {
  const previous = lib.querySelector(".filters");
  const open = previous?.querySelector("details").open || false;
  const selection = previous?.querySelector("select").value || "";
  const activeTags = [...(previous?.querySelectorAll('[aria-pressed="true"]') || [])].map(b => [b.parentElement.firstChild.textContent,b.textContent]);
  previous?.remove();

  const input = lib.querySelector("input");
  const shelf = lib.querySelector(".shelf");
  const body = lib.querySelector("tbody");
  const rows = [...body.rows];
  const heads = [...lib.querySelectorAll("th")];
  const labels = heads.map(h => h.textContent);
  const tools = document.createElement("div");
  tools.className = "filters";
  tools.innerHTML = '<details><summary>Lọc theo tag</summary><div></div></details><select aria-label="Sắp xếp"><option value="">Thứ tự gốc</option></select><button type="button">Đặt lại</button>';
  shelf.before(tools);
  const sort = tools.querySelector("select");
  const multiSort = lib.hasAttribute("data-sheet");
  const priorities = [];
  const collator = new Intl.Collator("vi", {numeric:true});
  function setPriority(level, value) {
    if (value) priorities[level] = value;
    else priorities.splice(level, 1);
    tools.querySelectorAll(".sort-next").forEach(control => control.remove());
    const controls = [sort];
    for (let n = 1; n <= priorities.length && n < heads.length; n++) {
      const control = sort.cloneNode(true);
      control.className = "sort-next";
      control.options[0].text = n < priorities.length ? "Bỏ cấp này" : "Rồi theo…";
      control.setAttribute("aria-label", "Sắp xếp cấp " + (n + 1));
      control.onchange = () => setPriority(n, control.value);
      controls[n - 1].after(control);
      controls.push(control);
    }
    controls.forEach((control, n) => {
      control.value = priorities[n] || "";
      for (const option of control.options) {
        const col = parseInt(option.value, 10);
        option.disabled = priorities.some((v, j) => j !== n && parseInt(v, 10) === col);
      }
    });
    controls[Math.min(level, controls.length - 1)].focus();
    update();
  }
  const groups = new Map();
  const values = rows.map(row => [...row.cells].map(cell => {
    const copy = cell.cloneNode(true);
    copy.querySelector("button")?.remove();
    return copy.textContent.trim();
  }));
  heads.forEach((head,i) => {
    sort.add(new Option(labels[i]+" ↑",i+"a"));
    sort.add(new Option(labels[i]+" ↓",i+"d"));
    head.querySelector("button").onclick = () => {
      if (multiSort) {
        const level = priorities.findIndex(v => parseInt(v, 10) === i);
        const current = priorities[level];
        setPriority(level < 0 ? priorities.length : level, current === i+"a" ? i+"d" : current === i+"d" ? "" : i+"a");
        head.querySelector("button").focus();
        return;
      }
      sort.value = sort.value === i+"a" ? i+"d" : sort.value === i+"d" ? "" : i+"a";
      update();
    };
    if (lib.hasAttribute("data-sheet") ? !head.hasAttribute("data-tag") : ![0,2,3,4,6,7,8].includes(i)) return;
    const group = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = labels[i];
    group.append(legend);
    const tags = new Map();
    rows.forEach((row,j) => {
      const value = values[j][i];
      const pill = row.cells[i].querySelector(".pill");
      if (!tags.has(value)) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = pill?.className || "pill default";
        button.textContent = value || "Trống";
        button.setAttribute("aria-pressed","false");
        button.onclick = () => {
          button.setAttribute("aria-pressed",String(button.getAttribute("aria-pressed") !== "true"));
          update();
        };
        tags.set(value,button);
        group.append(button);
      }
      if (pill && !pill.querySelector("a")) {
        const chip = tags.get(value).cloneNode(true);
        chip.onclick = () => tags.get(value).click();
        pill.replaceWith(chip);
      }
    });
    groups.set(i,tags);
    tools.querySelector("details div").append(group);
  });
  function update() {
    const terms = fold(input.value.trim()).split(/\s+/);
    const filters = [];
    for (const [i,tags] of groups) {
      const selected = [...tags].filter(([,b]) => b.getAttribute("aria-pressed")==="true").map(([v]) => v);
      if (selected.length) filters.push([i,selected]);
      rows.forEach((r,j) => r.cells[i].querySelector(".pill")?.setAttribute("aria-pressed",String(selected.includes(values[j][i]))));
    }
    tools.querySelector("summary").textContent = filters.length ? "Lọc theo tag ("+filters.length+")" : "Lọc theo tag";
    let count = 0;
    rows.forEach((r,j) => {
      const text = fold(values[j].join(" "));
      r.hidden = !terms.every(t => text.includes(t)) || !filters.every(([i,list]) => list.includes(values[j][i]));
      if (!r.hidden) count++;
    });
    lib.querySelector("output").textContent = count+" / "+rows.length;
    lib.querySelector("p").hidden = count !== 0;
    heads.forEach(h => h.removeAttribute("aria-sort"));
    const order = rows.map((_,i) => i);
    const rules = (multiSort ? priorities : [sort.value]).filter(Boolean).map(v => ({
      column: parseInt(v, 10), direction: v.endsWith("a") ? 1 : -1
    }));
    if (rules.length) {
      heads[rules[0].column].setAttribute("aria-sort", rules[0].direction === 1 ? "ascending" : "descending");
      order.sort((a,b) => {
        for (const {column, direction} of rules) {
          const result = collator.compare(values[a][column], values[b][column]);
          if (result) return direction * result;
        }
        return a - b;
      });
    }
    body.append(...order.map(i => rows[i]));
    shelf.scrollTop = 0;
  }
  tools.querySelector(":scope > button").onclick = () => {
    input.value = sort.value = "";
    priorities.length = 0;
    tools.querySelectorAll(".sort-next").forEach(control => control.remove());
    for (const option of sort.options) option.disabled = false;
    tools.querySelectorAll(".pill").forEach(b => b.setAttribute("aria-pressed","false"));
    update();
  };
  input.oninput = update;
  sort.onchange = multiSort ? () => setPriority(0, sort.value) : update;
  rows.forEach((row,j) => {
    const button = row.querySelector(".expand");
    if (!button) return;
    button.onclick = () => {
      dialog.querySelector("strong").textContent = values[j][1];
      dialog.querySelector("a").href = button.dataset.page;
      const info = dialog.querySelector(".reader-info");
      info.replaceChildren();
      frame.hidden = !button.dataset.reader;
      if (button.dataset.reader) frame.src = button.dataset.reader;
      else {
        const note = document.createElement("p");
        note.textContent = "Trang Notion này chưa có nội dung bản dịch.";
        info.append(note);
        values[j].forEach((text,i) => {
          if (!text) return;
          const line = document.createElement("p");
          line.append(labels[i]+" · ", row.cells[i].querySelector("a")?.cloneNode(true) || text);
          info.append(line);
        });
      }
      dialog.showModal();
    };
  });
  tools.querySelector("details").open = open;
  sort.value = selection;
  for (const [i,tags] of groups) {
    for (const b of tags.values()) {
      if (activeTags.some(([label,text]) => label === labels[i] && text === b.textContent))
        b.setAttribute("aria-pressed","true");
    }
  }
  update();
}
for (const lib of document.querySelectorAll(".library")) setupLibrary(lib);
