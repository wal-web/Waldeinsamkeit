(async () => {
  const tab = document.querySelector("#ao3-tab");
  const container = document.querySelector("#ao3-library");
  const colors = { duration:"brown", ship:"red", gender:"purple", world:"blue", nguồn:"green",
    "dịch?":"red", rating:"orange", rate:"orange", "my rating":"orange", "cột b":"orange",
    status:"green", fandom:"blue", "type of story":"yellow", load:"gray" };
  const value = cell => typeof cell === "string" ? cell : cell?.text || "";
  function content(cell) {
    if (cell?.links) {
      const group = document.createElement("span");
      group.append(cell.text);
      for (const part of cell.links) group.append(" · ", content(part));
      return group;
    }
    if (cell?.url && /^https?:\/\//i.test(cell.url)) {
      const link = document.createElement("a");
      link.href = cell.url;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = value(cell);
      return link;
    }
    return document.createTextNode(value(cell));
  }
  try {
    const response = await fetch("assets/ao3.json");
    if (!response.ok) throw new Error();
    const tabs = await response.json();
    tabs.forEach((sheet, i) => tab.add(new Option(sheet.name, i)));
    function showSheet() {
      const sheet = tabs[tab.selectedIndex];
      const lib = document.createElement("section");
      lib.className = "library";
      lib.dataset.sheet = "";
      lib.innerHTML = '<div class="library-bar"><h2 id="ao3-heading"></h2><output aria-live="polite"></output><input type="search" aria-label="Tìm trong bảng" placeholder="Tìm truyện, tác giả, ship…"></div><div class="shelf" tabindex="0" role="region" aria-labelledby="ao3-heading"><table aria-labelledby="ao3-heading"></table></div><p hidden>Không tìm thấy mục phù hợp.</p>';
      lib.querySelector("h2").textContent = sheet.name.toLocaleUpperCase("vi");
      const table = lib.querySelector("table");
      const header = table.createTHead().insertRow();
      for (const name of sheet.columns) {
        const th = document.createElement("th");
        th.scope = "col";
        if (colors[name.toLowerCase()]) th.dataset.tag = "";
        if (/^title/i.test(name)) th.className = "sheet-title";
        if (/notes|content|describe/i.test(name)) th.className = "sheet-notes";
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = name;
        th.append(button);
        header.append(th);
      }
      const body = table.createTBody();
      for (const record of sheet.rows) {
        const row = body.insertRow();
        for (const name of sheet.columns) {
          const cell = row.insertCell();
          const data = record[name];
          if (!value(data)) continue;
          const color = colors[name.toLowerCase()];
          if (color) {
            const pill = document.createElement("span");
            pill.className = "pill " + color;
            pill.append(content(data));
            cell.append(pill);
          } else {
            cell.append(content(data));
          }
          if (/^title/i.test(name)) cell.className = "sheet-title";
        }
      }
      container.replaceChildren(lib);
      setupLibrary(lib);
    }
    container.removeAttribute("role");
    tab.parentElement.hidden = false;
    tab.onchange = showSheet;
    showSheet();
  } catch {
    container.textContent = "Chưa tải được danh sách. Bạn có thể mở bảng gốc bên dưới.";
  }
})();
