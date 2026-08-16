(function createComponentExperiments(global) {
  "use strict";

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const dbToRatio = (db) => 10 ** (db / 20);
  const dbmFromMw = (mw) => mw > 0 ? 10 * Math.log10(mw) : -Infinity;

  function number(value, digits = 2) {
    if (!Number.isFinite(value)) return "—";
    const magnitude = Math.abs(value);
    const decimals = magnitude >= 100 ? 0 : magnitude >= 10 ? 1 : digits;
    return value.toLocaleString("zh-CN", { maximumFractionDigits: decimals });
  }

  function engineering(value, scales) {
    const absolute = Math.abs(value);
    const scale = scales.find((item) => absolute >= item.threshold) || scales[scales.length - 1];
    return [number(value / scale.factor, scale.digits ?? 3), scale.unit];
  }

  function currentReading(valueA) {
    return engineering(valueA, [
      { threshold: 1, factor: 1, unit: "A" },
      { threshold: 1e-3, factor: 1e-3, unit: "mA" },
      { threshold: 1e-6, factor: 1e-6, unit: "µA" },
      { threshold: 0, factor: 1e-9, unit: "nA" }
    ]);
  }

  function powerReading(valueW) {
    return engineering(valueW, [
      { threshold: 1, factor: 1, unit: "W" },
      { threshold: 1e-3, factor: 1e-3, unit: "mW" },
      { threshold: 1e-6, factor: 1e-6, unit: "µW" },
      { threshold: 0, factor: 1e-9, unit: "nW" }
    ]);
  }

  function resistanceReading(valueOhm) {
    return engineering(valueOhm, [
      { threshold: 1e6, factor: 1e6, unit: "MΩ" },
      { threshold: 1e3, factor: 1e3, unit: "kΩ" },
      { threshold: 0, factor: 1, unit: "Ω" }
    ]);
  }

  const resistorProfiles = {
    mcs0402: { label: "Vishay MCS 0402", size: "0402", p70: 0.063, maxVoltage: 75, minOhm: 100, maxOhm: 221000, thermalResistance: 90 },
    mct0603: { label: "Vishay MCT 0603", size: "0603", p70: 0.100, maxVoltage: 100, minOhm: 39, maxOhm: 511000, thermalResistance: 63 },
    mcu0805: { label: "Vishay MCU 0805", size: "0805", p70: 0.125, maxVoltage: 150, minOhm: 39, maxOhm: 1500000, thermalResistance: 38 },
    mca1206: { label: "Vishay MCA 1206", size: "1206", p70: 0.250, maxVoltage: 200, minOhm: 39, maxOhm: 2000000, thermalResistance: 32 }
  };

  const configs = {
    resistor: {
      controls: [
        { key: "profile", label: "厂商档案", type: "select", value: "mct0603", options: Object.entries(resistorProfiles).map(([value, profile]) => ({ value, label: `${profile.size} · Std ${profile.p70} W` })) },
        { key: "voltage", label: "两端电压", unit: "V", min: 0, max: 200, step: 1, value: 5 },
        { key: "resistanceLog", label: "标称阻值", unit: "", min: 1.6, max: 6.3, step: 0.05, value: 2, format: (value) => resistanceReading(10 ** value).join(" ") },
        { key: "ambient", label: "环境温度", unit: "°C", min: -55, max: 125, step: 1, value: 25 }
      ],
      calculate(v) {
        const profile = resistorProfiles[v.profile];
        const resistance = 10 ** v.resistanceLog;
        const currentA = v.voltage / resistance;
        const powerW = v.voltage * currentA;
        const allowedPower = v.ambient <= 70
          ? profile.p70
          : profile.p70 * clamp((125 - v.ambient) / (125 - 70), 0, 1);
        const powerUtilization = allowedPower > 0 ? powerW / allowedPower * 100 : Infinity;
        const voltageUtilization = v.voltage / profile.maxVoltage * 100;
        const tcrDriftPercent = 25 * Math.abs(v.ambient - 20) / 10000;
        const currentDisplay = currentReading(currentA);
        const powerDisplay = powerReading(powerW);
        const allowedPowerDisplay = powerReading(allowedPower);
        const warnings = [];
        if (resistance < profile.minOhm || resistance > profile.maxOhm) warnings.push("阻值超出该系列数据手册范围");
        if (v.ambient >= 125) warnings.push("达到允许膜层温度边界，连续允许功耗降为 0");
        if (powerUtilization > 100) warnings.push("超过环境温度降额后的连续功耗");
        if (voltageUtilization > 100) warnings.push("超过数据手册最大连续工作电压");
        return {
          primary: ["电流 I", currentDisplay[0], currentDisplay[1]],
          secondary: [
            ["实际功耗", powerDisplay[0], powerDisplay[1]],
            ["降额后允许功耗", allowedPowerDisplay[0], allowedPowerDisplay[1]],
            ["功率利用率", number(powerUtilization), "%"],
            ["电压利用率", number(voltageUtilization), "%"],
            ["±25 ppm/K 温漂上界（相对 20 °C）", `±${number(tcrDriftPercent, 4)}`, "%"],
            ["器件内部热阻（非环境热阻）", number(profile.thermalResistance), "K/W"]
          ],
          status: warnings.length > 0
            ? `${profile.label}：${warnings.join("；")}。`
            : `${profile.label} Standard operation：连续直流简化检查通过；PCB、焊接和环境散热仍需按实物确认。`,
          progress: clamp(Math.max(powerUtilization, voltageUtilization) / 100, 0, 1),
          currentA,
          powerW,
          powerDisplay,
          resistance,
          profile
        };
      }
    },
    capacitor: {
      controls: [
        { key: "resistance", label: "串联电阻", unit: "kΩ", min: 1, max: 100, step: 1, value: 10 },
        { key: "capacitance", label: "电容量", unit: "µF", min: 0.1, max: 100, step: 0.1, value: 10 }
      ],
      calculate(v) {
        const tauMs = v.resistance * v.capacitance;
        const cutoffHz = 159.1549 / (v.resistance * v.capacitance);
        return {
          primary: ["时间常数 τ", number(tauMs), "ms"],
          secondary: [["τ 时充电", "63.2", "%"], ["RC 截止频率", number(cutoffHz), "Hz"]],
          status: "理想一阶 RC 模型",
          progress: clamp(Math.log10(tauMs + 1) / 4, 0.08, 1)
        };
      }
    },
    adc: {
      controls: [
        { key: "inputFrequency", label: "输入频率", unit: "MHz", min: 1, max: 120, step: 1, value: 20 },
        { key: "sampleRate", label: "采样率", unit: "MSa/s", min: 10, max: 200, step: 1, value: 100 },
        { key: "bits", label: "标称位数", unit: "bit", min: 4, max: 16, step: 1, value: 12 }
      ],
      calculate(v) {
        const samplesPerCycle = v.sampleRate / v.inputFrequency;
        const folded = Math.abs(((v.inputFrequency + v.sampleRate / 2) % v.sampleRate) - v.sampleRate / 2);
        const aliasing = v.inputFrequency > v.sampleRate / 2;
        return {
          primary: [aliasing ? "混叠后频率" : "输入频率", number(aliasing ? folded : v.inputFrequency), "MHz"],
          secondary: [["每周期样本", number(samplesPerCycle), "点"], ["理想 LSB", number(100 / (2 ** v.bits), 4), "%FS"]],
          status: aliasing ? "超过第一奈奎斯特区，出现混叠" : "理想均匀采样模型",
          progress: clamp(samplesPerCycle / 10, 0.08, 1),
          aliasing
        };
      }
    },
    dac: {
      controls: [
        { key: "codePercent", label: "输入码值", unit: "%FS", min: 0, max: 100, step: 1, value: 50 },
        { key: "fullScale", label: "满量程", unit: "V", min: 1, max: 10, step: 0.1, value: 2 },
        { key: "bits", label: "标称位数", unit: "bit", min: 4, max: 16, step: 1, value: 12 }
      ],
      calculate(v) {
        const output = v.fullScale * v.codePercent / 100;
        const lsbMv = v.fullScale * 1000 / ((2 ** v.bits) - 1);
        const code = Math.round(v.codePercent / 100 * ((2 ** v.bits) - 1));
        return {
          primary: ["理想输出", number(output, 3), "V"],
          secondary: [["数字码", code.toString(), ""], ["理想 LSB", number(lsbMv, 4), "mV"]],
          status: "理想单极性 DAC 模型",
          progress: clamp(v.codePercent / 100, 0, 1)
        };
      }
    },
    amplifier: {
      controls: [
        { key: "inputMv", label: "输入幅度", unit: "mV", min: 1, max: 1000, step: 1, value: 100 },
        { key: "gainDb", label: "电压增益", unit: "dB", min: 0, max: 40, step: 1, value: 20 },
        { key: "outputLimit", label: "输出上限", unit: "V", min: 0.5, max: 10, step: 0.1, value: 3.3 }
      ],
      calculate(v) {
        const idealV = v.inputMv / 1000 * dbToRatio(v.gainDb);
        const outputV = Math.min(idealV, v.outputLimit);
        const limited = idealV > v.outputLimit;
        return {
          primary: ["输出幅度", number(outputV, 3), "V"],
          secondary: [["线性预测", number(idealV, 3), "V"], ["幅度倍率", number(dbToRatio(v.gainDb)), "×"]],
          status: limited ? "达到设定输出上限，出现削顶" : "小信号线性模型",
          progress: clamp(outputV / v.outputLimit, 0, 1),
          limited
        };
      }
    },
    "waveguide-divider": {
      controls: [
        { key: "inputDbm", label: "输入功率", unit: "dBm", min: -20, max: 40, step: 1, value: 20 },
        { key: "branchPercent", label: "端口 2 分配", unit: "%", min: 10, max: 90, step: 1, value: 50 },
        { key: "lossDb", label: "插入损耗", unit: "dB", min: 0, max: 3, step: 0.1, value: 0.5 }
      ],
      calculate(v) {
        const availableMw = (10 ** (v.inputDbm / 10)) * (10 ** (-v.lossDb / 10));
        const p2 = availableMw * v.branchPercent / 100;
        const p3 = availableMw - p2;
        return {
          primary: ["端口 2", number(dbmFromMw(p2)), "dBm"],
          secondary: [["端口 3", number(dbmFromMw(p3)), "dBm"], ["损耗后总功率", number(availableMw), "mW"]],
          status: "功率守恒行为模型，不含端口反射",
          progress: clamp(v.branchPercent / 100, 0.1, 0.9)
        };
      }
    },
    balun: {
      controls: [
        { key: "inputVpp", label: "单端输入", unit: "Vpp", min: 0.1, max: 5, step: 0.1, value: 1 },
        { key: "ratio", label: "电压变比", unit: "×", min: 0.5, max: 4, step: 0.1, value: 1 },
        { key: "lossDb", label: "插入损耗", unit: "dB", min: 0, max: 3, step: 0.1, value: 0.8 }
      ],
      calculate(v) {
        const differential = v.inputVpp * v.ratio * dbToRatio(-v.lossDb);
        return {
          primary: ["差分输出", number(differential, 3), "Vpp"],
          secondary: [["每端幅度", `±${number(differential / 2, 3)}`, "Vpp"], ["相位关系", "0° / 180°", ""]],
          status: "理想幅相平衡模型",
          progress: clamp(differential / 5, 0.06, 1)
        };
      }
    },
    crystal: {
      controls: [
        { key: "nominalMhz", label: "标称频率", unit: "MHz", min: 1, max: 100, step: 1, value: 25 },
        { key: "pullPpm", label: "频率偏移", unit: "ppm", min: -100, max: 100, step: 1, value: 0 },
        { key: "quality", label: "品质因数 Q", unit: "", min: 10000, max: 100000, step: 1000, value: 50000 }
      ],
      calculate(v) {
        const actualMhz = v.nominalMhz * (1 + v.pullPpm * 1e-6);
        const errorHz = v.nominalMhz * v.pullPpm;
        const bandwidthHz = v.nominalMhz * 1e6 / v.quality;
        return {
          primary: ["当前频率", number(actualMhz, 6), "MHz"],
          secondary: [["频差", number(errorHz), "Hz"], ["f₀/Q 带宽", number(bandwidthHz), "Hz"]],
          status: "简化谐振与 ppm 偏移模型",
          progress: clamp((v.pullPpm + 100) / 200, 0, 1)
        };
      }
    }
  };

  function render(component) {
    const config = configs[component.id];
    if (!config) return "";
    const controls = config.controls.map((control) => {
      if (control.type === "select") {
        const options = control.options.map((option) => `<option value="${option.value}"${option.value === control.value ? " selected" : ""}>${option.label}</option>`).join("");
        return `<label class="lab-control lab-select"><span>${control.label}</span><select name="${control.key}" aria-label="${control.label}">${options}</select></label>`;
      }
      const displayValue = control.format ? control.format(control.value) : `${number(control.value)} ${control.unit}`.trim();
      return `
        <label class="lab-control">
          <span>${control.label}<output data-control-value="${control.key}">${displayValue}</output></span>
          <input type="range" name="${control.key}" min="${control.min}" max="${control.max}" step="${control.step}" value="${control.value}" aria-label="${control.label}">
        </label>`;
    }).join("");
    const outputSlots = Array.from({ length: 6 }, (_, index) => `<div data-secondary-slot="${index}" hidden><small data-secondary-label="${index}"></small><strong data-secondary-value="${index}"></strong><em data-secondary-unit="${index}"></em></div>`).join("");
    return `
      <div class="experiment-lab" data-experiment="${component.id}">
        <div class="lab-controls">${controls}</div>
        <div class="lab-live" aria-live="polite">
          <div class="lab-primary"><small data-primary-label></small><strong><span data-primary-value></span><em data-primary-unit></em></strong></div>
          <div class="lab-secondary">${outputSlots}</div>
          <p class="lab-status" data-lab-status></p>
        </div>
      </div>`;
  }

  function mount(root, component) {
    const config = configs[component.id];
    const lab = root.querySelector(`[data-experiment="${component.id}"]`);
    const diagram = root.querySelector(`.component-diagram-${component.id}`);
    if (!config || !lab) return;

    const update = () => {
      const values = Object.fromEntries(config.controls.map((control) => {
        const input = lab.querySelector(`[name="${control.key}"]`);
        if (control.type === "select") return [control.key, input.value];
        const value = Number(input.value);
        const output = lab.querySelector(`[data-control-value="${control.key}"]`);
        output.textContent = control.format ? control.format(value) : `${number(value)} ${control.unit}`.trim();
        input.style.setProperty("--range-progress", `${(value - control.min) / (control.max - control.min) * 100}%`);
        return [control.key, value];
      }));
      const result = config.calculate(values);
      lab.querySelector("[data-primary-label]").textContent = result.primary[0];
      lab.querySelector("[data-primary-value]").textContent = result.primary[1];
      lab.querySelector("[data-primary-unit]").textContent = result.primary[2];
      lab.querySelectorAll("[data-secondary-slot]").forEach((slot, index) => {
        const item = result.secondary[index];
        slot.hidden = !item;
        if (!item) return;
        slot.querySelector(`[data-secondary-label="${index}"]`).textContent = item[0];
        slot.querySelector(`[data-secondary-value="${index}"]`).textContent = item[1];
        slot.querySelector(`[data-secondary-unit="${index}"]`).textContent = item[2];
      });
      lab.querySelector("[data-lab-status]").textContent = result.status;
      if (diagram) {
        diagram.style.setProperty("--signal-speed", `${number(clamp(4.5 - result.progress * 3.7, 0.8, 4.5), 2)}s`);
        diagram.style.setProperty("--signal-strength", number(0.35 + result.progress * 0.65, 2));
        diagram.querySelector("[data-diagram-primary-label]").textContent = result.primary[0];
        diagram.querySelector("[data-diagram-primary-value]").textContent = `${result.primary[1]} ${result.primary[2]}`.trim();
        [0, 1].forEach((index) => {
          const item = result.secondary[index];
          diagram.querySelector(`[data-diagram-secondary-label="${index}"]`).textContent = item?.[0] || "—";
          diagram.querySelector(`[data-diagram-secondary-value="${index}"]`).textContent = item ? `${item[1]} ${item[2]}`.trim() : "—";
        });
      }
      if (component.id === "resistor" && diagram) {
        diagram.querySelector("[data-diagram-voltage]").textContent = `${number(values.voltage)} V`;
        diagram.querySelector("[data-diagram-current]").textContent = `${result.primary[1]} ${result.primary[2]}`;
        diagram.querySelector("[data-diagram-power]").textContent = `${result.powerDisplay[0]} ${result.powerDisplay[1]}`;
        diagram.querySelector("[data-diagram-profile]").textContent = `${result.profile.label} · Standard P70 ${number(result.profile.p70, 3)} W · Umax ${result.profile.maxVoltage} V`;
      }
    };

    lab.addEventListener("input", update);
    update();
  }

  global.ComponentExperiments = Object.freeze({ render, mount });
})(window);
