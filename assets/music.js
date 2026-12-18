const playlists = [...document.querySelectorAll(".music-years a")];
const trackList = document.querySelector(".music-chart ol");
const cover = document.querySelector(".music-player img");
const directLink = document.querySelector(".music-player a");

const message = document.querySelector(".preview-message");
let current = null;

function stopPreview() {
  message.hidden = true;
  if (!current) return;
  const { audio, render } = current;
  current = null;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  render(false);
}

function createRow(id, index) {
  const { title, artist, cover, url, preview } = replayTracks[id];
  const row = document.createElement("li");
  row.innerHTML = '<a target="_blank" rel="noopener"><span></span><img alt="" loading="lazy" width="46" height="46"><div><strong></strong><small></small></div></a>';
  row.querySelector("a").href = url;
  row.querySelector("span").textContent = String(index + 1).padStart(2, "0");
  row.querySelector("img").src = cover;
  row.querySelector("strong").textContent = title;
  row.querySelector("small").textContent = artist;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "preview-play";
  function render(playing) {
    button.classList.toggle("playing", playing);
    button.title = (playing ? "Tạm dừng" : "Nghe thử") + " · " + title;
    button.setAttribute("aria-label", button.title);
  }
  render(false);
  row.append(button);
  button.addEventListener("click", () => {
    if (current?.button !== button) {
      stopPreview();
      const audio = new Audio(preview);
      current = { button, audio, render };
      audio.onended = () => { if (current?.audio === audio) stopPreview(); };
      audio.onpause = () => { if (current?.audio === audio) render(false); };
      audio.onplay = () => { if (current?.audio === audio) render(true); };
    }
    const { audio } = current;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    audio.play().catch(error => {
      if (current?.audio !== audio || error.name === "AbortError") return;
      stopPreview();
      message.textContent = "Không phát được đoạn nghe thử. Bấm tên bài để mở Apple Music.";
      message.hidden = false;
    });
  });
  return row;
}
window.addEventListener("pagehide", stopPreview);

function selectPlaylist(index) {
  stopPreview();
  const selected = playlists[index];
  playlists.forEach((link, i) => {
    if (i === index) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  });
  const url = new URL(selected.href);
  const playlist = url.pathname.split("/").at(-2);
  const tracks = replayOrder[playlist];
  document.querySelector("#playlist-title").textContent = selected.dataset.title;
  document.querySelector(".song-count").textContent = tracks.length + " bài hát";
  trackList.replaceChildren(...tracks.map(createRow));
  trackList.scrollTop = 0;
  cover.src = "assets/replay-covers/" + playlist + ".jpg";
  cover.alt = selected.dataset.title;
  directLink.href = selected.href;
}

playlists.forEach((link, index) => {
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    selectPlaylist(index);
  });
});
selectPlaylist(0);
