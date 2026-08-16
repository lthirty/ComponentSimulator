(function createBehaviorModelKernel(global) {
  "use strict";

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;

  function firstOrderAlpha(dt, tau) {
    if (!(dt >= 0) || !(tau > 0)) return 0;
    return Math.exp(-dt / tau);
  }

  function firstOrderStep(input, previous, dt, tau) {
    const alpha = firstOrderAlpha(dt, tau);
    return alpha * previous + (1 - alpha) * input;
  }

  function firstOrderClosedForm(input, initial, time, tau) {
    return firstOrderStep(input, initial, time, tau);
  }

  function saturate(value, min, max) {
    const output = clamp(value, min, max);
    return {
      value: output,
      limited: output !== value,
      overdrive: value - output
    };
  }

  function foldFrequency(frequency, sampleRate) {
    const fs = Math.abs(sampleRate);
    if (!(fs > 0)) return { folded: 0, aliasing: false, nyquist: 0 };
    const input = Math.abs(frequency);
    const folded = Math.abs(((input + fs / 2) % fs) - fs / 2);
    return { folded, aliasing: input > fs / 2, nyquist: fs / 2 };
  }

  function quantizeBipolar(value, bits) {
    const safeBits = Math.round(clamp(bits, 1, 24));
    const levels = 2 ** safeBits;
    const clippedValue = clamp(value, -1, 1);
    const code = Math.round((clippedValue + 1) * 0.5 * (levels - 1));
    const reconstructed = code / (levels - 1) * 2 - 1;
    return {
      levels,
      code,
      reconstructed,
      error: reconstructed - clippedValue,
      clipped: clippedValue !== value
    };
  }

  function zeroOrderHoldMagnitude(frequency, updateRate) {
    if (!(updateRate > 0)) return 0;
    const normalized = frequency / updateRate;
    return normalized === 0
      ? 1
      : Math.abs(Math.sin(Math.PI * normalized) / (Math.PI * normalized));
  }

  function onePoleMagnitude(frequency, cutoff) {
    if (!(cutoff > 0)) return 0;
    return 1 / Math.sqrt(1 + (frequency / cutoff) ** 2);
  }

  function dbToVoltageRatio(db) {
    return 10 ** (db / 20);
  }

  function dbToPowerRatio(db) {
    return 10 ** (db / 10);
  }

  function phasor(amplitude, phaseRad) {
    return {
      real: amplitude * Math.cos(phaseRad),
      imag: amplitude * Math.sin(phaseRad)
    };
  }

  function addComplex(a, b) {
    return { real: a.real + b.real, imag: a.imag + b.imag };
  }

  function subtractComplex(a, b) {
    return { real: a.real - b.real, imag: a.imag - b.imag };
  }

  function complexMagnitude(value) {
    return Math.hypot(value.real, value.imag);
  }

  function singleEndedPairToMixedMode(positive, negative) {
    const common = addComplex(positive, negative);
    const differential = subtractComplex(positive, negative);
    return {
      common: { real: common.real / 2, imag: common.imag / 2 },
      differential
    };
  }

  function splitPower(inputMw, fractions, lossDb) {
    const availableMw = inputMw * dbToPowerRatio(-lossDb);
    const normalized = fractions.map((value) => Math.max(0, value));
    const total = normalized.reduce((sum, value) => sum + value, 0) || 1;
    const outputs = normalized.map((value) => availableMw * value / total);
    return {
      availableMw,
      dissipatedMw: Math.max(0, inputMw - availableMw),
      outputs
    };
  }

  function interpolateTrace(trace, frequency) {
    if (!Array.isArray(trace) || trace.length === 0) return null;
    const points = trace
      .filter((point) => Number.isFinite(point.frequency) && Number.isFinite(point.value))
      .sort((a, b) => a.frequency - b.frequency);
    if (points.length === 0) return null;
    if (frequency <= points[0].frequency) return points[0].value;
    if (frequency >= points[points.length - 1].frequency) return points[points.length - 1].value;
    const rightIndex = points.findIndex((point) => point.frequency >= frequency);
    const left = points[rightIndex - 1];
    const right = points[rightIndex];
    const ratio = (frequency - left.frequency) / (right.frequency - left.frequency);
    return left.value + (right.value - left.value) * ratio;
  }

  function startupMargin(negativeResistance, esr) {
    return esr > 0 ? Math.abs(negativeResistance) / esr : Infinity;
  }

  function assertFiniteRecord(record, label = "model") {
    Object.entries(record).forEach(([key, value]) => {
      if (typeof value === "number" && !Number.isFinite(value)) {
        throw new Error(`${label}.${key} 产生了非有限数值`);
      }
    });
    return record;
  }

  global.ComponentBehaviorKernel = Object.freeze({
    clamp,
    finite,
    firstOrderAlpha,
    firstOrderStep,
    firstOrderClosedForm,
    saturate,
    foldFrequency,
    quantizeBipolar,
    zeroOrderHoldMagnitude,
    onePoleMagnitude,
    dbToVoltageRatio,
    dbToPowerRatio,
    phasor,
    complexMagnitude,
    singleEndedPairToMixedMode,
    splitPower,
    interpolateTrace,
    startupMargin,
    assertFiniteRecord
  });
})(window);
