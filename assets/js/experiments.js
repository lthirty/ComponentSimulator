(function createComponentExperiments(global) {
  "use strict";

  const kernel = global.ComponentBehaviorKernel;
  if (!kernel) {
    throw new Error("ComponentBehaviorKernel 未加载。");
  }

  const clamp = kernel.clamp;
  const dbToRatio = kernel.dbToVoltageRatio;
  const dbmFromMw = (mw) => mw > 0 ? 10 * Math.log10(mw) : -Infinity;

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function waveformPath(xStart, xEnd, centerY, amplitude, cycles = 2, clipAmplitude = Infinity, phaseOffset = 0) {
    const points = 80;
    const commands = [];
    for (let index = 0; index <= points; index += 1) {
      const phase = index / points;
      const raw = Math.sin(phase * Math.PI * 2 * cycles + phaseOffset) * amplitude;
      const clipped = clamp(raw, -clipAmplitude, clipAmplitude);
      const x = xStart + (xEnd - xStart) * phase;
      const y = centerY - clipped;
      commands.push(`${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`);
    }
    return commands.join(" ");
  }

  function staircasePath(samples, xStart, xEnd, centerY, amplitude) {
    if (!samples.length) return "";
    const step = (xEnd - xStart) / samples.length;
    const commands = [`M${xStart.toFixed(2)} ${(centerY - samples[0] * amplitude).toFixed(2)}`];
    samples.forEach((sample, index) => {
      const right = xStart + step * (index + 1);
      commands.push(`H${right.toFixed(2)}`);
      if (index < samples.length - 1) commands.push(`V${(centerY - samples[index + 1] * amplitude).toFixed(2)}`);
    });
    return commands.join(" ");
  }

  function dampedWavePath(xStart, xEnd, centerY, amplitude, cycles, growth) {
    const points = 80;
    const commands = [];
    for (let index = 0; index <= points; index += 1) {
      const phase = index / points;
      const envelope = growth ? 1 - Math.exp(-phase * 5) : Math.exp(-phase * 3.2);
      const x = xStart + (xEnd - xStart) * phase;
      const y = centerY - Math.sin(phase * Math.PI * 2 * cycles) * amplitude * envelope;
      commands.push(`${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`);
    }
    return commands.join(" ");
  }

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

  function energyReading(valueJ) {
    return engineering(valueJ, [
      { threshold: 1, factor: 1, unit: "J" },
      { threshold: 1e-3, factor: 1e-3, unit: "mJ" },
      { threshold: 1e-6, factor: 1e-6, unit: "µJ" },
      { threshold: 0, factor: 1e-9, unit: "nJ" }
    ]);
  }

  function resistanceReading(valueOhm) {
    return engineering(valueOhm, [
      { threshold: 1e6, factor: 1e6, unit: "MΩ" },
      { threshold: 1e3, factor: 1e3, unit: "kΩ" },
      { threshold: 0, factor: 1, unit: "Ω" }
    ]);
  }

  function frequencyReading(valueHz) {
    return engineering(valueHz, [
      { threshold: 1e9, factor: 1e9, unit: "GHz" },
      { threshold: 1e6, factor: 1e6, unit: "MHz" },
      { threshold: 1e3, factor: 1e3, unit: "kHz" },
      { threshold: 0, factor: 1, unit: "Hz" }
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
        { key: "resistanceLog", label: "标称阻值", unit: "", min: 1.6, max: 6.3, step: 0.05, value: 2.7, format: (value) => resistanceReading(10 ** value).join(" ") },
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
          statusLevel: warnings.length > 0 ? "warning" : "normal",
          progress: clamp(Math.max(powerUtilization, voltageUtilization) / 100, 0, 1),
          currentA,
          powerW,
          powerDisplay,
          resistance,
          profile,
          powerOver: powerUtilization > 100,
          voltageOver: voltageUtilization > 100,
          thermalLimit: v.ambient >= 125
        };
      }
    },
    capacitor: {
      controls: [
        { key: "resistance", label: "串联电阻", unit: "kΩ", min: 1, max: 100, step: 1, value: 10 },
        { key: "capacitance", label: "电容量", unit: "µF", min: 0.1, max: 100, step: 0.1, value: 10 },
        { key: "sourceVoltage", label: "阶跃电压", unit: "V", min: 0, max: 60, step: 0.5, value: 5 },
        { key: "ratedVoltage", label: "设定额定电压", unit: "V", min: 1, max: 50, step: 1, value: 25 },
        { key: "timeTau", label: "观察时刻", unit: "τ", min: 0, max: 5, step: 0.05, value: 1 },
        { key: "frequencyLog", label: "观察频率", unit: "", min: 0, max: 6, step: 0.05, value: 3, format: (value) => frequencyReading(10 ** value).join(" ") }
      ],
      calculate(v) {
        const tauMs = v.resistance * v.capacitance;
        const cutoffHz = 159.1549 / (v.resistance * v.capacitance);
        const capacitorVoltage = kernel.firstOrderClosedForm(v.sourceVoltage, 0, v.timeTau, 1);
        const chargeFraction = v.sourceVoltage > 0 ? capacitorVoltage / v.sourceVoltage : 0;
        const currentA = v.sourceVoltage / (v.resistance * 1000) * Math.exp(-v.timeTau);
        const energyJ = 0.5 * v.capacitance * 1e-6 * capacitorVoltage ** 2;
        const frequencyHz = 10 ** v.frequencyLog;
        const reactance = 1 / (2 * Math.PI * frequencyHz * v.capacitance * 1e-6);
        const overvoltage = v.sourceVoltage > v.ratedVoltage;
        const currentDisplay = currentReading(currentA);
        const energyDisplay = energyReading(energyJ);
        const reactanceDisplay = resistanceReading(reactance);
        return {
          primary: ["电容电压 Vc", number(capacitorVoltage, 3), "V"],
          secondary: [
            ["充电比例", number(chargeFraction * 100), "%"],
            ["充电电流", currentDisplay[0], currentDisplay[1]],
            ["时间常数", number(tauMs), "ms"],
            ["储能 ½CV²", energyDisplay[0], energyDisplay[1]],
            ["容抗 |Xc|", reactanceDisplay[0], reactanceDisplay[1]],
            ["RC 截止频率", frequencyReading(cutoffHz)[0], frequencyReading(cutoffHz)[1]]
          ],
          status: overvoltage
            ? `阶跃电压 ${number(v.sourceVoltage)} V 超过设定额定电压 ${number(v.ratedVoltage)} V；图内仅提示电场应力，不预测失效方式。`
            : "理想一阶 RC 充电与容抗模型；额定电压由页面设定，不代表具体料号。",
          statusLevel: overvoltage ? "warning" : "normal",
          progress: clamp(chargeFraction, 0.02, 1),
          tauMs,
          capacitorVoltage,
          currentA,
          chargeFraction,
          frequencyHz,
          reactance,
          cutoffHz,
          overvoltage
        };
      }
    },
    adc: {
      controls: [
        { key: "inputFrequency", label: "输入频率", unit: "MHz", min: 1, max: 120, step: 1, value: 20 },
        { key: "sampleRate", label: "采样率", unit: "MSa/s", min: 10, max: 200, step: 1, value: 100 },
        { key: "bits", label: "标称位数", unit: "bit", min: 4, max: 16, step: 1, value: 12 },
        { key: "amplitudePercent", label: "输入峰值", unit: "%FS", min: 10, max: 120, step: 1, value: 80 }
      ],
      calculate(v) {
        const samplesPerCycle = v.sampleRate / v.inputFrequency;
        const sampling = kernel.foldFrequency(v.inputFrequency, v.sampleRate);
        const folded = sampling.folded;
        const aliasing = sampling.aliasing;
        const peakNormalized = v.amplitudePercent / 100;
        const quantized = kernel.quantizeBipolar(peakNormalized * Math.sin(Math.PI * 0.46), v.bits);
        const clipped = quantized.clipped;
        const levels = quantized.levels;
        const code = quantized.code;
        const warnings = [];
        if (aliasing) warnings.push(`输入位于第一奈奎斯特区之外，折叠到 ${number(folded)} MHz`);
        if (clipped) warnings.push("输入峰值超过满量程，量化码饱和");
        return {
          primary: [aliasing ? "混叠后频率" : "输入频率", number(aliasing ? folded : v.inputFrequency), "MHz"],
          secondary: [
            ["每周期样本", number(samplesPerCycle), "点"],
            ["理想 LSB", number(100 / (levels - 1), 4), "%FS"],
            ["代表采样码", code.toString(), `/ ${levels - 1}`],
            ["第一奈奎斯特区", `0–${number(v.sampleRate / 2)}`, "MHz"]
          ],
          status: warnings.length ? warnings.join("；") : "理想均匀采样与量化模型；图中采样点和码值随参数同步变化。",
          statusLevel: warnings.length ? "warning" : "normal",
          progress: clamp(samplesPerCycle / 10, 0.08, 1),
          aliasing,
          clipped,
          folded,
          code,
          levels,
          samplesPerCycle,
          peakNormalized
        };
      }
    },
    dac: {
      controls: [
        { key: "amplitudePercent", label: "波形峰值", unit: "%FS", min: 10, max: 100, step: 1, value: 80 },
        { key: "fullScale", label: "满量程", unit: "V", min: 1, max: 10, step: 0.1, value: 2 },
        { key: "bits", label: "标称位数", unit: "bit", min: 4, max: 16, step: 1, value: 12 },
        { key: "toneFrequency", label: "输出频率", unit: "MHz", min: 1, max: 120, step: 1, value: 10 },
        { key: "updateRate", label: "更新率", unit: "MSa/s", min: 20, max: 200, step: 1, value: 100 },
        { key: "reconstructionBw", label: "重构带宽", unit: "MHz", min: 1, max: 100, step: 1, value: 30 }
      ],
      calculate(v) {
        const levels = 2 ** v.bits;
        const sincGain = kernel.zeroOrderHoldMagnitude(v.toneFrequency, v.updateRate);
        const filterGain = kernel.onePoleMagnitude(v.toneFrequency, v.reconstructionBw);
        const idealPeak = v.fullScale / 2 * v.amplitudePercent / 100;
        const output = idealPeak * sincGain * filterGain;
        const lsbMv = v.fullScale * 1000 / ((2 ** v.bits) - 1);
        const code = Math.round((0.5 + 0.5 * v.amplitudePercent / 100) * (levels - 1));
        const samplesPerCycle = v.updateRate / v.toneFrequency;
        const sampling = kernel.foldFrequency(v.toneFrequency, v.updateRate);
        const aliasing = sampling.aliasing;
        const folded = sampling.folded;
        const sincDroopDb = sincGain > 0 ? 20 * Math.log10(sincGain) : -Infinity;
        return {
          primary: ["重构输出峰值", number(output, 3), "Vpk"],
          secondary: [
            ["代表峰值码", code.toString(), `/ ${levels - 1}`],
            ["理想 LSB", number(lsbMv, 4), "mV"],
            ["每周期样本", number(samplesPerCycle), "点"],
            ["ZOH sinc 衰减", number(sincDroopDb, 3), "dB"],
            ["重构滤波增益", number(filterGain, 3), "×"],
            ["折叠 / 镜像位置", number(folded), "MHz"]
          ],
          status: aliasing
            ? `输出频率超过更新率的一半；基带重构出现镜像/折叠，图中输出标红。`
            : "理想量化、零阶保持与一阶重构滤波模型；更新率不等同于模拟带宽。",
          statusLevel: aliasing ? "warning" : "normal",
          progress: clamp(samplesPerCycle / 12, 0.08, 1),
          output,
          idealPeak,
          levels,
          code,
          samplesPerCycle,
          sincGain,
          filterGain,
          sincDroopDb,
          aliasing,
          folded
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
        const limiter = kernel.saturate(idealV, 0, v.outputLimit);
        const outputV = limiter.value;
        const limited = limiter.limited;
        return {
          primary: ["输出幅度", number(outputV, 3), "V"],
          secondary: [["线性预测", number(idealV, 3), "V"], ["幅度倍率", number(dbToRatio(v.gainDb)), "×"]],
          status: limited ? "达到设定输出上限，出现削顶" : "小信号线性模型",
          statusLevel: limited ? "warning" : "normal",
          progress: clamp(outputV / v.outputLimit, 0, 1),
          idealV,
          outputV,
          limited
        };
      }
    },
    "waveguide-divider": {
      controls: [
        { key: "inputDbm", label: "输入功率", unit: "dBm", min: -20, max: 40, step: 1, value: 20 },
        { key: "branchPercent", label: "端口 2 分配", unit: "%", min: 10, max: 90, step: 1, value: 50 },
        { key: "lossDb", label: "附加插入损耗", unit: "dB", min: 0, max: 3, step: 0.1, value: 0.5 },
        { key: "frequencyGhz", label: "工作频率", unit: "GHz", min: 50, max: 130, step: 1, value: 90 }
      ],
      calculate(v) {
        const inputMw = 10 ** (v.inputDbm / 10);
        const split = kernel.splitPower(inputMw, [v.branchPercent, 100 - v.branchPercent], v.lossDb);
        const availableMw = split.availableMw;
        const [p2, p3] = split.outputs;
        const dissipatedMw = split.dissipatedMw;
        const outOfBand = v.frequencyGhz < 75 || v.frequencyGhz > 110;
        return {
          primary: ["端口 2", number(dbmFromMw(p2)), "dBm"],
          secondary: [
            ["端口 3", number(dbmFromMw(p3)), "dBm"],
            ["损耗后总功率", number(availableMw), "mW"],
            ["附加损耗功率", number(dissipatedMw), "mW"],
            ["功率分配", `${number(v.branchPercent)} / ${number(100 - v.branchPercent)}`, "%"],
            ["示例工作频段", "75–110", "GHz"]
          ],
          status: outOfBand
            ? `工作频率超出 WR-10 示例档案的 75–110 GHz 频段；端口功率公式仍显示，但不能作为器件性能预测。`
            : "WR-10 两路功分端口级模型；包含设定附加损耗，不计算回波、隔离、相位和场分布。",
          statusLevel: outOfBand ? "warning" : "normal",
          progress: clamp(v.branchPercent / 100, 0.1, 0.9),
          inputMw,
          availableMw,
          p2,
          p3,
          outOfBand
        };
      }
    },
    balun: {
      controls: [
        { key: "inputVpp", label: "单端输入", unit: "Vpp", min: 0.1, max: 5, step: 0.1, value: 1 },
        { key: "ratio", label: "电压变比", unit: "×", min: 0.5, max: 4, step: 0.1, value: 1 },
        { key: "lossDb", label: "插入损耗", unit: "dB", min: 0, max: 3, step: 0.1, value: 0.8 },
        { key: "amplitudeImbalanceDb", label: "幅度不平衡", unit: "dB", min: 0, max: 2, step: 0.05, value: 0.1 },
        { key: "phaseErrorDeg", label: "相位不平衡", unit: "°", min: -20, max: 20, step: 1, value: 1 }
      ],
      calculate(v) {
        const idealDifferential = v.inputVpp * v.ratio * dbToRatio(-v.lossDb);
        const amplitudeRatio = dbToRatio(v.amplitudeImbalanceDb);
        const plusAmplitude = idealDifferential / 2 * Math.sqrt(amplitudeRatio);
        const minusAmplitude = idealDifferential / 2 / Math.sqrt(amplitudeRatio);
        const phaseRad = (180 + v.phaseErrorDeg) * Math.PI / 180;
        const mixedMode = kernel.singleEndedPairToMixedMode(
          kernel.phasor(plusAmplitude, 0),
          kernel.phasor(minusAmplitude, phaseRad)
        );
        const commonMode = kernel.complexMagnitude(mixedMode.common);
        const differential = kernel.complexMagnitude(mixedMode.differential);
        const cmrrDb = commonMode > 1e-12 ? 20 * Math.log10(differential / (2 * commonMode)) : Infinity;
        const unbalanced = v.amplitudeImbalanceDb > 0.5 || Math.abs(v.phaseErrorDeg) > 5;
        return {
          primary: ["差分输出", number(differential, 3), "Vpp"],
          secondary: [
            ["正端幅度", number(plusAmplitude, 3), "Vpp"],
            ["负端幅度", number(minusAmplitude, 3), "Vpp"],
            ["实际相位差", number(180 + v.phaseErrorDeg), "°"],
            ["共模残余", number(commonMode, 4), "Vpp"],
            ["简化 CMRR", Number.isFinite(cmrrDb) ? number(cmrrDb) : "∞", "dB"]
          ],
          status: unbalanced
            ? "幅相不平衡超过页面教学阈值 0.5 dB / 5°；两路波形和共模残余在图中标红。"
            : "端口级幅相模型；教学阈值用于观察失衡，不代表任一器件合格限值。",
          statusLevel: unbalanced ? "warning" : "normal",
          progress: clamp(differential / 5, 0.06, 1),
          idealDifferential,
          plusAmplitude,
          minusAmplitude,
          commonMode,
          differential,
          cmrrDb,
          unbalanced,
          phaseRad
        };
      }
    },
    crystal: {
      controls: [
        { key: "nominalMhz", label: "标称频率", unit: "MHz", min: 1, max: 100, step: 1, value: 25 },
        { key: "pullPpm", label: "频率偏移", unit: "ppm", min: -100, max: 100, step: 1, value: 0 },
        { key: "quality", label: "品质因数 Q", unit: "", min: 10000, max: 100000, step: 1000, value: 50000 },
        { key: "esrOhm", label: "晶体 ESR", unit: "Ω", min: 10, max: 200, step: 1, value: 50 },
        { key: "negativeResistanceOhm", label: "负阻绝对值", unit: "Ω", min: 20, max: 2000, step: 10, value: 500 }
      ],
      calculate(v) {
        const actualMhz = v.nominalMhz * (1 + v.pullPpm * 1e-6);
        const errorHz = v.nominalMhz * v.pullPpm;
        const bandwidthHz = v.nominalMhz * 1e6 / v.quality;
        const startupMargin = kernel.startupMargin(v.negativeResistanceOhm, v.esrOhm);
        const startupRisk = startupMargin < 5;
        const marginal = startupMargin >= 5 && startupMargin < 10;
        return {
          primary: ["当前频率", number(actualMhz, 6), "MHz"],
          secondary: [
            ["频差", number(errorHz), "Hz"],
            ["f₀/Q 带宽", number(bandwidthHz), "Hz"],
            ["起振裕量 |Rneg|/ESR", number(startupMargin), "×"],
            ["晶体 ESR", number(v.esrOhm), "Ω"],
            ["负阻绝对值", number(v.negativeResistanceOhm), "Ω"]
          ],
          status: startupRisk
            ? "起振裕量低于 5×，存在不起振或起振过慢风险；图中振荡衰减并标红。"
            : marginal
              ? "起振裕量达到 5× 但低于理想的 10×；仍需在实板、电压和温度范围内验证。"
              : "简化谐振与起振裕量模型；裕量达到 10×，仍不能替代实板起振测试。",
          statusLevel: startupRisk ? "warning" : marginal ? "caution" : "normal",
          progress: clamp(startupMargin / 10, 0.05, 1),
          actualMhz,
          errorHz,
          bandwidthHz,
          startupMargin,
          startupRisk,
          marginal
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
        <div class="model-method-strip" aria-label="当前行为模型链">
          <span>行为链</span><strong>${component.model.methods.map(escapeHtml).join(" → ")}</strong>
        </div>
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
      kernel.assertFiniteRecord({ progress: result.progress }, component.model.id);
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
      const status = lab.querySelector("[data-lab-status]");
      const isWarning = result.statusLevel === "warning";
      const isCaution = result.statusLevel === "caution";
      status.textContent = result.status;
      status.classList.toggle("is-warning", isWarning);
      status.classList.toggle("is-caution", isCaution);
      status.setAttribute("role", isWarning ? "alert" : "status");
      status.setAttribute("aria-live", isWarning ? "assertive" : "polite");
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
        const overloaded = result.powerOver || result.voltageOver || result.thermalLimit;
        const reasons = [result.powerOver ? "超功耗" : "", result.voltageOver ? "过压" : "", result.thermalLimit ? "热边界" : ""].filter(Boolean);
        diagram.querySelector("[data-resistor-state]").textContent = overloaded ? reasons.join(" + ") : "连续直流：正常";
        diagram.classList.toggle("is-overloaded", overloaded);
      }
      if (component.id === "capacitor" && diagram) {
        const curve = [];
        for (let index = 0; index <= 60; index += 1) {
          const tau = index / 60 * 5;
          const x = 165 + index / 60 * 290;
          const y = 288 - kernel.firstOrderClosedForm(1, 0, tau, 1) * 45;
          curve.push(`${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`);
        }
        const dotX = 165 + values.timeTau / 5 * 290;
        const dotY = 288 - result.chargeFraction * 45;
        diagram.querySelector("[data-cap-charge-curve]").setAttribute("d", curve.join(" "));
        diagram.querySelector("[data-cap-time-dot]").setAttribute("cx", dotX.toFixed(2));
        diagram.querySelector("[data-cap-time-dot]").setAttribute("cy", dotY.toFixed(2));
        diagram.querySelector("[data-cap-voltage]").textContent = `Vc ${number(result.capacitorVoltage, 3)} V / ${number(values.sourceVoltage)} V`;
        diagram.querySelector("[data-cap-current]").textContent = `I ${currentReading(result.currentA).join(" ")}`;
        diagram.querySelector("[data-cap-time]").textContent = `t = ${number(values.timeTau)}τ`;
        diagram.querySelector("[data-cap-impedance]").textContent = `|Xc| ${resistanceReading(result.reactance).join(" ")} @ ${frequencyReading(result.frequencyHz).join(" ")}`;
        diagram.querySelector("[data-cap-state]").textContent = result.overvoltage ? "过压 / DIELECTRIC STRESS" : "充电与电场储能";
        diagram.style.setProperty("--charge-level", number(result.chargeFraction, 3));
        diagram.classList.toggle("is-overvoltage", result.overvoltage);
      }
      if (component.id === "adc" && diagram) {
        const displayedAmplitude = 48 * Math.min(result.peakNormalized, 1);
        diagram.querySelector("[data-adc-input-wave]").setAttribute("d", waveformPath(42, 162, 132, displayedAmplitude, 2, result.clipped ? 48 : Infinity));
        const count = clamp(Math.round(result.samplesPerCycle * 2), 3, 18);
        const samplePoints = [];
        for (let index = 0; index < count; index += 1) {
          const phase = count === 1 ? 0 : index / (count - 1);
          const raw = Math.sin(phase * Math.PI * 4) * result.peakNormalized;
          const quantized = kernel.quantizeBipolar(raw, values.bits).reconstructed;
          samplePoints.push({ x: 42 + phase * 120, y: 132 - quantized * 48, value: quantized });
        }
        diagram.querySelector("[data-adc-samples]").innerHTML = samplePoints.map((point) => `<circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="3.8"/>`).join("");
        diagram.querySelector("[data-adc-sample-join]").setAttribute("d", samplePoints.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" "));
        const quantizedValues = Array.from({ length: 7 }, (_, index) => {
          const raw = Math.sin(index / 6 * Math.PI * 2) * Math.min(result.peakNormalized, 1);
          const previewBits = Math.min(values.bits, 6);
          return kernel.quantizeBipolar(raw, previewBits).reconstructed;
        });
        diagram.querySelector("[data-adc-quantized]").setAttribute("d", staircasePath(quantizedValues, 335, 407, 160, 42));
        const binary = result.code.toString(2).padStart(values.bits, "0");
        diagram.querySelector("[data-adc-code]").textContent = binary.length > 8 ? `…${binary.slice(-8)}` : binary;
        diagram.querySelector("[data-adc-sampling-label]").textContent = `${number(result.samplesPerCycle)} Sa/cycle · ${number(values.amplitudePercent)} %FS`;
        diagram.querySelector("[data-adc-state]").textContent = result.clipped ? "输入饱和" : result.aliasing ? `混叠 → ${number(result.folded)} MHz` : "第一奈奎斯特区内";
        diagram.classList.toggle("is-aliasing", result.aliasing);
        diagram.classList.toggle("is-input-clipped", result.clipped);
      }
      if (component.id === "dac" && diagram) {
        const sampleCount = clamp(Math.round(result.samplesPerCycle * 2), 4, 20);
        const samples = Array.from({ length: sampleCount }, (_, index) => {
          const raw = Math.sin(index / sampleCount * Math.PI * 4) * values.amplitudePercent / 100;
          return kernel.quantizeBipolar(raw, values.bits).reconstructed;
        });
        diagram.querySelector("[data-dac-zoh]").setAttribute("d", staircasePath(samples, 400, 545, 170, 43));
        const outputAmplitude = 43 * clamp(result.output / Math.max(result.idealPeak, 1e-9), 0.05, 1);
        diagram.querySelector("[data-dac-output-wave]").setAttribute("d", waveformPath(400, 545, 170, outputAmplitude, 2));
        const binary = result.code.toString(2).padStart(values.bits, "0");
        diagram.querySelector("[data-dac-code]").textContent = binary.length > 10 ? `…${binary.slice(-10)}` : binary;
        diagram.querySelector("[data-dac-state]").textContent = result.aliasing ? `镜像 / 折叠 ${number(result.folded)} MHz` : `ZOH → LPF ${number(values.reconstructionBw)} MHz`;
        diagram.querySelector("[data-dac-output-label]").textContent = `OUT ${number(result.output, 3)} Vpk · sinc ${number(result.sincDroopDb, 2)} dB`;
        diagram.querySelector("[data-dac-sample-label]").textContent = `${number(result.samplesPerCycle)} Sa/cycle`;
        diagram.classList.toggle("is-reconstruction-risk", result.aliasing);
      }
      if (component.id === "amplifier" && diagram) {
        const inputAmplitude = 10 + 18 * clamp(Math.log10(Math.max(values.inputMv, 1)) / 3, 0, 1);
        const idealToLimit = result.idealV / values.outputLimit;
        const outputAmplitude = 12 + 38 * clamp(idealToLimit, 0, 2.2);
        const outputClip = result.limited ? 48 : Infinity;
        diagram.querySelector("[data-amp-input-wave]").setAttribute("d", waveformPath(35, 113, 172, inputAmplitude, 2));
        diagram.querySelector("[data-amp-output-wave]").setAttribute("d", waveformPath(543, 609, 172, outputAmplitude, 2, outputClip));
        diagram.querySelector("[data-amp-input-label]").textContent = `IN ${number(values.inputMv)} mV`;
        diagram.querySelector("[data-amp-gain-label]").textContent = `G = ${number(dbToRatio(values.gainDb))}×`;
        diagram.querySelector("[data-amp-output-label]").textContent = `OUT ${number(result.outputV, 3)} V`;
        diagram.querySelector("[data-amp-output-state]").textContent = result.limited ? "削顶 / CLIPPED" : "线性输出";
        diagram.classList.toggle("is-clipped", result.limited);
      }
      if (component.id === "waveguide-divider" && diagram) {
        const branch2 = values.branchPercent / 100;
        const branch3 = 1 - branch2;
        diagram.querySelector("[data-waveguide-port2]").style.strokeWidth = number(2.5 + 5 * Math.sqrt(branch2), 2);
        diagram.querySelector("[data-waveguide-port3]").style.strokeWidth = number(2.5 + 5 * Math.sqrt(branch3), 2);
        diagram.querySelector("[data-waveguide-port2-label]").textContent = `端口 2 · ${number(dbmFromMw(result.p2))} dBm · ${number(values.branchPercent)}%`;
        diagram.querySelector("[data-waveguide-port3-label]").textContent = `端口 3 · ${number(dbmFromMw(result.p3))} dBm · ${number(100 - values.branchPercent)}%`;
        diagram.querySelector("[data-waveguide-input-label]").textContent = `端口 1 · ${number(values.inputDbm)} dBm @ ${number(values.frequencyGhz)} GHz`;
        diagram.querySelector("[data-waveguide-state]").textContent = result.outOfBand ? "超出 WR-10 示例频段" : "频段内功率分配";
        diagram.classList.toggle("is-out-of-band", result.outOfBand);
      }
      if (component.id === "balun" && diagram) {
        const inputAmplitude = 12 + 12 * clamp(values.inputVpp / 5, 0, 1);
        const maxLeg = Math.max(result.plusAmplitude, result.minusAmplitude, 0.01);
        const plusDraw = 18 + 15 * result.plusAmplitude / maxLeg;
        const minusDraw = 18 + 15 * result.minusAmplitude / maxLeg;
        diagram.querySelector("[data-balun-input-wave]").setAttribute("d", waveformPath(42, 168, 160, inputAmplitude, 2));
        diagram.querySelector("[data-balun-plus-wave]").setAttribute("d", waveformPath(465, 555, 120, plusDraw, 2));
        diagram.querySelector("[data-balun-minus-wave]").setAttribute("d", waveformPath(465, 555, 205, minusDraw, 2, Infinity, result.phaseRad));
        diagram.querySelector("[data-balun-common-wave]").setAttribute("d", waveformPath(465, 555, 162, 4 + 22 * clamp(result.commonMode / Math.max(result.differential, 1e-9), 0, 1), 2));
        diagram.querySelector("[data-balun-plus-label]").textContent = `+ ${number(result.plusAmplitude, 3)} Vpp / 0°`;
        diagram.querySelector("[data-balun-minus-label]").textContent = `− ${number(result.minusAmplitude, 3)} Vpp / ${number(180 + values.phaseErrorDeg)}°`;
        diagram.querySelector("[data-balun-state]").textContent = result.unbalanced ? "幅相失衡 / COMMON-MODE" : "平衡差分输出";
        diagram.querySelector("[data-balun-common-label]").textContent = `共模残余 ${number(result.commonMode, 4)} Vpp`;
        diagram.style.setProperty("--common-level", number(clamp(result.commonMode / Math.max(result.differential, 1e-9) * 8, 0.08, 1), 3));
        diagram.classList.toggle("is-unbalanced", result.unbalanced);
      }
      if (component.id === "crystal" && diagram) {
        const resonanceAmplitude = 10 + 22 * clamp(result.startupMargin / 10, 0.08, 1);
        diagram.querySelector("[data-crystal-resonance-wave]").setAttribute("d", waveformPath(270, 360, 160, resonanceAmplitude, 2.4));
        diagram.querySelector("[data-crystal-output-wave]").setAttribute("d", dampedWavePath(415, 550, 160, 26, 3.5, !result.startupRisk));
        diagram.querySelector("[data-crystal-state]").textContent = result.startupRisk ? "可能不起振" : result.marginal ? "起振裕量偏低" : "稳定振荡示意";
        diagram.querySelector("[data-crystal-margin]").textContent = `|Rneg|/ESR = ${number(result.startupMargin)}×`;
        diagram.querySelector("[data-crystal-frequency]").textContent = `${number(result.actualMhz, 6)} MHz · ${values.pullPpm >= 0 ? "+" : ""}${number(values.pullPpm)} ppm`;
        diagram.querySelector("[data-crystal-bandwidth]").textContent = `f₀/Q = ${frequencyReading(result.bandwidthHz).join(" ")}`;
        diagram.classList.toggle("is-startup-risk", result.startupRisk);
        diagram.classList.toggle("is-marginal", result.marginal);
      }
    };

    lab.addEventListener("input", update);
    update();
  }

  global.ComponentExperiments = Object.freeze({ render, mount });
})(window);
