(() => {
  const grid = document.querySelector(".film-grid");
  const search = document.querySelector(".title-search");
  const input = search.querySelector("input");
  const count = search.querySelector("output");
  const empty = document.querySelector(".no-titles");
  const normalize = text => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replaceAll("đ","d");
  const node = (tag, cls, text) => {
    const element = document.createElement(tag);
    element.className = cls;
    if (text) element.textContent = text;
    return element;
  };
  const lengths = ["1–5 tập","6–10 tập","11–20 tập","21+ tập"];
  const labels = {genre:"Genre",trope:"Trope",status:"Status",creator:"Creator",length:"Số tập",country:"Quốc gia"};
  const records = Array.from(grid.querySelectorAll("article"), (card, order) => {
    const d = card.dataset;
    const episodes = Number(d.count);
    const title = card.querySelector("h3").textContent;
    const creator = card.querySelector(".dou-author").textContent;
    const attrs = {
      genre:d.genre.split("|"), trope:d.trope.split("|"), status:[d.status], creator:[creator],
      length:Number.isFinite(episodes)?[lengths[episodes<=5?0:episodes<=10?1:episodes<=20?2:3]]:[], country:[d.country || "Chưa xác định"]
    };
    return {card, order, title, episodes, attrs};
  });

  const bar = node("div","film-filters");
  const active = node("div","film-active");
  search.after(bar,active);
  const selected = new Map(Object.keys(labels).map(key=>[key,new Set()]));
  const controls = [];
  const menus = [];
  function toggle(key,value) {
    const set = selected.get(key);
    if (set.has(value)) set.delete(value);
    else set.add(value);
    update();
  }

  function addMenu(title, keys) {
    const menu = node("details","film-filter");
    const summary = node("summary","",title);
    const options = node("div","filter-options");
    menu.append(summary,options);
    bar.append(menu);
    menus.push({menu,summary,title,keys});
    menu.addEventListener("toggle",()=>{
      if (!menu.open) return;
      for (const other of menus) if (other.menu!==menu) other.menu.open=false;
      options.style.right = options.getBoundingClientRect().right > innerWidth-12 ? "0" : "";
    });
    for (const key of keys) {
      const values = key === "length" ? lengths :
        [...new Set(records.flatMap(r=>r.attrs[key]))].sort((a,b)=>a.localeCompare(b,"vi"));
      if (keys.length>1) options.append(node("strong","",labels[key]));
      for (const value of values) {
        const label = node("label","");
        const box = node("input","");
        box.type = "checkbox";
        box.onchange = () => toggle(key,value);
        label.append(box,value);
        options.append(label);
        controls.push({box,key,value});
      }
    }
  }
  for (const key of ["genre","status","trope","creator"]) addMenu(labels[key],[key]);
  addMenu("Lọc thêm",["length","country"]);
  const sort = node("select","film-sort");
  sort.setAttribute("aria-label","Sắp xếp phim");
  ["Mới thêm","Tên A–Z","Nhiều tập nhất","Ít tập nhất"].forEach((t,i)=>sort.add(new Option(t,i)));
  const sortWrap = node("label","film-sort-wrap");
  const sortText = node("span","film-sort-text","");
  sortText.setAttribute("aria-hidden","true");
  sortWrap.append(sortText, sort);
  bar.append(sortWrap);
  function closeMenus(except) {
    for (const {menu} of menus) if (!menu.contains(except)) menu.open=false;
  }
  document.addEventListener("click",event=>closeMenus(event.target));
  bar.addEventListener("keydown",event=>{
    if (event.key==="Escape") {
      const open=menus.find(m=>m.menu.open);
      if (open) { open.menu.open=false; open.summary.focus(); }
    }
  });
  for (const r of records) {
    const tags = node("div","film-tags");
    r.card.querySelector(".entry-copy").append(tags);
    for (const key of ["genre","trope"]) {
      for (const value of r.attrs[key]) {
        const chip=node("button","film-chip "+key,value);
        chip.type="button";
        chip.onclick=()=>toggle(key,value);
        controls.push({chip,key,value});
        tags.append(chip);
      }
    }
  }
  function update() {
    sortText.textContent = sort.selectedOptions[0].textContent;
    const terms=normalize(input.value.trim()).split(/\s+/);
    let visible=0;
    const compare = [
      (a,b)=>a.order-b.order,
      (a,b)=>a.title.localeCompare(b.title,"vi"),
      (a,b)=>(b.episodes || 0)-(a.episodes || 0),
      (a,b)=>(a.episodes || Infinity)-(b.episodes || Infinity)
    ][sort.selectedIndex];
    const ordered=records.slice().sort(compare);
    const cards=grid.querySelectorAll("article");
    ordered.forEach((r,i)=>{
      const text=normalize([r.title,r.card.dataset.alias || "",...Object.values(r.attrs).flat()].join(" "));
      r.card.hidden=!terms.every(t=>text.includes(t)) ||
        [...selected].some(([k,set])=>set.size && !r.attrs[k].some(v=>set.has(v)));
      if(!r.card.hidden) visible++;
    });
    if(ordered.some((r,i)=>cards[i]!==r.card)) grid.prepend(...ordered.map(r=>r.card));
    count.textContent=visible+" / "+records.length;
    empty.hidden=visible!==0;
    for(const {box,chip,key,value} of controls) {
      const pressed=selected.get(key).has(value);
      if(box) box.checked=pressed;
      else chip.setAttribute("aria-pressed",String(pressed));
    }
    for(const {summary,title,keys} of menus) {
      const n=keys.reduce((sum,k)=>sum+selected.get(k).size,0);
      summary.textContent=title+(n?" ("+n+")":"");
    }
    active.replaceChildren();
    for(const [key,set] of selected) for(const value of set) {
      const btn=node("button","film-chip "+key,value+" ×");
      btn.setAttribute("aria-label","Bỏ lọc "+labels[key]+" "+value);
      btn.onclick=()=>toggle(key,value);
      active.append(btn);
    }
    if(active.childElementCount || input.value || sort.selectedIndex) {
      const reset=node("button","film-reset","Đặt lại");
      reset.onclick=()=>{
        selected.forEach(set=>set.clear());
        input.value="";
        sort.selectedIndex=0;
        update();
      };
      active.append(reset);
    }
  }
  input.addEventListener("input",update);
  sort.onchange=update;
  update();
})();
