const $ = (s) => document.querySelector(s),
  all = (s) => document.querySelectorAll(s);
const root = document.documentElement,
  nav = $("#nav"),
  menu = $("#menu"),
  modal = $("dialog"),
  film = $("video");
function waves() {
  const c = $("#waves"),
    w = c.clientWidth,
    h = c.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  c.width = w * d;
  c.height = h * d;
  const g = c.getContext("2d");
  g.scale((d * w) / 1440, (d * h) / 810);
  const light = root.classList.contains("light");
  for (let side = 0; side < 2; side++) {
    g.save();
    if (side) {
      g.translate(1440, 0);
      g.scale(-1, 1);
    }
    const fade = g.createLinearGradient(0, 0, 660, 0);
    const rgb = light ? "0,139,122" : side ? "40,255,150" : "49,255,161";
    [0, 0.36, 0.72, 1].forEach((stop, i) =>
      fade.addColorStop(
        stop,
        "rgba(" + rgb + "," + [0.58, 0.43, 0.16, 0][i] + ")",
      ),
    );
    g.strokeStyle = fade;
    g.lineWidth = 1;
    for (let i = 0; i < 57; i++) {
      const t = i / 56;
      g.beginPath();
      g.moveTo(-40, (side ? 175 : 126) + t * 390);
      g.bezierCurveTo(
        180,
        (side ? 15 : 255) + t * 415,
        230 + 120 * t,
        (side ? 580 : 500) - t * 246,
        465 + 110 * t,
        465 + t * 106,
      );
      g.bezierCurveTo(635, 500 + 140 * t, 670, 565, 800, 578);
      g.globalAlpha = 0.46 + 0.54 * Math.sin(Math.PI * (t * 0.91 + 0.08));
      g.stroke();
    }
    g.restore();
  }
}
function theme(light) {
  root.classList.toggle("light", light);
  $("#heroImage").src = light ? "assets/light.png" : "assets/dashboard.png";
  $("#theme").setAttribute(
    "aria-label",
    light ? "Switch to dark theme" : "Switch to light theme",
  );
  waves();
}
let saved;
try {
  saved = localStorage.getItem("dn-theme");
} catch {}
theme(saved === "light");
window.addEventListener("resize", waves);
$("#theme").onclick = () => {
  const light = !root.classList.contains("light");
  theme(light);
  try {
    localStorage.setItem("dn-theme", light ? "light" : "dark");
  } catch {}
};
function setMenu(open) {
  nav.classList.toggle("open", open);
  menu.setAttribute("aria-expanded", open);
}
menu.onclick = () => setMenu(!nav.classList.contains("open"));
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) setMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") setMenu(false);
});
all("[data-image]").forEach(
  (b) =>
    (b.onclick = () => {
      all("[data-image]").forEach((x) =>
        x.setAttribute("aria-pressed", x === b),
      );
      $("#gallery").src = "assets/" + b.dataset.image + ".png";
      $("#gallery").alt = "Devroft " + b.textContent;
    }),
);
function preview(image) {
  const pic = $("dialog img");
  film.hidden = !!image;
  pic.hidden = !image;
  if (image) {
    pic.src = image.src;
    pic.alt = image.alt;
  }
  modal.showModal();
  if (!image) film.play().catch(() => {});
}
$("#watch").onclick = (e) => {
  e.preventDefault();
  preview();
};
$("#replay").onclick = () => preview();
$("#zoom").onclick = () => preview($("#gallery"));
$("#close").onclick = () => modal.close();
modal.onclick = (e) => {
  if (e.target === modal) modal.close();
};
modal.onclose = () => film.pause();
const api = "https://api.github.com/repos/leofrichudde/Devroft";
async function json(url) {
  const r = await fetch(api + url, {
    credentials: "omit",
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw Error("GitHub data unavailable");
  return r.json();
}
const fmt = (n) => Number(n).toLocaleString("en-US");
async function stats() {
  const [repo, latest] = await Promise.all([
    json(""),
    json("/releases/latest"),
  ]);
  if (!/^v\d+\.\d+\.\d+$/.test(latest.tag_name)) return;
  const version = latest.tag_name.slice(1),
    prefix =
      "https://github.com/leofrichudde/Devroft/releases/download/" +
      latest.tag_name +
      "/Devroft-" +
      version +
      "-";
  const urls = Array.from(all("[data-file]"), (a) => [
    a,
    prefix + a.dataset.file,
  ]);
  if (
    urls.every(([, url]) =>
      latest.assets.some((x) => x.browser_download_url === url),
    )
  ) {
    urls.forEach(([a, url]) => (a.href = url));
    all("[data-version]").forEach((a) => (a.textContent = latest.tag_name));
  }
  let sum = 0;
  for (let page = 1; page <= 20; page++) {
    const releases = await json("/releases?per_page=100&page=" + page);
    for (const release of releases)
      if (!release.draft && !release.prerelease)
        for (const a of release.assets)
          if (/-x64-(setup|portable)\.exe$/.test(a.name))
            sum += a.download_count;
    if (releases.length < 100) break;
    if (page === 20) return;
  }
  $("#stars").textContent = $("#starCount").textContent = fmt(
    repo.stargazers_count,
  );
  $("#downloads").textContent = fmt(sum);
  $("#fresh").textContent = "Source · GitHub Releases & repository";
}
if (location.protocol !== "file:") if (location.protocol !== "file:") stats().catch(() => {});
