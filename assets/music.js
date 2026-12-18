const playlists = [...document.querySelectorAll(".music-years a")];
const charts = document.querySelectorAll(".music-chart");
const player = document.querySelector(".music-player iframe");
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

document.querySelectorAll(".music-chart li[data-preview]").forEach(row => {
  const title = row.querySelector("strong").textContent;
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
      const audio = new Audio(row.dataset.preview);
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
});
window.addEventListener("pagehide", stopPreview);

function selectPlaylist(index) {
  stopPreview();
  const selected = playlists[index];
  playlists.forEach((link, i) => {
    if (i === index) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
    charts[i].hidden = i !== index;
  });
  const url = new URL(selected.href);
  url.hostname = "embed.music.apple.com";
  if (player.src !== url.href) player.src = url.href;
  player.title = "Apple Music · " + selected.dataset.title;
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
