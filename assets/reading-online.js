// Public project settings only. A blank URL keeps the static tracker operational.
const projectUrl = "";
const publishableKey = "";

if (projectUrl && publishableKey) connect().catch(console.error);

async function connect() {
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.49.4");
  const client = createClient(projectUrl, publishableKey);
  const panel = document.createElement("div");
  const login = document.createElement("button");
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  panel.className = "filters";
  panel.append(login, status);
  document.querySelector(".library").before(panel);
  const libraries = new Map();
  let session;
  let editor = false;

  async function write(library, row_id, col, value) {
    status.textContent = "Đang lưu…";
    const { error } = await client.from("reading_cells").upsert({library,row_id,col,value});
    if (error) { status.textContent = "Chưa lưu được. " + error.message; return; }
    apply({library,row_id,col,value});
    status.textContent = "Đã lưu";
  }
  for (const lib of document.querySelectorAll(".library")) {
    const id = lib.querySelector("table").getAttribute("aria-labelledby");
    const rows = new Map();
    for (const row of lib.querySelector("tbody").rows) {
      const key = row.querySelector(".expand").dataset.page.split("/").pop();
      row.dataset.key = key;
      rows.set(key,row);
    }
    const add = document.createElement("button");
    add.textContent = "+ Thêm truyện";
    add.type = "button";
    add.hidden = true;
    lib.querySelector(".library-bar").append(add);
    add.onclick = () => {
      const value = prompt("Tên truyện mới");
      if (value?.trim()) write(id, "new-" + crypto.randomUUID(), 1, value.trim());
    };
    lib.querySelector("tbody").addEventListener("click", e => {
      const cell = e.target.closest("td");
      if (!editor || !cell || e.target.closest(".expand")) return;
      e.preventDefault();
      e.stopPropagation();
      const copy = cell.cloneNode(true);
      copy.querySelector(".expand")?.remove();
      const initial = copy.textContent.trim();
      const label = lib.querySelectorAll("th")[cell.cellIndex].textContent;
      const value = prompt("Chỉnh " + label, initial);
      if (value !== null && value !== initial) write(id,cell.parentElement.dataset.key,cell.cellIndex,value);
    }, true);
    libraries.set(id,{lib,rows,add});
  }

  function apply({library,row_id,col,value}) {
    const group = libraries.get(library);
    if (!group) return;
    let row = group.rows.get(row_id);
    if (!row) {
      if (!row_id.startsWith("new-")) return;
      row = group.lib.querySelector("tbody").insertRow();
      row.dataset.key = row_id;
      for (let i=0; i<11; i++) row.insertCell();
      group.rows.set(row_id,row);
    }
    const cell = row.cells[col];
    const reader = cell.querySelector(".expand");
    const link = cell.querySelector("a");
    const tag = [0,2,3,4,6,7,8].includes(col);
    const content = tag ? document.createElement("span") : link || document.createTextNode("");
    if (tag) content.className = cell.querySelector(".pill")?.className || "pill blue";
    content.textContent = value;
    cell.replaceChildren(content);
    if (reader) cell.append(reader);
    const body = row.parentElement;
    body.append(...group.rows.values());
    window.setupLibrary(group.lib);
  }

  async function access() {
    session = (await client.auth.getSession()).data.session;
    editor = false;
    if (session) {
      const result = await client.from("reading_editors").select("user_id").eq("user_id",session.user.id).maybeSingle();
      editor = !!result.data;
    }
    login.textContent = session ? "Đăng xuất" : "Đăng nhập để sửa";
    for (const {add} of libraries.values()) add.hidden = !editor;
  }
  login.onclick = async () => {
    if (session) await client.auth.signOut();
    else {
      const email = prompt("Email của chủ bảng");
      if (!email) return;
      const {error} = await client.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:location.href.split("#")[0]}});
      status.textContent = error ? error.message : "Kiểm tra email để đăng nhập.";
    }
    await access();
  };
  await access();
  client.channel("reading-tables").on("postgres_changes",
    {event:"*",schema:"public",table:"reading_cells"}, event => apply(event.new)
  ).subscribe(async state => {
    if (state !== "SUBSCRIBED") return;
    for (let offset=0;;offset+=500) {
      const {data,error} = await client.from("reading_cells").select("*")
        .order("library").order("row_id").order("col").range(offset,offset+499);
      if (error) { status.textContent = error.message; break; }
      for (const record of data) apply(record);
      if (data.length < 500) break;
    }
  });
}
