(function () {
  const state = {
    tab: "LIVE TV",
    country: "All",
    tv: [],
    favorites: loadFavorites(),
    statusMsg: ""
  };

  function loadFavorites() {
    try {
      const raw = localStorage.getItem("world_tv_favs_v1");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem("world_tv_favs_v1", JSON.stringify(state.favorites));
    } catch (_) {}
  }

  function isFavorite(id) {
    return state.favorites.some((item) => item.id === id);
  }

  function toggleFavorite(item) {
    if (isFavorite(item.id)) {
      state.favorites = state.favorites.filter((x) => x.id !== item.id);
    } else {
      state.favorites.push(item);
    }
    saveFavorites();
    render();
  }

  function findMountRoot() {
    const candidates = ["#app", "#root", "main", ".app-container", ".content", "#content"];
    for (const sel of candidates) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    let mount = document.getElementById("world-tv-mount");
    if (!mount) {
      mount = document.createElement("div");
      mount.id = "world-tv-mount";
      document.body.appendChild(mount);
    }
    return mount;
  }

  function ensurePlayerElement() {
    let video = document.querySelector("video#wtv-player, video");
    if (!video) {
      const wrap = document.createElement("div");
      wrap.id = "wtv-player-wrap";
      wrap.style.cssText =
        "position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#0b1220;border-top:1px solid #334155;padding:8px;display:flex;flex-direction:column;gap:6px;";
      wrap.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;color:#e2e8f0;font-size:13px;padding:0 4px;">
          <span id="wtv-now-playing">Ready to play</span>
          <button id="wtv-close-player" type="button" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:6px;padding:2px 8px;cursor:pointer;">Hide</button>
        </div>
        <video id="wtv-player" controls playsinline style="width:100%;max-height:210px;border-radius:8px;background:#000;"></video>
      `;
      document.body.appendChild(wrap);
      video = wrap.querySelector("video");
      wrap.querySelector("#wtv-close-player").addEventListener("click", () => {
        video.pause();
        wrap.style.display = "none";
      });
    }
    return video;
  }

  function playStream(title, url) {
    if (!url) return;
    const video = ensurePlayerElement();
    const wrap = video.closest("#wtv-player-wrap");
    if (wrap) wrap.style.display = "flex";
    const label = document.getElementById("wtv-now-playing");
    if (label) label.textContent = "Playing: " + title;

    if (window.Hls && window.Hls.isSupported() && url.includes(".m3u8")) {
      if (window.__wtvHls) window.__wtvHls.destroy();
      const hls = new window.Hls();
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(window.Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
      window.__wtvHls = hls;
    } else {
      video.src = url;
      video.play().catch(() => {});
    }
  }

  function parseM3U(text) {
    const lines = text.split(/\r?\n/);
    const channels = [];
    let current = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith("#EXTINF:")) {
        const groupMatch = line.match(/group-title="([^"]*)"/i);
        const commaIdx = line.lastIndexOf(",");
        const name = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : "TV Channel";
        current = {
          id: "m3u-" + channels.length,
          name,
          category: (groupMatch && groupMatch[1]) || "World",
          streamUrl: ""
        };
      } else if (!line.startsWith("#") && current) {
        current.streamUrl = line;
        channels.push(current);
        current = null;
      }
    }
    return channels;
  }

  async function loadChannels() {
    try {
      const res = await fetch("./playlist.m3u?v=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const text = await res.text();
      const parsed = parseM3U(text);
      state.tv = parsed;
      state.statusMsg = `Loaded ${parsed.length} channels from playlist.m3u`;
    } catch (_) {
      state.tv = [];
      state.statusMsg = "playlist.m3u load failed";
    }
    render();
  }

  function getCountries() {
    const set = new Set(["All"]);
    state.tv.forEach((ch) => {
      if (ch.category) set.add(ch.category);
    });
    return Array.from(set);
  }

  function renderCard(item) {
    const fav = isFavorite(item.id);
    const card = document.createElement("div");
    card.style.cssText =
      "background:#111827;border:1px solid #1f2937;border-radius:12px;padding:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;";

    const info = document.createElement("div");
    info.innerHTML = `
      <div style="font-size:11px;color:#60a5fa;font-weight:700;margin-bottom:4px;">${item.category}</div>
      <div style="font-size:15px;font-weight:700;color:#f9fafb;">${item.name}</div>
    `;

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:8px;flex-shrink:0;";

    const watchBtn = document.createElement("button");
    watchBtn.type = "button";
    watchBtn.textContent = "Watch";
    watchBtn.style.cssText =
      "background:#2563eb;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;";
    watchBtn.addEventListener("click", () => playStream(item.name, item.streamUrl));

    const favBtn = document.createElement("button");
    favBtn.type = "button";
    favBtn.textContent = fav ? "Saved" : "Save";
    favBtn.style.cssText = `background:${fav ? "#065f46" : "#1f2937"};color:#fff;border:1px solid #374151;border-radius:8px;padding:8px 10px;font-weight:600;cursor:pointer;`;
    favBtn.addEventListener("click", () => toggleFavorite(item));

    actions.appendChild(watchBtn);
    actions.appendChild(favBtn);
    card.appendChild(info);
    card.appendChild(actions);
    return card;
  }

  function render() {
    const root = findMountRoot();
    root.innerHTML = "";
    root.style.cssText =
      "max-width:960px;margin:0 auto;padding:12px 12px 160px;font-family:system-ui,-apple-system,sans-serif;color:#f3f4f6;";

    const tabsBar = document.createElement("div");
    tabsBar.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;";
    ["LIVE TV", "FAVOURITES"].forEach((tabName) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = tabName;
      const active = state.tab === tabName;
      btn.style.cssText = `padding:9px 14px;border-radius:999px;border:1px solid ${
        active ? "#3b82f6" : "#374151"
      };background:${active ? "#1d4ed8" : "#111827"};color:#fff;font-weight:700;cursor:pointer;`;
      btn.addEventListener("click", () => {
        state.tab = tabName;
        render();
      });
      tabsBar.appendChild(btn);
    });
    root.appendChild(tabsBar);

    if (state.tab === "LIVE TV") {
      const filters = document.createElement("div");
      filters.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;";
      getCountries().forEach((c) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = c;
        const active = state.country === c;
        b.style.cssText = `padding:6px 12px;border-radius:999px;border:1px solid ${
          active ? "#60a5fa" : "#374151"
        };background:${active ? "#1e3a8a" : "#0f172a"};color:#e5e7eb;cursor:pointer;`;
        b.addEventListener("click", () => {
          state.country = c;
          render();
        });
        filters.appendChild(b);
      });
      root.appendChild(filters);
    }

    const list = document.createElement("div");
    list.style.cssText = "display:flex;flex-direction:column;gap:10px;";

    const items =
      state.tab === "FAVOURITES"
        ? state.favorites
        : state.country === "All"
        ? state.tv
        : state.tv.filter((ch) => ch.category === state.country);

    if (!items.length) {
      list.innerHTML = `<div style="padding:24px;text-align:center;background:#111827;border-radius:12px;color:#9ca3af;">No channels found.</div>`;
    } else {
      items.forEach((ch) => list.appendChild(renderCard(ch)));
    }

    root.appendChild(list);

    if (state.statusMsg) {
      const note = document.createElement("div");
      note.textContent = state.statusMsg;
      note.style.cssText = "margin-top:12px;font-size:12px;color:#9ca3af;";
      root.appendChild(note);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      render();
      loadChannels();
    });
  } else {
    render();
    loadChannels();
  }
})();
