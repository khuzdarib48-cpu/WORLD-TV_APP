(function () {
  const FALLBACK_DATA = {
    events: [
      {
        id: "ev-cricket-1",
        title: "Cricket Live Match",
        sport: "Cricket",
        status: "LIVE",
        streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
      },
      {
        id: "ev-football-1",
        title: "Football Championship",
        sport: "Football",
        status: "LIVE",
        streamUrl: "https://test-streams.mux.dev/pts_shift/index.m3u8"
      },
      {
        id: "ev-other-1",
        title: "Sports Highlights",
        sport: "Other",
        status: "LIVE",
        streamUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4"
      }
    ],
    tv: [
      {
        id: "tv-1",
        name: "World Sports HD",
        category: "Sports",
        streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
      },
      {
        id: "tv-2",
        name: "Global News 24",
        category: "News",
        streamUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4"
      },
      {
        id: "tv-3",
        name: "Cinema Plus",
        category: "Entertainment",
        streamUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4"
      }
    ],
    radio: [
      {
        id: "rad-1",
        name: "World FM Radio",
        category: "Music",
        streamUrl: "https://stream.live.vc.bbcmedia.co.uk/bbc_world_service"
      },
      {
        id: "rad-2",
        name: "Sports Talk Radio",
        category: "Sports",
        streamUrl: "https://stream.live.vc.bbcmedia.co.uk/bbc_radio_one"
      }
    ]
  };

  const state = {
    tab: "EVENTS",
    sport: "All",
    events: [],
    tv: [],
    radio: [],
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
    const candidates = [
      "#app",
      "#root",
      "main",
      ".app-container",
      ".content",
      "#content"
    ];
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
      if (window.__wtvHls) {
        window.__wtvHls.destroy();
      }
      const hls = new window.Hls();
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => {});
      });
      window.__wtvHls = hls;
    } else {
      video.src = url;
      video.play().catch(() => {});
    }
  }

  function normalizeData(raw) {
    if (!raw || typeof raw !== "object") return FALLBACK_DATA;

    const events = Array.isArray(raw.events) && raw.events.length ? raw.events : FALLBACK_DATA.events;
    const tv =
      Array.isArray(raw.tv) && raw.tv.length
        ? raw.tv
        : Array.isArray(raw.channels) && raw.channels.length
        ? raw.channels
        : FALLBACK_DATA.tv;
    const radio = Array.isArray(raw.radio) && raw.radio.length ? raw.radio : FALLBACK_DATA.radio;

    return {
      events: events.map((e, i) => ({
        id: e.id || "ev-" + i,
        title: e.title || e.name || "Live Event " + (i + 1),
        sport: e.sport || e.category || "Other",
        status: e.status || "LIVE",
        streamUrl: e.streamUrl || e.url || e.stream || FALLBACK_DATA.events[0].streamUrl
      })),
      tv: tv.map((c, i) => ({
        id: c.id || "tv-" + i,
        name: c.name || c.title || "TV Channel " + (i + 1),
        category: c.category || c.group || "Live TV",
        streamUrl: c.streamUrl || c.url || c.stream || FALLBACK_DATA.tv[0].streamUrl
      })),
      radio: radio.map((r, i) => ({
        id: r.id || "rad-" + i,
        name: r.name || r.title || "Radio " + (i + 1),
        category: r.category || "Radio",
        streamUrl: r.streamUrl || r.url || r.stream || FALLBACK_DATA.radio[0].streamUrl
      }))
    };
  }

  async function loadChannels() {
    try {
      const res = await fetch("./channels.json?v=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const json = await res.json();
      const norm = normalizeData(json);
      state.events = norm.events;
      state.tv = norm.tv;
      state.radio = norm.radio;
    } catch (_) {
      state.events = FALLBACK_DATA.events;
      state.tv = FALLBACK_DATA.tv;
      state.radio = FALLBACK_DATA.radio;
      state.statusMsg = "Built-in demo channels active";
    }
    render();
  }

  function getFilteredEvents() {
    if (state.sport === "All") return state.events;
    return state.events.filter(
      (ev) => String(ev.sport || "").toLowerCase() === state.sport.toLowerCase()
    );
  }

  function renderCard(item, subtitle, badge) {
    const fav = isFavorite(item.id);
    const card = document.createElement("div");
    card.style.cssText =
      "background:#111827;border:1px solid #1f2937;border-radius:12px;padding:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;";

    const info = document.createElement("div");
    info.innerHTML = `
      <div style="font-size:11px;color:#60a5fa;font-weight:700;margin-bottom:4px;">${badge}</div>
      <div style="font-size:15px;font-weight:700;color:#f9fafb;">${item.title || item.name}</div>
      <div style="font-size:12px;color:#9ca3af;margin-top:2px;">${subtitle}</div>
    `;

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:8px;flex-shrink:0;";

    const watchBtn = document.createElement("button");
    watchBtn.type = "button";
    watchBtn.textContent = "Watch";
    watchBtn.style.cssText =
      "background:#2563eb;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;";
    watchBtn.addEventListener("click", () => {
      playStream(item.title || item.name, item.streamUrl);
    });

    const favBtn = document.createElement("button");
    favBtn.type = "button";
    favBtn.textContent = fav ? "Saved" : "Save";
    favBtn.style.cssText = `background:${fav ? "#065f46" : "#1f2937"};color:#fff;border:1px solid #374151;border-radius:8px;padding:8px 10px;font-weight:600;cursor:pointer;`;
    favBtn.addEventListener("click", () => {
      toggleFavorite({
        id: item.id,
        title: item.title || item.name,
        category: subtitle,
        streamUrl: item.streamUrl
      });
    });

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
    ["EVENTS", "LIVE TV", "LIVE RADIO", "FAVOURITES"].forEach((tabName) => {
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

    if (state.tab === "EVENTS") {
      const filters = document.createElement("div");
      filters.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;";
      ["All", "Cricket", "Football", "Other"].forEach((sp) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = sp;
        const active = state.sport === sp;
        b.style.cssText = `padding:6px 12px;border-radius:999px;border:1px solid ${
          active ? "#60a5fa" : "#374151"
        };background:${active ? "#1e3a8a" : "#0f172a"};color:#e5e7eb;cursor:pointer;`;
        b.addEventListener("click", () => {
          state.sport = sp;
          render();
        });
        filters.appendChild(b);
      });
      root.appendChild(filters);
    }

    const list = document.createElement("div");
    list.style.cssText = "display:flex;flex-direction:column;gap:10px;";

    if (state.tab === "EVENTS") {
      const items = getFilteredEvents();
      if (!items.length) {
        list.innerHTML = `<div style="padding:24px;text-align:center;background:#111827;border-radius:12px;color:#9ca3af;">No ${state.sport} events right now.</div>`;
      } else {
        items.forEach((ev) => list.appendChild(renderCard(ev, ev.sport, ev.status || "LIVE")));
      }
    } else if (state.tab === "LIVE TV") {
      state.tv.forEach((ch) => list.appendChild(renderCard(ch, ch.category, "LIVE TV")));
    } else if (state.tab === "LIVE RADIO") {
      state.radio.forEach((rad) => list.appendChild(renderCard(rad, rad.category, "LIVE RADIO")));
    } else if (state.tab === "FAVOURITES") {
      if (!state.favorites.length) {
        list.innerHTML = `<div style="padding:24px;text-align:center;background:#111827;border-radius:12px;color:#9ca3af;">No saved channels yet. Tap Save on any channel.</div>`;
      } else {
        state.favorites.forEach((fav) =>
          list.appendChild(renderCard(fav, fav.category || "Saved", "FAVOURITE"))
        );
      }
    }

    root.appendChild(list);

    if (state.statusMsg) {
      const note = document.createElement("div");
      note.textContent = state.statusMsg;
      note.style.cssText = "margin-top:12px;font-size:12px;color:#9ca3af;";
      root.appendChild(note);
    }
  }

  function wireExistingControlsIfAny() {
    document.querySelectorAll("button, a").forEach((el) => {
      const txt = (el.textContent || "").trim().toUpperCase();
      if (txt === "BROWSE LIVE TV") {
        el.addEventListener("click", (e) => {
          e.preventDefault();
          state.tab = "LIVE TV";
          render();
        });
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      wireExistingControlsIfAny();
      render();
      loadChannels();
    });
  } else {
    wireExistingControlsIfAny();
    render();
    loadChannels();
  }
})();
