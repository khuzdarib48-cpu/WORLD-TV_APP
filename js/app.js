(() => {
  "use strict";

  const STORAGE_KEYS = {
    FAVOURITES: "world_tv_favourites_v1",
    STATUS_CACHE: "world_tv_status_v1",
    ACTIVE_TAB: "world_tv_tab_v1"
  };

  const DEFAULT_DATA = {
    events: [],
    radio: [
      {
        id: "radio-1",
        name: "BBC World Service",
        country: "United Kingdom",
        category: "News",
        streams: ["https://stream.live.vc.bbcmedia.co.uk/bbc_world_service"]
      }
    ],
    channels: [
      {
        id: "demo-1",
        name: "Big Buck Bunny (Demo)",
        country: "Global",
        category: "Movies",
        streams: [
          "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
        ]
      },
      {
        id: "demo-2",
        name: "Sintel Sample Stream",
        country: "Netherlands",
        category: "Movies",
        streams: [
          "https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8"
        ]
      }
    ]
  };

  const state = {
    tab: loadStorage(STORAGE_KEYS.ACTIVE_TAB, "events"),
    search: "",
    country: "ALL",
    category: "ALL",
    eventFilter: "ALL",
    statusFilter: "ALL",
    events: [],
    channels: [],
    radio: [],
    favourites: new Set(loadStorage(STORAGE_KEYS.FAVOURITES, [])),
    statuses: loadStorage(STORAGE_KEYS.STATUS_CACHE, {}),
    player: {
      item: null,
      sourceIndex: 0,
      paused: false
    }
  };

  const $ = (sel) => document.querySelector(sel); const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function loadStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors
    }
  }

  function showToast(msg) {
    let toast = $("#toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "toast";
      toast.className = "toast hidden";
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.add("hidden"), 2400);
  }

  function normalizeItem(item, index, type) {
    const streams = Array.isArray(item.streams)
      ? item.streams.filter(Boolean)
      : [item.url, item.stream, item.hls].filter(Boolean);
    return {
      id: String(item.id || `${type}-${index}`),
      name: String(item.name || item.title || `Stream ${index + 1}`),
      country: String(item.country || "Global"),
      category: String(item.category || item.group || "General"),
      sport: String(item.sport || item.category || "Other"),
      streams,
      type
    };
  }

  async function loadPlaylist() {
    try {
      const res = await fetch("./channels.json", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();

      const rawChannels = Array.isArray(data)
        ? data
        : Array.isArray(data.channels)
          ? data.channels
          : [];
      const rawEvents = Array.isArray(data.events) ? data.events : [];
      const rawRadio = Array.isArray(data.radio) ? data.radio : [];

      state.channels = (rawChannels.length ? rawChannels : DEFAULT_DATA.channels)
        .map((c, i) => normalizeItem(c, i, "tv"));
      state.events = rawEvents.map((e, i) => normalizeItem(e, i, "event"));
      state.radio = (rawRadio.length ? rawRadio : DEFAULT_DATA.radio)
        .map((r, i) => normalizeItem(r, i, "radio"));
    } catch {
      state.channels = DEFAULT_DATA.channels.map((c, i) => normalizeItem(c, i, "tv"));
      state.events = DEFAULT_DATA.events.map((e, i) => normalizeItem(e, i, "event"));
      state.radio = DEFAULT_DATA.radio.map((r, i) => normalizeItem(r, i, "radio"));
    }
  }

  function getStatus(id) {
    return state.statuses[id] || "checking";
  }

  async function checkStreamStatus(item) {
    if (!item.streams || !item.streams.length) {
      state.statuses[item.id] = "offline";
      return;
    }
    state.statuses[item.id] = "checking";
    render();

    const url = item.streams[0];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      await fetch(url, { mode: "no-cors", signal: controller.signal, cache: "no-store" });
      state.statuses[item.id] = "live";
    } catch {
      state.statuses[item.id] = "offline";
    } finally {
      clearTimeout(timer);
      saveStorage(STORAGE_KEYS.STATUS_CACHE, state.statuses);
      render();
    }
  }

  async function checkAllVisibleStatuses(items) {
    const batch = items.slice(0, 12);
    await Promise.all(batch.map((item) => checkStreamStatus(item)));
  }

  function setTab(tabName) {
    state.tab = tabName;
    saveStorage(STORAGE_KEYS.ACTIVE_TAB, tabName);
    closeDrawer();
    render();
  }

  function openDrawer() {
    const drawer = $("#drawer") \vert{}\vert{} $(".drawer");
    const scrim = $("#drawer-scrim") \vert{}\vert{} $(".drawer-scrim");
    if (drawer) drawer.classList.add("open");
    if (scrim) scrim.classList.remove("hidden");
  }

  function closeDrawer() {
    const drawer = $("#drawer") \vert{}\vert{} $(".drawer");
    const scrim = $("#drawer-scrim") \vert{}\vert{} $(".drawer-scrim");
    if (drawer) drawer.classList.remove("open");
    if (scrim) scrim.classList.add("hidden");
  }

  function toggleFavourite(id) {
    if (state.favourites.has(id)) {
      state.favourites.delete(id);
      showToast("Removed from Favourites");
    } else {
      state.favourites.add(id);
      showToast("Added to Favourites");
    }
    saveStorage(STORAGE_KEYS.FAVOURITES, Array.from(state.favourites));
    render();
  }

  function playItem(item, sourceIndex = 0) {
    if (!item || !item.streams || !item.streams.length) {
      showToast("No stream URL available");
      return;
    }
    state.player.item = item;
    state.player.sourceIndex = sourceIndex % item.streams.length;
    state.player.paused = false;

    const url = item.streams[state.player.sourceIndex];
    const video = $("video");
    const audio = $("audio");
    const mediaEl = item.type === "radio" && audio ? audio : video;

    if (mediaEl) {
      if (window.Hls && window.Hls.isSupported() && url.includes(".m3u8")) {
        if (playItem._hls) {
          playItem._hls.destroy();
          playItem._hls = null;
        }
        const hls = new window.Hls();
        hls.loadSource(url);
        hls.attachMedia(mediaEl);
        hls.on(window.Hls.Events.MANIFEST_PARSED, () => mediaEl.play().catch(() => {}));
        hls.on(window.Hls.Events.ERROR, (_, data) => {
          if (data && data.fatal) switchNextSource();
        });
        playItem._hls = hls;
      } else {
        mediaEl.src = url;
        mediaEl.play().catch(() => {});
      }
    }

    renderMiniPlayer();
  }

  function switchNextSource() {
    const item = state.player.item;
    if (!item || !item.streams || item.streams.length <= 1) {
      showToast("No alternate source");
      return;
    }
    const nextIdx = (state.player.sourceIndex + 1) % item.streams.length;
    showToast(`Switching source (${nextIdx + 1}/${item.streams.length})`);
    playItem(item, nextIdx);
  }

  function togglePlayPause() {
    const mediaEl = $("video") \vert{}\vert{} $("audio");
    if (!mediaEl || !state.player.item) return;
    if (mediaEl.paused) {
      mediaEl.play().catch(() => {});
      state.player.paused = false;
    } else {
      mediaEl.pause();
      state.player.paused = true;
    }
    renderMiniPlayer();
  }

  function closeMiniPlayer() {
    const mediaEl = $("video") \vert{}\vert{} $("audio");
    if (mediaEl) {
      mediaEl.pause();
      mediaEl.removeAttribute("src");
    }
    if (playItem._hls) {
      playItem._hls.destroy();
      playItem._hls = null;
    }
    state.player.item = null;
    renderMiniPlayer();
  }

  function renderMiniPlayer() {
    const mini = $("#mini-player") \vert{}\vert{} $(".mini-player");
    if (!mini) return;
    if (!state.player.item) {
      mini.classList.add("hidden");
      return;
    }
    mini.classList.remove("hidden");
    const titleEl = mini.querySelector("[data-mini-title]") || mini.querySelector(".mini-title");
    if (titleEl) {
      const srcInfo = `Source ${state.player.sourceIndex + 1}/${state.player.item.streams.length}`;
      titleEl.textContent = `${state.player.item.name} • ${srcInfo}`;
    }
    const toggleBtn = mini.querySelector("[data-mini-toggle]");
    if (toggleBtn) {
      toggleBtn.textContent = state.player.paused ? "Play" : "Pause";
    }
  }

  function filterItems(list, { checkCountry = false, checkCategory = false, checkEvent = false } = {}) {
    return list.filter((item) => {
      if (state.search) {
        const q = state.search.toLowerCase();
        const hay = `${item.name} ${item.country} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (checkCountry && state.country !== "ALL" && item.country !== state.country) {
        return false;
      }
      if (checkCategory && state.category !== "ALL" && item.category !== state.category) {
        return false;
      }
      if (checkEvent && state.eventFilter !== "ALL" && item.sport !== state.eventFilter) {
        return false;
      }
      if (state.statusFilter !== "ALL") {
        const st = getStatus(item.id);
        if (st !== state.statusFilter.toLowerCase()) return false;
      }
      return true;
    });
  }

  function createCard(item) {
    const card = document.createElement("div");
    card.className = "card";

    const status = getStatus(item.id);
    const badge = document.createElement("span");
    badge.className = `badge ${status}`;
    badge.textContent = status.toUpperCase();

    const title = document.createElement("div");
    title.style.fontWeight = "700";
    title.textContent = item.name;

    const meta = document.createElement("div");
    meta.style.color = "var(--muted)";
    meta.style.fontSize = "0.8rem";
    meta.textContent = `${item.country} • ${item.category}`;

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "6px";
    actions.style.marginTop = "auto";

    const watchBtn = document.createElement("button");
    watchBtn.className = "btn-primary";
    watchBtn.style.flex = "1";
    watchBtn.textContent = "Watch";
    watchBtn.addEventListener("click", () => playItem(item, 0));

    const favBtn = document.createElement("button");
    favBtn.className = "chip";
    favBtn.textContent = state.favourites.has(item.id) ? "★" : "☆";
    favBtn.addEventListener("click", () => toggleFavourite(item.id));

    actions.append(watchBtn, favBtn);
    card.append(badge, title, meta, actions);
    return card;
  }

  function populateCountrySelect() {
    const select = $("#country-select");
    if (!select) return;
    const countries = Array.from(new Set(state.channels.map((c) => c.country))).sort();
    const current = state.country;
    select.innerHTML = `<option value="ALL">All Countries</option>` +
      countries.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    select.value = countries.includes(current) ? current : "ALL";
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function render() {
    $$(".tab").forEach((btn) => { const target = btn.dataset.tab \vert{}\vert{} btn.textContent.trim().toLowerCase().replace(/\s+/g, "-"); btn.classList.toggle("active", target === state.tab); });      $$
("[data-panel]").forEach((panel) => {
      panel.classList.toggle("hidden", panel.dataset.panel !== state.tab);
    });

    const grid = $("#grid") \vert{}\vert{} $(".grid");
    const empty = $("#empty") \vert{}\vert{} $(".empty");
    const meta = $("#meta-count");

    let items = [];
    if (state.tab === "events") {
      items = filterItems(state.events, { checkEvent: true });
    } else if (state.tab === "live-tv") {
      items = filterItems(state.channels, { checkCountry: true, checkCategory: true });
    } else if (state.tab === "live-radio") {
      items = filterItems(state.radio);
    } else if (state.tab === "favourites") {
      const all = [...state.channels, ...state.radio, ...state.events];
      items = filterItems(all.filter((x) => state.favourites.has(x.id)));
    }

    if (meta) meta.textContent = `${items.length} items`;

    if (grid) {
      grid.innerHTML = "";
      items.forEach((item) => grid.appendChild(createCard(item)));
    }

    if (empty) {
      empty.classList.toggle("hidden", items.length > 0);
      if (state.tab === "favourites" && items.length === 0) {
        empty.textContent = "No favourites yet. Tap ☆ on any channel to save it here.";
      } else if (state.tab === "events" && items.length === 0) {
        empty.textContent = "No live events right now.";
      } else if (items.length === 0) {
        empty.textContent = "No matching streams found.";
      }
    }

    renderMiniPlayer();
  }

  function bindEvents() {
    $("#menu-btn")?.addEventListener("click", openDrawer);
    $("#drawer-scrim")?.addEventListener("click", closeDrawer);

    $$(".tab").forEach((btn) => { btn.addEventListener("click", () => { const key = btn.dataset.tab \vert{}\vert{} btn.textContent.trim().toLowerCase().replace(/\s+/g, "-"); setTab(key); }); });      $$
("[data-drawer-tab]").forEach((btn) => {
      btn.addEventListener("click", () => setTab(btn.dataset.drawerTab));
    });

    $("#browse-tv-btn")?.addEventListener("click", () => setTab("live-tv"));

    $("#search-input")?.addEventListener("input", (e) => {
      state.search = e.target.value.trim();
      render();
    });

    $("#country-select")?.addEventListener("change", (e) => {
      state.country = e.target.value;
      render();
    });

    $$("[data-category]").forEach((chip) => { chip.addEventListener("click", () => { state.category = chip.dataset.category; $$
("[data-category]").forEach((c) => c.classList.toggle("active", c === chip));
        render();
      });
    });

    $$("[data-event-filter]").forEach((chip) => { chip.addEventListener("click", () => { state.eventFilter = chip.dataset.eventFilter; $$
("[data-event-filter]").forEach((c) => c.classList.toggle("active", c === chip));
        render();
      });
    });

    $$("[data-status-filter]").forEach((chip) => { chip.addEventListener("click", () => { state.statusFilter = chip.dataset.statusFilter; $$
("[data-status-filter]").forEach((c) => c.classList.toggle("active", c === chip));
        render();
      });
    });

    $("#check-status-btn")?.addEventListener("click", () => {
      showToast("Checking stream status...");
      checkAllVisibleStatuses(state.channels);
    });

    $("[data-mini-toggle]")?.
