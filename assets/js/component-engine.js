(function createComponentEngine(global) {
  "use strict";

  const catalog = global.ComponentSimulatorData;
  if (!catalog) {
    throw new Error("ComponentSimulatorData 未加载。");
  }

  const requiredComponentFields = [
    "id", "category", "symbol", "nameZh", "nameEn", "aliases", "summary",
    "purpose", "modelClass", "model", "stage", "keySpecs", "structure", "experiment", "evidence", "modelBoundary"
  ];

  const componentMap = new Map();
  const categoryMap = new Map(catalog.categories.map((category) => [category.id, category]));

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function normalize(value) {
    return String(value ?? "")
      .normalize("NFKC")
      .toLocaleLowerCase("zh-CN")
      .replace(/\s+/g, " ")
      .trim();
  }

  function assertCatalog() {
    if (!Array.isArray(catalog.components) || catalog.components.length === 0) {
      throw new Error("器件目录为空。");
    }

    catalog.components.forEach((component, index) => {
      const missing = requiredComponentFields.filter((field) => component[field] === undefined);
      if (missing.length > 0) {
        throw new Error(`器件 ${index + 1} 缺少字段：${missing.join(", ")}`);
      }
      if (componentMap.has(component.id)) {
        throw new Error(`器件 id 重复：${component.id}`);
      }
      if (!categoryMap.has(component.category)) {
        throw new Error(`器件 ${component.id} 使用了未知分类：${component.category}`);
      }
      if (!Array.isArray(component.keySpecs) || !Array.isArray(component.evidence)) {
        throw new Error(`器件 ${component.id} 的 keySpecs/evidence 必须是数组。`);
      }
      if (!component.model?.id || !Array.isArray(component.model.methods) || component.model.methods.length === 0) {
        throw new Error(`器件 ${component.id} 缺少有效的行为模型描述。`);
      }

      componentMap.set(component.id, component);
      component._searchText = normalize([
        component.nameZh,
        component.nameEn,
        component.symbol,
        component.summary,
        component.purpose,
        ...component.aliases,
        ...component.keySpecs.flatMap((spec) => [spec.name, spec.symbol, spec.meaning]),
        ...component.evidence.flatMap((evidence) => [evidence.title, evidence.note, evidence.sourceLabel || ""])
      ].join(" "));
    });

    return {
      components: catalog.components.length,
      categories: catalog.categories.length,
      version: catalog.version
    };
  }

  const validation = assertCatalog();

  function getComponent(id) {
    return componentMap.get(String(id ?? "")) ?? null;
  }

  function getCategory(id) {
    return categoryMap.get(String(id ?? "")) ?? null;
  }

  function countByCategory(categoryId) {
    if (categoryId === "all") return catalog.components.length;
    return catalog.components.filter((component) => component.category === categoryId).length;
  }

  function filterComponents(options = {}) {
    const query = normalize(options.query);
    const category = options.category || "all";

    return catalog.components.filter((component) => {
      const categoryMatches = category === "all" || component.category === category;
      const queryMatches = !query || component._searchText.includes(query);
      return categoryMatches && queryMatches;
    });
  }

  function evidenceBadge(level, extraClass = "") {
    const meta = catalog.evidenceLevels[level] || catalog.evidenceLevels.pending;
    return `<span class="evidence-badge ${escapeHtml(meta.className)} ${escapeHtml(extraClass)}">${escapeHtml(meta.label)}</span>`;
  }

  function renderComponentCard(component) {
    const category = getCategory(component.category);
    const specLabels = component.keySpecs.slice(0, 3)
      .map((spec) => `<span>${escapeHtml(spec.name)}</span>`)
      .join("");

    return `
      <a class="component-card" href="#component=${encodeURIComponent(component.id)}"
        data-component="${escapeHtml(component.id)}" style="--card-accent:${escapeHtml(component.accent)}">
        <div class="component-card-main">
          <div class="card-topline">
            <span class="device-symbol" aria-hidden="true">${escapeHtml(component.symbol)}</span>
            <span class="status-tag">${escapeHtml(component.stage)}</span>
          </div>
          <h3>${escapeHtml(component.nameZh)}</h3>
          <span class="name-en">${escapeHtml(component.nameEn)}</span>
          <p class="card-summary">${escapeHtml(component.summary)}</p>
          <div class="card-specs" aria-label="关键参数">${specLabels}</div>
        </div>
        <div class="card-footer">
          <span>${escapeHtml(category?.name || component.category)}</span>
          <span class="open-label">查看知识骨架</span>
        </div>
      </a>`;
  }

  function renderCategoryButtons(activeCategory = "all", mobile = false) {
    const buttonClass = mobile ? "mobile-filter-button" : "category-button";
    const items = [
      { id: "all", name: "全部器件", icon: "ALL", count: catalog.components.length },
      ...catalog.categories.map((category) => ({
        ...category,
        count: countByCategory(category.id)
      }))
    ];

    return items.map((item) => {
      const active = item.id === activeCategory ? " active" : "";
      const pressed = item.id === activeCategory ? "true" : "false";
      if (mobile) {
        return `<button class="${buttonClass}${active}" type="button" data-category="${escapeHtml(item.id)}" aria-pressed="${pressed}">${escapeHtml(item.name)} · ${item.count}</button>`;
      }
      return `
        <button class="${buttonClass}${active}" type="button" data-category="${escapeHtml(item.id)}" aria-pressed="${pressed}" title="${escapeHtml(item.name)}">
          <span class="category-icon" aria-hidden="true">${escapeHtml(item.icon)}</span>
          <span>${escapeHtml(item.name)}</span>
          <span class="category-count">${item.count}</span>
        </button>`;
    }).join("");
  }

  function diagramNumber(x, y, number, accent) {
    return `<g><circle cx="${x}" cy="${y}" r="12" fill="#fff" stroke="${accent}" stroke-width="1.5"/><text x="${x}" y="${y + 4}" fill="${accent}" text-anchor="middle" font-size="10" font-weight="800">${number}</text></g>`;
  }

  function diagramShell(component, mechanism, body) {
    const accent = escapeHtml(component.accent);
    const id = escapeHtml(component.id);
    return `
      <svg class="structure-svg component-diagram component-diagram-${id}" viewBox="0 0 620 390" role="img" aria-labelledby="diagram-title-${id} diagram-desc-${id}">
        <title id="diagram-title-${id}">${escapeHtml(component.nameZh)}专属原理图解</title>
        <desc id="diagram-desc-${id}">${escapeHtml(mechanism)}；编号与右侧结构说明一一对应。</desc>
        <defs>
          <marker id="signalArrow-${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 Z" fill="${accent}"/>
          </marker>
          <filter id="shadow-${id}" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#122653" flood-opacity="0.14"/>
          </filter>
        </defs>
        ${body}
        <text x="310" y="326" fill="#71809a" text-anchor="middle" font-size="10">原理示意 · 非尺寸图 · 编号对应右侧说明</text>
        <g class="diagram-live-readout" aria-label="随参数变化的实时结果">
          <rect x="20" y="340" width="580" height="38" rx="11" fill="#0b1d3e" fill-opacity="0.93"/>
          <path d="M213 348 V370 M407 348 V370" stroke="#fff" stroke-opacity="0.14"/>
          <text x="36" y="354" fill="#9eb2d1" font-size="8" data-diagram-primary-label>主要结果</text>
          <text x="36" y="370" fill="#fff" font-family="Consolas, monospace" font-size="12" font-weight="800" data-diagram-primary-value>—</text>
          <text x="230" y="354" fill="#9eb2d1" font-size="8" data-diagram-secondary-label="0">关联参数</text>
          <text x="230" y="370" fill="#fff" font-family="Consolas, monospace" font-size="12" font-weight="800" data-diagram-secondary-value="0">—</text>
          <text x="424" y="354" fill="#9eb2d1" font-size="8" data-diagram-secondary-label="1">关联参数</text>
          <text x="424" y="370" fill="#fff" font-family="Consolas, monospace" font-size="12" font-weight="800" data-diagram-secondary-value="1">—</text>
        </g>
      </svg>`;
  }

  function renderResistorDiagram(component, accent, id) {
    return diagramShell(component, "电流通过电阻材料产生压降与热耗散", `
      <ellipse cx="310" cy="267" rx="205" ry="22" fill="#10234a" fill-opacity="0.08"/>
      <g filter="url(#shadow-${id})">
        <path d="M55 170 H174 M446 170 H565" stroke="#65758e" stroke-width="12" stroke-linecap="round"/>
        <rect data-resistor-body x="163" y="120" width="294" height="100" rx="48" fill="#f6d2af" stroke="${accent}" stroke-width="2"/>
        <rect x="178" y="130" width="264" height="80" rx="38" fill="${accent}" fill-opacity="0.13" stroke="${accent}" stroke-dasharray="5 5"/>
        <path d="M205 170 L230 145 L260 195 L290 145 L320 195 L350 145 L380 195 L412 170" fill="none" stroke="${accent}" stroke-width="7" stroke-linejoin="round"/>
        <rect x="161" y="137" width="24" height="66" rx="8" fill="#9aa8ba"/>
        <rect x="435" y="137" width="24" height="66" rx="8" fill="#9aa8ba"/>
      </g>
      <path class="signal-path" data-resistor-current-path d="M68 244 H548" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="8 7" marker-end="url(#signalArrow-${id})"/>
      <g class="diagram-flow-dots" fill="#2168ed"><circle cx="98" cy="244" r="5"/><circle cx="258" cy="244" r="5"/><circle cx="418" cy="244" r="5"/></g>
      <text x="70" y="232" fill="#53637b" font-size="11" font-weight="700">V = <tspan data-diagram-voltage>5 V</tspan> · I = <tspan data-diagram-current>50 mA</tspan></text>
      <path class="heat-wave" data-resistor-heat d="M265 95 C252 82 274 70 262 56 M310 95 C297 82 319 70 307 56 M355 95 C342 82 364 70 352 56" fill="none" stroke="#d76a35" stroke-width="3" stroke-linecap="round"/>
      <text x="310" y="20" fill="#53637b" text-anchor="middle" font-size="10" font-weight="800" data-resistor-state>连续直流：正常</text>
      <text x="310" y="42" fill="#9a5737" text-anchor="middle" font-size="11" font-weight="700">热耗散 P = <tspan data-diagram-power>250 mW</tspan></text>
      <text x="310" y="176" fill="#4f2f24" text-anchor="middle" font-size="12" font-weight="800">电阻材料</text>
      <text x="310" y="298" fill="#53637b" text-anchor="middle" font-size="10" font-weight="700" data-diagram-profile>Vishay MCT 0603 · Standard P70 0.1 W · Umax 100 V</text>
      ${diagramNumber(310, 205, 1, accent)}${diagramNumber(176, 122, 2, accent)}${diagramNumber(404, 132, 3, accent)}
    `);
  }

  function renderCapacitorDiagram(component, accent, id) {
    return diagramShell(component, "交错电极在介质中建立电场并储存电荷", `
      <g filter="url(#shadow-${id})">
        <rect data-cap-body x="135" y="67" width="350" height="202" rx="18" fill="#eaf4f3" stroke="${accent}" stroke-width="2"/>
        <rect x="135" y="83" width="28" height="170" rx="7" fill="#64758d"/>
        <rect x="457" y="83" width="28" height="170" rx="7" fill="#64758d"/>
        <g stroke="#53667f" stroke-width="12" stroke-linecap="round">
          <path d="M160 105 H370"/><path d="M250 135 H458"/><path d="M160 165 H370"/><path d="M250 195 H458"/><path d="M160 225 H370"/>
        </g>
        <g data-cap-field stroke="${accent}" stroke-width="2" stroke-dasharray="4 4" marker-end="url(#signalArrow-${id})">
          <path d="M282 112 V128"/><path d="M322 142 V158"/><path d="M282 172 V188"/><path d="M322 202 V218"/>
        </g>
        <g data-cap-charges fill="${accent}" font-size="13" font-weight="900">
          <text x="184" y="110">+</text><text x="184" y="170">+</text><text x="184" y="230">+</text>
          <text x="430" y="140">−</text><text x="430" y="200">−</text>
        </g>
      </g>
      <path d="M70 168 H135 M485 168 H550" stroke="#65758e" stroke-width="10" stroke-linecap="round"/>
      <text x="88" y="151" fill="#53637b" font-size="13" font-weight="800">+</text><text x="527" y="151" fill="#53637b" font-size="13" font-weight="800">−</text>
      <text x="310" y="24" fill="#3b6f6d" text-anchor="middle" font-size="11" font-weight="900" data-cap-state>充电与电场储能</text>
      <text x="310" y="43" fill="#53637b" text-anchor="middle" font-size="10" font-weight="800" data-cap-voltage>Vc 3.16 V / 5 V</text>
      <text x="82" y="192" fill="#53637b" font-size="9" font-weight="800" data-cap-current>I 184 µA</text>
      <path data-cap-charge-curve d="M165 288 C220 246 330 243 455 243" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
      <circle data-cap-time-dot cx="223" cy="260" r="5" fill="#2168ed" stroke="#fff" stroke-width="2"/>
      <text x="165" y="307" fill="#53637b" font-size="9" font-weight="800" data-cap-time>t = 1τ</text>
      <text x="455" y="307" fill="#53637b" text-anchor="end" font-size="9" font-weight="800" data-cap-impedance>|Xc| 15.9 Ω @ 1 kHz</text>
      ${diagramNumber(410, 239, 1, accent)}${diagramNumber(353, 105, 2, accent)}${diagramNumber(472, 90, 3, accent)}
    `);
  }

  function renderAdcDiagram(component, accent, id) {
    return diagramShell(component, "模拟输入依次经过采样保持、量化判决和数字编码", `
      <g filter="url(#shadow-${id})">
        <rect x="172" y="55" width="412" height="196" rx="18" fill="#26354c" stroke="#17263d" stroke-width="3"/>
        <g stroke="#728199" stroke-width="7"><path d="M205 55 V34 M245 55 V34 M285 55 V34 M325 55 V34 M365 55 V34 M405 55 V34 M445 55 V34 M485 55 V34 M525 55 V34 M565 55 V34"/><path d="M205 251 V272 M245 251 V272 M285 251 V272 M325 251 V272 M365 251 V272 M405 251 V272 M445 251 V272 M485 251 V272 M525 251 V272 M565 251 V272"/></g>
        <text x="558" y="74" fill="#fff" fill-opacity="0.3" text-anchor="end" font-size="18" font-weight="900">ADC IC</text>
      </g>
      <text x="42" y="66" fill="#53637b" font-size="11" font-weight="700">模拟输入</text>
      <text x="310" y="22" fill="#53637b" text-anchor="middle" font-size="10" font-weight="900" data-adc-state>第一奈奎斯特区内</text>
      <path data-adc-input-wave d="M42 132 C62 76 82 188 102 132 S142 76 162 132" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
      <path data-adc-sample-join d="M42 132 L72 92 L102 132 L132 172 L162 132" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="4 4"/>
      <g data-adc-samples stroke="${accent}" fill="#fff"><circle cx="42" cy="132" r="4"/><circle cx="72" cy="92" r="4"/><circle cx="102" cy="132" r="4"/><circle cx="132" cy="172" r="4"/><circle cx="162" cy="132" r="4"/></g>
      <text x="102" y="216" fill="#53637b" text-anchor="middle" font-size="8" font-weight="800" data-adc-sampling-label>5 Sa/cycle · 80 %FS</text>
      <rect x="185" y="82" width="104" height="138" rx="14" fill="#fff" stroke="${accent}" stroke-width="2"/>
      <text x="237" y="120" fill="#26344d" text-anchor="middle" font-size="12" font-weight="800">采样保持</text>
      <path d="M205 177 H269 M205 156 H253 M205 135 H237" stroke="#8ba1bd" stroke-width="5"/>
      <rect x="315" y="82" width="112" height="138" rx="14" fill="#e8effc" stroke="${accent}" stroke-width="2"/>
      <text x="371" y="112" fill="#26344d" text-anchor="middle" font-size="12" font-weight="800">量化判决</text>
      <path data-adc-quantized d="M335 190 V174 H351 V158 H367 V142 H383 V126 H407" fill="none" stroke="${accent}" stroke-width="4" stroke-linejoin="round"/>
      <rect x="453" y="82" width="116" height="138" rx="14" fill="#fff" stroke="${accent}" stroke-width="2"/>
      <text x="511" y="112" fill="#26344d" text-anchor="middle" font-size="12" font-weight="800">数字编码</text>
      <text x="511" y="158" fill="${accent}" text-anchor="middle" font-family="monospace" font-size="14" font-weight="800" data-adc-code>…11001001</text>
      <text x="511" y="182" fill="#71809a" text-anchor="middle" font-size="9" font-weight="800">量化输出码</text>
      <path class="signal-path" d="M162 151 H181 M289 151 H311 M427 151 H449 M569 151 H598" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="7 6" marker-end="url(#signalArrow-${id})"/>
      <path d="M218 260 H535" stroke="#7b8ca5" stroke-width="2" marker-end="url(#signalArrow-${id})"/><path d="M237 260 V225 M371 260 V225 M511 260 V225" stroke="#7b8ca5" stroke-width="2"/>
      <text x="190" y="294" fill="#53637b" font-size="11" font-weight="700">典型 IC 封装剖视：采样时钟同步三个内部阶段</text>
      ${diagramNumber(205, 88, 1, accent)}${diagramNumber(335, 88, 2, accent)}${diagramNumber(473, 88, 3, accent)}
    `);
  }

  function renderDacDiagram(component, accent, id) {
    return diagramShell(component, "数字码驱动加权转换核心，再经输出保持与重构形成模拟波形", `
      <g filter="url(#shadow-${id})">
        <rect x="28" y="52" width="560" height="222" rx="18" fill="#26354c" stroke="#17263d" stroke-width="3"/>
        <g stroke="#728199" stroke-width="7"><path d="M62 52 V31 M104 52 V31 M146 52 V31 M188 52 V31 M230 52 V31 M272 52 V31 M314 52 V31 M356 52 V31 M398 52 V31 M440 52 V31 M482 52 V31 M524 52 V31 M566 52 V31"/><path d="M62 274 V295 M104 274 V295 M146 274 V295 M188 274 V295 M230 274 V295 M272 274 V295 M314 274 V295 M356 274 V295 M398 274 V295 M440 274 V295 M482 274 V295 M524 274 V295 M566 274 V295"/></g>
        <text x="562" y="74" fill="#fff" fill-opacity="0.3" text-anchor="end" font-size="18" font-weight="900">DAC IC</text>
      </g>
      <rect x="42" y="78" width="116" height="174" rx="14" fill="#fff" stroke="${accent}" stroke-width="2"/>
      <text x="100" y="108" fill="#26344d" text-anchor="middle" font-size="12" font-weight="800">数字码字</text>
      <text x="100" y="151" fill="${accent}" text-anchor="middle" font-family="monospace" font-size="13" font-weight="800" data-dac-code>…1011011011</text>
      <path d="M62 178 H138 M62 200 H122 M62 222 H106" stroke="#9aabc0" stroke-width="5"/>
      <rect x="188" y="78" width="160" height="174" rx="14" fill="#e8eff8" stroke="${accent}" stroke-width="2"/>
      <text x="268" y="108" fill="#26344d" text-anchor="middle" font-size="12" font-weight="800">加权转换核心</text>
      <g stroke="${accent}" stroke-width="3"><path d="M215 140 H285"/><path d="M215 170 H285"/><path d="M215 200 H285"/><path d="M245 126 V214"/></g>
      <g fill="#fff" stroke="${accent}" stroke-width="2"><circle cx="300" cy="140" r="10"/><circle cx="300" cy="170" r="10"/><circle cx="300" cy="200" r="10"/></g>
      <path d="M310 140 L330 170 L310 170 M310 200 L330 170" fill="none" stroke="${accent}" stroke-width="3"/>
      <rect x="380" y="78" width="190" height="174" rx="14" fill="#fff" stroke="${accent}" stroke-width="2"/>
      <text x="475" y="101" fill="#26344d" text-anchor="middle" font-size="12" font-weight="800">保持与重构</text>
      <text x="475" y="119" fill="#53637b" text-anchor="middle" font-size="9" font-weight="900" data-dac-state>ZOH → LPF 30 MHz</text>
      <path data-dac-zoh d="M400 196 V178 H425 V158 H450 V183 H475 V135 H500 V153 H525" fill="none" stroke="#8ba1bd" stroke-width="3" stroke-linejoin="round"/>
      <path data-dac-output-wave d="M400 170 C418 130 436 210 454 170 S490 130 508 170 S526 210 545 170" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="475" y="228" fill="#53637b" text-anchor="middle" font-size="8" font-weight="800" data-dac-output-label>OUT 0.72 Vpk · sinc −0.14 dB</text>
      <text x="268" y="238" fill="#53637b" text-anchor="middle" font-size="8" font-weight="800" data-dac-sample-label>10 Sa/cycle</text>
      <path class="signal-path" d="M158 165 H184 M348 165 H376 M570 165 H600" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="7 6" marker-end="url(#signalArrow-${id})"/>
      <text x="309" y="312" fill="#53637b" text-anchor="middle" font-size="11">典型 IC 封装剖视：码值 → 加权电流/电压 → 模拟输出</text>
      ${diagramNumber(58, 88, 1, accent)}${diagramNumber(204, 88, 2, accent)}${diagramNumber(396, 88, 3, accent)}
    `);
  }

  function renderAmplifierDiagram(component, accent, id) {
    return diagramShell(component, "输入匹配把信号送入有源增益级，直流电源提供输出所需能量", `
      <g filter="url(#shadow-${id})">
        <rect x="112" y="67" width="432" height="205" rx="20" fill="#f8fafc" stroke="#6f7f95" stroke-width="3"/>
        <g stroke="#728199" stroke-width="7"><path d="M148 67 V43 M198 67 V43 M248 67 V43 M298 67 V43 M348 67 V43 M398 67 V43 M448 67 V43 M498 67 V43"/><path d="M148 272 V296 M198 272 V296 M248 272 V296 M298 272 V296 M348 272 V296 M398 272 V296 M448 272 V296 M498 272 V296"/></g>
        <text x="520" y="91" fill="#71809a" text-anchor="end" font-size="12" font-weight="900">RF / ANALOG AMP</text>
      </g>
      <g class="amp-input-visual">
        <path data-amp-input-wave d="M35 172 C48 152 61 192 74 172 S100 152 113 172" fill="none" stroke="${accent}" stroke-width="3"/>
        <text x="74" y="132" fill="#53637b" text-anchor="middle" font-size="9" font-weight="800" data-amp-input-label>IN 100 mV</text>
      </g>
      <rect x="125" y="112" width="104" height="116" rx="14" fill="#fff" stroke="${accent}" stroke-width="2"/>
      <text x="177" y="150" fill="#26344d" text-anchor="middle" font-size="12" font-weight="800">输入匹配</text><text x="177" y="178" fill="#71809a" text-anchor="middle" font-size="11">ZIN</text>
      <polygon points="270,88 270,252 438,170" fill="${accent}" fill-opacity="0.17" stroke="${accent}" stroke-width="3"/>
      <text x="330" y="162" fill="#26344d" text-anchor="middle" font-size="14" font-weight="800">有源增益级</text><text x="330" y="185" fill="${accent}" text-anchor="middle" font-size="12" font-weight="800" data-amp-gain-label>G = 10×</text>
      <path d="M337 48 V101" stroke="#9a5c28" stroke-width="4" marker-end="url(#signalArrow-${id})"/><text x="337" y="35" fill="#9a5c28" text-anchor="middle" font-size="11" font-weight="800">直流偏置 / VCC</text>
      <rect x="445" y="112" width="90" height="116" rx="14" fill="#fff" stroke="${accent}" stroke-width="2"/>
      <text x="490" y="150" fill="#26344d" text-anchor="middle" font-size="12" font-weight="800">输出匹配</text><text x="490" y="178" fill="#71809a" text-anchor="middle" font-size="11">ZOUT</text>
      <g class="amp-output-visual">
        <path data-amp-limit-guide d="M543 124 H609 M543 220 H609" fill="none" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="4 4" opacity="0"/>
        <path data-amp-output-wave d="M543 172 C554 142 565 202 576 172 S598 142 609 172" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="576" y="108" fill="#53637b" text-anchor="middle" font-size="9" font-weight="800" data-amp-output-state>线性输出</text>
        <text x="576" y="242" fill="#53637b" text-anchor="middle" font-size="9" font-weight="800" data-amp-output-label>OUT 1 V</text>
      </g>
      <path class="signal-path" d="M112 172 H121 M229 172 H264 M438 172 H441 M535 172 H541" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="7 6" marker-end="url(#signalArrow-${id})"/>
      <text x="310" y="315" fill="#53637b" text-anchor="middle" font-size="11">典型器件封装剖视：小信号控制电源能量，输出受带宽与线性范围限制</text>
      ${diagramNumber(139, 122, 1, accent)}${diagramNumber(286, 108, 2, accent)}${diagramNumber(459, 122, 3, accent)}
    `);
  }

  function renderWaveguideDividerDiagram(component, accent, id) {
    return diagramShell(component, "公共波导中的电磁功率在分支结处分配到两个输出端口", `
      <g filter="url(#shadow-${id})">
        <path d="M65 170 H285" stroke="#95a4b8" stroke-width="78" stroke-linecap="square"/>
        <path d="M280 170 L515 82 M280 170 L515 258" stroke="#95a4b8" stroke-width="70" stroke-linecap="square" stroke-linejoin="round"/>
        <path d="M65 170 H285" stroke="#dfe6ef" stroke-width="54"/>
        <path d="M280 170 L515 82 M280 170 L515 258" stroke="#dfe6ef" stroke-width="46" stroke-linejoin="round"/>
      </g>
      <g fill="none" stroke="${accent}" stroke-width="4" stroke-dasharray="8 7" marker-end="url(#signalArrow-${id})">
        <path class="signal-path" data-waveguide-input d="M45 170 H270"/><path class="signal-path" data-waveguide-port2 d="M292 159 L523 73"/><path class="signal-path" data-waveguide-port3 d="M292 181 L523 267"/>
      </g>
      <path data-waveguide-reflection d="M240 198 H78" fill="none" stroke="#dc2626" stroke-width="4" stroke-dasharray="7 6" marker-end="url(#signalArrow-${id})" opacity="0"/>
      <g fill="#26344d" font-size="11" font-weight="800"><text x="45" y="120" data-waveguide-input-label>端口 1 · 20 dBm @ 90 GHz</text><text x="505" y="40" data-waveguide-port2-label>端口 2 · 16.5 dBm · 50%</text><text x="505" y="306" data-waveguide-port3-label>端口 3 · 16.5 dBm · 50%</text></g>
      <circle cx="282" cy="170" r="34" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2"/>
      <text x="282" y="174" fill="${accent}" text-anchor="middle" font-size="11" font-weight="800">分支结</text>
      <text x="310" y="26" fill="#53637b" text-anchor="middle" font-size="11" font-weight="900" data-waveguide-state>频段内功率分配</text>
      ${diagramNumber(82, 190, 1, accent)}${diagramNumber(282, 214, 2, accent)}${diagramNumber(512, 111, 3, accent)}
    `);
  }

  function renderBalunDiagram(component, accent, id) {
    return diagramShell(component, "单端不平衡信号被转换为幅度相近、相位相反的平衡输出", `
      <text x="40" y="72" fill="#53637b" font-size="11" font-weight="800">不平衡端 / COAX</text>
      <path d="M42 160 H160" stroke="#65758e" stroke-width="16" stroke-linecap="round"/><path d="M42 160 H168" stroke="#fff" stroke-width="8"/><path d="M42 160 H168" stroke="${accent}" stroke-width="3"/>
      <path data-balun-input-wave d="M42 160 C58 136 74 184 90 160 S122 136 138 160 S154 184 168 160" fill="none" stroke="${accent}" stroke-width="3"/>
      <rect x="195" y="65" width="205" height="210" rx="22" fill="#eef2f7" stroke="#7c8da4" stroke-width="2" filter="url(#shadow-${id})"/>
      <g fill="none" stroke="${accent}" stroke-width="5"><path d="M222 116 C242 92 262 140 282 116 S322 92 342 116"/><path d="M222 205 C242 181 262 229 282 205 S322 181 342 205"/></g>
      <path d="M292 128 V193" stroke="#7c8da4" stroke-width="12"/>
      <path d="M168 160 H222 M342 116 H445 M342 205 H445" fill="none" stroke="${accent}" stroke-width="3"/>
      <g fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="7 6" marker-end="url(#signalArrow-${id})"><path class="signal-path" d="M58 190 H184"/><path class="signal-path" d="M400 116 H558"/><path class="signal-path" d="M400 205 H558"/></g>
      <text x="310" y="28" fill="#53637b" text-anchor="middle" font-size="11" font-weight="900" data-balun-state>平衡差分输出</text>
      <text x="470" y="88" fill="#26344d" font-size="10" font-weight="800" data-balun-plus-label>+ 0.46 Vpp / 0°</text><text x="470" y="247" fill="#26344d" font-size="10" font-weight="800" data-balun-minus-label>− 0.46 Vpp / 181°</text>
      <path data-balun-plus-wave d="M465 120 C480 90 495 150 510 120 S540 90 555 120" fill="none" stroke="${accent}" stroke-width="3"/><path data-balun-minus-wave d="M465 205 C480 235 495 175 510 205 S540 235 555 205" fill="none" stroke="${accent}" stroke-width="3"/>
      <path data-balun-common-wave d="M465 162 C480 154 495 170 510 162 S540 154 555 162" fill="none" stroke="#dc2626" stroke-width="2" stroke-dasharray="4 4" opacity="0.08"/>
      <text x="510" y="181" fill="#53637b" text-anchor="middle" font-size="8" font-weight="800" data-balun-common-label>共模残余 0 Vpp</text>
      <text x="298" y="298" fill="#53637b" text-anchor="middle" font-size="11">两路差分输出的幅度和相位直接决定共模残余</text>
      ${diagramNumber(74, 140, 1, accent)}${diagramNumber(218, 82, 2, accent)}${diagramNumber(438, 160, 3, accent)}
    `);
  }

  function renderCrystalDiagram(component, accent, id) {
    return diagramShell(component, "石英晶片利用压电效应在电信号与机械谐振之间交换能量", `
      <g filter="url(#shadow-${id})">
        <path d="M165 70 Q310 30 455 70 V250 Q310 292 165 250 Z" fill="#f1f4f8" stroke="#73839a" stroke-width="3"/>
        <rect x="205" y="94" width="28" height="132" rx="7" fill="#9aa8ba"/>
        <rect x="387" y="94" width="28" height="132" rx="7" fill="#9aa8ba"/>
        <rect x="250" y="82" width="120" height="156" rx="56" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-width="3"/>
        <path data-crystal-resonance-wave d="M270 160 C285 123 300 197 315 160 S345 123 360 160" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
      </g>
      <path d="M80 160 H205" stroke="#65758e" stroke-width="7" stroke-linecap="round"/>
      <path data-crystal-output-wave d="M415 160 C435 134 455 186 475 160 S515 134 535 160" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
      <path d="M310 70 V42" stroke="${accent}" stroke-width="2" marker-end="url(#signalArrow-${id})"/><path d="M310 250 V278" stroke="${accent}" stroke-width="2" marker-end="url(#signalArrow-${id})"/>
      <text x="310" y="20" fill="#53637b" text-anchor="middle" font-size="11" font-weight="900" data-crystal-state>稳定振荡示意</text>
      <text x="310" y="39" fill="#53637b" text-anchor="middle" font-size="9" font-weight="800" data-crystal-margin>|Rneg|/ESR = 10×</text>
      <text x="482" y="114" fill="#53637b" text-anchor="middle" font-size="9" font-weight="800" data-crystal-frequency>25.000000 MHz · +0 ppm</text>
      <text x="310" y="298" fill="#53637b" text-anchor="middle" font-size="10" font-weight="800" data-crystal-bandwidth>f₀/Q = 500 Hz</text>
      <path class="signal-path" d="M92 198 C130 275 470 275 528 198" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="8 7" marker-end="url(#signalArrow-${id})"/>
      <text x="310" y="267" fill="${accent}" text-anchor="middle" font-size="10">电路反馈与负阻克服晶体 ESR</text>
      <text x="310" y="160" fill="#26344d" text-anchor="middle" font-size="12" font-weight="800">石英晶片</text>
      ${diagramNumber(310, 102, 1, accent)}${diagramNumber(219, 108, 2, accent)}${diagramNumber(433, 77, 3, accent)}
    `);
  }

  function renderStructureSvg(component) {
    const accent = escapeHtml(component.accent);
    const id = escapeHtml(component.id);
    const renderers = {
      resistor: renderResistorDiagram,
      capacitor: renderCapacitorDiagram,
      adc: renderAdcDiagram,
      dac: renderDacDiagram,
      amplifier: renderAmplifierDiagram,
      "waveguide-divider": renderWaveguideDividerDiagram,
      balun: renderBalunDiagram,
      crystal: renderCrystalDiagram
    };
    const renderer = renderers[component.id];
    if (!renderer) {
      throw new Error(`器件 ${component.id} 缺少专属结构图渲染器。`);
    }
    return renderer(component, accent, id);
  }

  function renderHotspots(component) {
    return component.structure.hotspots.map((hotspot, index) => `
      <li>
        <span class="hotspot-index">${index + 1}</span>
        <div><strong>${escapeHtml(hotspot.name)}</strong><small>${escapeHtml(hotspot.note)}</small></div>
      </li>`).join("");
  }

  function renderSpecRows(component) {
    return component.keySpecs.map((spec) => `
      <tr>
        <th scope="row">${escapeHtml(spec.name)}<span class="spec-symbol">${escapeHtml(spec.symbol)}</span></th>
        <td>${escapeHtml(spec.meaning)}</td>
      </tr>`).join("");
  }

  function renderEvidenceRows(component) {
    return component.evidence.map((evidence) => `
      <div class="evidence-row">
        <div><strong>${escapeHtml(evidence.title)}</strong><p>${escapeHtml(evidence.note)}</p>${evidence.sourceUrl ? `<a class="evidence-source" href="${escapeHtml(evidence.sourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(evidence.sourceLabel || "查看来源")} ↗</a>` : ""}</div>
        ${evidenceBadge(evidence.level)}
      </div>`).join("");
  }

  function renderDetail(component) {
    const category = getCategory(component.category);
    const quickSpecs = component.keySpecs.slice(0, 3)
      .map((item) => `
        <div>
          <dt>${escapeHtml(item.name)}</dt>
          <dd>${escapeHtml(item.symbol)}</dd>
        </div>
      `).join("");
    const experimentMarkup = global.ComponentExperiments?.render(component) || "";

    return `
      <article class="component-detail">
        <header class="detail-hero" data-symbol="${escapeHtml(component.symbol)}" style="--detail-accent:${escapeHtml(component.accent)}">
          <div class="detail-hero-main">
            <div class="detail-heading-row">
              <h1>${escapeHtml(component.nameZh)}</h1>
              <div class="detail-meta">
                <span class="category-chip">${escapeHtml(category?.name || component.category)}</span>
                ${evidenceBadge("general")}
                ${evidenceBadge("pending")}
              </div>
            </div>
            <div class="detail-name-en">${escapeHtml(component.nameEn)} · ${escapeHtml(component.aliases.join(" / "))}</div>
            <p class="detail-summary">${escapeHtml(component.purpose)}</p>
          </div>
          <div class="detail-hero-side">
            <dl class="detail-quick-specs" aria-label="关键参数速览">${quickSpecs}</dl>
            <div class="detail-actions">
              <button id="backToLibrary" class="detail-action" type="button">← 返回器件库</button>
              <button id="copyRoute" class="detail-action" type="button" data-route="ComponentSimulator.html#component=${escapeHtml(component.id)}">复制页面定位</button>
            </div>
          </div>
        </header>

        <div class="detail-grid">
          <section class="detail-section structure-section" aria-labelledby="structureTitle">
            <div class="detail-section-header">
              <div><h2 id="structureTitle">典型外形、内部结构与交互</h2><p>拖动参数直接改变图中信号；示意不代表具体型号尺寸、封装与内部版图。</p></div>
              <span class="section-status">${escapeHtml(component.modelClass)}</span>
            </div>
            <div class="structure-layout">
              <div class="structure-canvas structure-canvas-${escapeHtml(component.id)}">
                ${renderStructureSvg(component)}
                ${experimentMarkup}
              </div>
              <ol class="hotspot-list">${renderHotspots(component)}</ol>
            </div>
          </section>

          <section class="detail-section specs-section" aria-labelledby="specTitle">
            <div class="detail-section-header">
              <div><h2 id="specTitle">关键参数</h2><p>解释“参数是什么”，暂不填入未经核验的型号数值。</p></div>
              <span class="section-status">${component.keySpecs.length} 项</span>
            </div>
            <table class="spec-table"><tbody>${renderSpecRows(component)}</tbody></table>
          </section>

          <section class="detail-section evidence-section" aria-labelledby="evidenceTitle">
            <div class="detail-section-header">
              <div><h2 id="evidenceTitle">证据与模型边界</h2><p>页面把原理、厂商数据、推导和待验证项分开显示。</p></div>
              <span class="section-status">不外推实测能力</span>
            </div>
            <div class="evidence-content">
              ${renderEvidenceRows(component)}
              <p class="boundary-note"><strong>当前模型边界：</strong>${escapeHtml(component.modelBoundary)}</p>
            </div>
          </section>
        </div>
      </article>`;
  }

  global.ComponentEngine = Object.freeze({
    catalog,
    validation,
    getComponent,
    getCategory,
    countByCategory,
    filterComponents,
    renderComponentCard,
    renderCategoryButtons,
    renderDetail,
    evidenceBadge,
    normalize
  });
})(window);
