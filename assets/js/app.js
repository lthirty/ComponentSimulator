(function startComponentSimulator(global, document) {
  "use strict";

  const engine = global.ComponentEngine;
  if (!engine) {
    throw new Error("ComponentEngine 未加载。");
  }

  const elements = {
    body: document.body,
    main: document.getElementById("appMain"),
    homeView: document.getElementById("homeView"),
    detailView: document.getElementById("detailView"),
    detailRoot: document.getElementById("detailRoot"),
    breadcrumbCategory: document.getElementById("breadcrumbCategory"),
    breadcrumbCurrent: document.getElementById("breadcrumbCurrent"),
    categoryNav: document.getElementById("categoryNav"),
    mobileFilters: document.getElementById("mobileFilters"),
    componentGrid: document.getElementById("componentGrid"),
    catalogSummary: document.getElementById("catalogSummary"),
    catalogVersion: document.getElementById("catalogVersion"),
    headerVersion: document.getElementById("headerVersion"),
    headerVersionFull: document.getElementById("headerVersionFull"),
    headerVersionShort: document.getElementById("headerVersionShort"),
    componentCount: document.getElementById("componentCount"),
    emptyState: document.getElementById("emptyState"),
    clearFilters: document.getElementById("clearFilters"),
    globalSearch: document.getElementById("globalSearch"),
    performanceToggle: document.getElementById("performanceToggle"),
    motionToggle: document.getElementById("motionToggle"),
    sidebarToggle: document.getElementById("sidebarToggle"),
    toast: document.getElementById("toast")
  };

  const state = {
    category: "all",
    query: "",
    route: "home",
    performance: "standard",
    reduceMotion: false,
    sidebarCollapsed: false
  };

  let toastTimer = 0;

  function safeStorageGet(key) {
    try {
      return global.localStorage.getItem(key);
    } catch (_error) {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      global.localStorage.setItem(key, value);
    } catch (_error) {
      // file:// 或受限浏览器可能禁用存储；不影响当前会话功能。
    }
  }

  function showToast(message) {
    global.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.hidden = false;
    toastTimer = global.setTimeout(() => {
      elements.toast.hidden = true;
    }, 2600);
  }

  function applySidebarState(collapsed, persist) {
    state.sidebarCollapsed = Boolean(collapsed);
    elements.body.dataset.sidebar = state.sidebarCollapsed ? "collapsed" : "expanded";
    elements.sidebarToggle.setAttribute("aria-expanded", String(!state.sidebarCollapsed));
    const label = state.sidebarCollapsed ? "展开器件导航" : "收起器件导航";
    elements.sidebarToggle.setAttribute("aria-label", label);
    elements.sidebarToggle.title = label;
    if (persist) safeStorageSet("component-simulator-sidebar", state.sidebarCollapsed ? "1" : "0");
  }

  function updateCategoryControls() {
    elements.categoryNav.innerHTML = engine.renderCategoryButtons(state.category, false);
    elements.mobileFilters.innerHTML = engine.renderCategoryButtons(state.category, true);
  }

  function renderCatalog() {
    const components = engine.filterComponents({
      query: state.query,
      category: state.category
    });

    elements.componentGrid.innerHTML = components.map(engine.renderComponentCard).join("");
    elements.componentGrid.hidden = components.length === 0;
    elements.emptyState.hidden = components.length !== 0;

    const category = state.category === "all" ? null : engine.getCategory(state.category);
    const categoryText = category ? `“${category.name}”中` : "";
    const queryText = state.query ? `，匹配“${state.query}”` : "";
    elements.catalogSummary.textContent = `${categoryText}显示 ${components.length} 类器件${queryText}`;
    updateCategoryControls();
  }

  function scrollToCatalog() {
    const catalogSection = document.getElementById("catalogSection");
    if (catalogSection) {
      global.requestAnimationFrame(() => catalogSection.scrollIntoView({ block: "start" }));
    }
  }

  function renderHome(scrollCatalog = false) {
    state.route = "home";
    elements.homeView.hidden = false;
    elements.detailView.hidden = true;
    document.title = "ComponentSimulator · 器件交互学习工具";
    renderCatalog();

    if (scrollCatalog) scrollToCatalog();
  }

  function renderDetail(componentId) {
    const component = engine.getComponent(componentId);
    if (!component) {
      showToast("未找到该器件，已返回器件库。");
      renderHome(false);
      return;
    }

    state.route = component.id;
    const category = engine.getCategory(component.category);
    elements.homeView.hidden = true;
    elements.detailView.hidden = false;
    elements.breadcrumbCategory.textContent = category?.name || component.category;
    elements.breadcrumbCurrent.textContent = component.nameZh;
    elements.detailRoot.innerHTML = engine.renderDetail(component);
    global.ComponentExperiments?.mount(elements.detailRoot, component);
    document.title = `${component.nameZh} · ComponentSimulator`;
    global.scrollTo({ top: 0, behavior: state.reduceMotion ? "auto" : "smooth" });
  }

  function parseHash() {
    const hash = global.location.hash.replace(/^#/, "");
    if (hash.startsWith("component=")) {
      return { type: "component", id: decodeURIComponent(hash.slice("component=".length)) };
    }
    if (hash === "catalogSection") {
      return { type: "home", scrollCatalog: true };
    }
    return { type: "home", scrollCatalog: false };
  }

  function routeFromHash() {
    const route = parseHash();
    if (route.type === "component") {
      renderDetail(route.id);
    } else {
      renderHome(route.scrollCatalog);
    }
  }

  function setCategory(categoryId) {
    state.category = categoryId;
    if (state.route !== "home") {
      global.location.hash = "catalogSection";
      return;
    }
    renderCatalog();
    scrollToCatalog();
  }

  function clearFilters() {
    state.category = "all";
    state.query = "";
    elements.globalSearch.value = "";
    renderCatalog();
    elements.globalSearch.focus();
  }

  function applyPerformanceMode(mode, announce = false) {
    state.performance = mode === "low" ? "low" : "standard";
    const isLow = state.performance === "low";
    elements.body.dataset.performance = state.performance;
    elements.performanceToggle.setAttribute("aria-pressed", String(isLow));
    elements.performanceToggle.querySelector("span:last-child").textContent = isLow ? "低性能模式" : "标准模式";
    elements.performanceToggle.title = isLow ? "切换到标准模式" : "切换到低性能模式";
    safeStorageSet("component-simulator-performance", state.performance);
    if (announce) showToast(isLow ? "已启用低性能模式：减少动画与装饰效果。" : "已恢复标准显示模式。");
  }

  function applyMotionPreference(reduceMotion, announce = false) {
    state.reduceMotion = Boolean(reduceMotion);
    elements.body.classList.toggle("force-reduced-motion", state.reduceMotion);
    elements.motionToggle.setAttribute("aria-pressed", String(state.reduceMotion));
    elements.motionToggle.title = state.reduceMotion ? "恢复动画" : "减少动画";
    elements.motionToggle.querySelector(".sr-only").textContent = state.reduceMotion ? "恢复动画" : "减少动画";
    safeStorageSet("component-simulator-reduce-motion", state.reduceMotion ? "1" : "0");
    if (announce) showToast(state.reduceMotion ? "已暂停装饰动画。" : "已恢复装饰动画。");
  }

  async function copyRoute(route) {
    let copied = false;
    try {
      if (global.navigator.clipboard && global.isSecureContext) {
        await global.navigator.clipboard.writeText(route);
        copied = true;
      }
    } catch (_error) {
      copied = false;
    }

    if (!copied) {
      const helper = document.createElement("textarea");
      helper.value = route;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      try {
        copied = document.execCommand("copy");
      } catch (_error) {
        copied = false;
      }
      helper.remove();
    }

    showToast(copied ? `已复制：${route}` : `页面定位：${route}`);
  }

  function handleCategoryClick(event) {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    setCategory(button.dataset.category);
  }

  function bindEvents() {
    elements.categoryNav.addEventListener("click", handleCategoryClick);
    elements.mobileFilters.addEventListener("click", handleCategoryClick);
    elements.clearFilters.addEventListener("click", clearFilters);

    elements.globalSearch.addEventListener("input", (event) => {
      state.query = event.target.value.trim();
      if (state.query && state.category !== "all") {
        state.category = "all";
      }
      if (state.route !== "home") {
        renderHome(true);
      } else {
        renderCatalog();
      }
    });

    elements.performanceToggle.addEventListener("click", () => {
      applyPerformanceMode(state.performance === "low" ? "standard" : "low", true);
    });

    elements.motionToggle.addEventListener("click", () => {
      applyMotionPreference(!state.reduceMotion, true);
    });

    elements.sidebarToggle.addEventListener("click", () => {
      applySidebarState(!state.sidebarCollapsed, true);
    });

    elements.detailRoot.addEventListener("click", (event) => {
      const backButton = event.target.closest("#backToLibrary");
      if (backButton) {
        global.location.hash = "catalogSection";
        return;
      }
      const copyButton = event.target.closest("#copyRoute");
      if (copyButton) {
        copyRoute(copyButton.dataset.route);
      }
    });

    global.addEventListener("hashchange", routeFromHash);

    document.addEventListener("keydown", (event) => {
      const target = event.target;
      const isTyping = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target.isContentEditable;
      if (event.key === "/" && !isTyping) {
        event.preventDefault();
        elements.globalSearch.focus();
      }
      if (event.key === "Escape") {
        if (state.query) {
          clearFilters();
        } else if (state.route !== "home") {
          global.location.hash = "catalogSection";
        }
      }
    });
  }

  function initialize() {
    const fullVersion = engine.catalog.version;
    const compactMatch = fullVersion.match(/^P(\d+)-\d{8}\.(\d+)$/);
    const compactVersion = compactMatch ? `P${compactMatch[1]}.${compactMatch[2]}` : fullVersion;
    elements.catalogVersion.textContent = fullVersion;
    elements.headerVersionFull.textContent = fullVersion;
    elements.headerVersionShort.textContent = compactVersion;
    elements.headerVersion.title = `当前页面版本：${fullVersion}`;
    elements.componentCount.textContent = String(engine.validation.components);
    applySidebarState(safeStorageGet("component-simulator-sidebar") === "1", false);
    applyPerformanceMode(safeStorageGet("component-simulator-performance") || "standard", false);
    const storedMotion = safeStorageGet("component-simulator-reduce-motion");
    const systemReducedMotion = global.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    applyMotionPreference(storedMotion === null ? systemReducedMotion : storedMotion === "1", false);
    renderCatalog();
    bindEvents();
    routeFromHash();
    document.documentElement.dataset.appReady = "true";
  }

  initialize();
})(window, document);
