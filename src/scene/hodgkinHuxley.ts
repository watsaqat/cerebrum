import type { NeuronHistorySample, NeuronTelemetry } from '../types/brain';

/**
 * Biophysical Hodgkin-Huxley (1952) squid-giant-axon ODE solver
 * integrated in real time via 2nd-order Runge-Kutta (midpoint method).
 *
 * Canonical parameters:
 *   Cm      = 1.0  uF/cm^2
 *   gNa_max = 120  mS/cm^2, ENa = +50 mV
 *   gK_max  = 36   mS/cm^2, EK  = -77 mV
 *   gL      = 0.3  mS/cm^2, EL  = -54.4 mV
 *
 * Voltage is shifted by -5 mV at readout so resting potential sits cleanly
 * near -70 mV, threshold near -55 mV, spike peak near +40 mV, and
 * afterhyperpolarization undershoot near -82 mV.
 */

const CM = 1.0;
const G_NA_MAX = 120.0;
const G_K_MAX = 36.0;
const G_L_HEALTHY = 0.3;
const G_L_DEMYELINATED = 0.38;

const E_NA = 50.0;
const E_K = -77.0;
const E_L = -54.4;

const V_REST_RAW = -65.0;
const DISPLAY_SHIFT_MV = -5.0; // -65 -> -70 mV rest, +45 -> +40 mV peak, -77 -> -82 mV undershoot
const SUBSTEP_MS = 0.025;
const HISTORY_LENGTH = 200;
const SAMPLE_INTERVAL_MS = 0.38;
const BIO_MS_PER_WALL_SEC = 26.0; // ~2.5 ms AP plays gracefully over ~96 ms wall time
const SPIKE_THRESHOLD_DISPLAY_MV = -20.0;
const SPIKE_REARM_DISPLAY_MV = -55.0;

interface SynapticPulse {
  amplitude: number; // uA/cm^2 (+ excitatory, - inhibitory)
  elapsedMs: number;
  delayMs: number;
  tauMs: number;
}

function safeExpm1Ratio(x: number): number {
  if (Math.abs(x) < 1e-4) {
    return 1.0 - 0.5 * x + (x * x) / 12.0;
  }
  return x / (Math.exp(x) - 1.0);
}

function alphaM(u: number): number {
  return 1.0 * safeExpm1Ratio((25.0 - u) / 10.0);
}

function betaM(u: number): number {
  return 4.0 * Math.exp(-u / 18.0);
}

function alphaH(u: number): number {
  return 0.07 * Math.exp(-u / 20.0);
}

function betaH(u: number): number {
  return 1.0 / (Math.exp((30.0 - u) / 10.0) + 1.0);
}

function alphaN(u: number): number {
  return 0.1 * safeExpm1Ratio((10.0 - u) / 10.0);
}

function betaN(u: number): number {
  return 0.125 * Math.exp(-u / 80.0);
}

export class HodgkinHuxleySolver {
  private vRaw = V_REST_RAW;
  private m = 0.052932;
  private h = 0.59612;
  private n = 0.317677;

  private gNa = 0;
  private gK = 0;

  private timeBioMs = 0;
  private sampleAccumMs = 0;
  private spontaneousTimerMs = 68.0; // gentle first spontaneous volley ~2.6s after load
  private demyelinated = false;

  private pulses: SynapticPulse[] = [];
  private history: NeuronHistorySample[] = [];
  private spikeTimesMs: number[] = [];
  private pendingSpikes = 0;
  private spikeArmed = true;
  private isSpiking = false;
  private firingRateHz = 0;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.vRaw = V_REST_RAW;
    const am = alphaM(0);
    const bm = betaM(0);
    const ah = alphaH(0);
    const bh = betaH(0);
    const an = alphaN(0);
    const bn = betaN(0);
    this.m = am / (am + bm);
    this.h = ah / (ah + bh);
    this.n = an / (an + bn);

    this.gNa = G_NA_MAX * this.m * this.m * this.m * this.h;
    this.gK = G_K_MAX * this.n * this.n * this.n * this.n;

    this.timeBioMs = 0;
    this.sampleAccumMs = 0;
    this.spontaneousTimerMs = 62.0;
    this.pulses = [];
    this.spikeTimesMs = [];
    this.pendingSpikes = 0;
    this.spikeArmed = true;
    this.isSpiking = false;
    this.firingRateHz = 0;

    this.history = [];
    const vDisp = this.vRaw + DISPLAY_SHIFT_MV;
    for (let i = 0; i < HISTORY_LENGTH; i++) {
      this.history.push({
        t: -(HISTORY_LENGTH - 1 - i) * SAMPLE_INTERVAL_MS,
        v: vDisp,
        na: this.gNa,
        k: this.gK,
      });
    }
  }

  /**
   * Inject an excitatory postsynaptic current (EPSP).
   * Default amplitude (28 uA/cm^2) reliably crosses threshold to elicit an AP spike;
   * smaller values (< 12) remain subthreshold and visibly summate.
   */
  public injectEPSP(amplitude = 28.0, delayMs = 0): void {
    this.pulses.push({
      amplitude: Math.max(0, amplitude),
      elapsedMs: 0,
      delayMs,
      tauMs: 1.9,
    });
  }

  /**
   * Inject an inhibitory postsynaptic current (IPSP) driving Vm toward ~ -80 mV.
   */
  public injectIPSP(amplitude = 22.0, delayMs = 0): void {
    this.pulses.push({
      amplitude: -Math.max(0, amplitude),
      elapsedMs: 0,
      delayMs,
      tauMs: 3.4,
    });
  }

  /**
   * Trigger a rhythmic burst of action potentials separated by ~14 ms bio time.
   */
  public triggerBurst(count = 4): void {
    const nSpikes = Math.max(1, Math.min(8, Math.round(count)));
    for (let i = 0; i < nSpikes; i++) {
      this.injectEPSP(30.0, i * 14.5);
    }
  }

  public setDemyelinated(demyelinated: boolean): void {
    this.demyelinated = demyelinated;
  }

  public isDemyelinated(): boolean {
    return this.demyelinated;
  }

  public consumeSpikes(): number {
    const s = this.pendingSpikes;
    this.pendingSpikes = 0;
    return s;
  }

  /**
   * Advance the simulation by wall-clock delta time (seconds).
   */
  public step(dtSec: number): void {
    const clampedDt = Math.max(0, Math.min(0.05, dtSec));
    if (clampedDt === 0) return;

    const totalBioMs = clampedDt * BIO_MS_PER_WALL_SEC;
    const steps = Math.max(1, Math.ceil(totalBioMs / SUBSTEP_MS));
    const hStep = totalBioMs / steps;

    for (let s = 0; s < steps; s++) {
      this.spontaneousTimerMs -= hStep;
      if (this.spontaneousTimerMs <= 0 && this.pulses.length === 0) {
        // Gentle spontaneous cortical volley keeps the hero neuron alive at rest.
        this.injectEPSP(26.0, 0);
        this.spontaneousTimerMs = 105.0 + Math.random() * 35.0;
      }

      const iExt = this.computeExternalCurrent(hStep);
      this.integrateRK2(hStep, iExt);
      this.timeBioMs += hStep;

      const vDisplay = this.vRaw + DISPLAY_SHIFT_MV;
      if (this.spikeArmed && vDisplay >= SPIKE_THRESHOLD_DISPLAY_MV) {
        this.spikeArmed = false;
        this.pendingSpikes += 1;
        this.spikeTimesMs.push(this.timeBioMs);
      } else if (!this.spikeArmed && vDisplay <= SPIKE_REARM_DISPLAY_MV) {
        this.spikeArmed = true;
      }
      this.isSpiking = vDisplay >= SPIKE_THRESHOLD_DISPLAY_MV - 12.0;

      this.sampleAccumMs += hStep;
      if (this.sampleAccumMs >= SAMPLE_INTERVAL_MS) {
        this.sampleAccumMs -= SAMPLE_INTERVAL_MS;
        this.history.push({
          t: this.timeBioMs,
          v: vDisplay,
          na: this.gNa,
          k: this.gK,
        });
        if (this.history.length > HISTORY_LENGTH) {
          this.history.shift();
        }
      }
    }

    // Update instantaneous firing rate over a rolling 220 ms biological window
    const windowMs = 220.0;
    while (
      this.spikeTimesMs.length > 0 &&
      this.timeBioMs - this.spikeTimesMs[0] > windowMs
    ) {
      this.spikeTimesMs.shift();
    }
    if (this.spikeTimesMs.length >= 2) {
      const spanMs =
        this.spikeTimesMs[this.spikeTimesMs.length - 1] - this.spikeTimesMs[0];
      const avgRate =
        spanMs > 1 ? ((this.spikeTimesMs.length - 1) / spanMs) * 1000.0 : 0;
      this.firingRateHz = Math.min(180, avgRate);
    } else if (this.spikeTimesMs.length === 1) {
      const ageMs = this.timeBioMs - this.spikeTimesMs[0];
      this.firingRateHz = Math.max(0, 1000.0 / Math.max(ageMs + 35.0, 45.0));
    } else {
      this.firingRateHz *= Math.max(0, 1.0 - clampedDt * 2.5);
    }
  }

  private computeExternalCurrent(dtMs: number): number {
    // Tiny resting membrane ripple (~0.25 uA/cm^2) for living electrophysiological baseline
    let totalI =
      0.28 * Math.sin(this.timeBioMs * 0.17) +
      0.16 * Math.sin(this.timeBioMs * 0.43 + 1.3);

    const alive: SynapticPulse[] = [];
    for (let i = 0; i < this.pulses.length; i++) {
      const p = this.pulses[i];
      if (p.delayMs > 0) {
        p.delayMs -= dtMs;
        alive.push(p);
        continue;
      }
      const t = p.elapsedMs;
      // Alpha-function synaptic waveform peaked sharply at t = tauMs
      const alphaShape =
        t < p.tauMs * 0.35
          ? t / (p.tauMs * 0.35)
          : Math.exp(-(t - p.tauMs * 0.35) / p.tauMs);
      totalI += p.amplitude * alphaShape;
      p.elapsedMs += dtMs;
      if (p.elapsedMs < p.tauMs * 6.5) {
        alive.push(p);
      }
    }
    this.pulses = alive;
    return totalI;
  }

  private derivatives(
    v: number,
    m: number,
    h: number,
    n: number,
    iExt: number,
  ): [number, number, number, number] {
    const u = v - V_REST_RAW;
    const gL = this.demyelinated ? G_L_DEMYELINATED : G_L_HEALTHY;
    const gNa = G_NA_MAX * m * m * m * h;
    const gK = G_K_MAX * n * n * n * n;

    const iNa = gNa * (v - E_NA);
    const iK = gK * (v - E_K);
    const iL = gL * (v - E_L);

    const dv = (iExt - iNa - iK - iL) / CM;
    const dm = alphaM(u) * (1.0 - m) - betaM(u) * m;
    const dh = alphaH(u) * (1.0 - h) - betaH(u) * h;
    const dn = alphaN(u) * (1.0 - n) - betaN(u) * n;
    return [dv, dm, dh, dn];
  }

  private integrateRK2(dtMs: number, iExt: number): void {
    const [dv1, dm1, dh1, dn1] = this.derivatives(
      this.vRaw,
      this.m,
      this.h,
      this.n,
      iExt,
    );

    const half = 0.5 * dtMs;
    const vMid = this.vRaw + dv1 * half;
    const mMid = Math.max(0, Math.min(1, this.m + dm1 * half));
    const hMid = Math.max(0, Math.min(1, this.h + dh1 * half));
    const nMid = Math.max(0, Math.min(1, this.n + dn1 * half));

    const [dv2, dm2, dh2, dn2] = this.derivatives(vMid, mMid, hMid, nMid, iExt);

    this.vRaw = Math.max(-95, Math.min(62, this.vRaw + dv2 * dtMs));
    this.m = Math.max(0, Math.min(1, this.m + dm2 * dtMs));
    this.h = Math.max(0, Math.min(1, this.h + dh2 * dtMs));
    this.n = Math.max(0, Math.min(1, this.n + dn2 * dtMs));

    this.gNa = G_NA_MAX * this.m * this.m * this.m * this.h;
    this.gK = G_K_MAX * this.n * this.n * this.n * this.n;
  }

  public getTelemetry(): NeuronTelemetry {
    return {
      membranePotentialMv: this.vRaw + DISPLAY_SHIFT_MV,
      sodiumConductance: this.gNa,
      potassiumConductance: this.gK,
      isSpiking: this.isSpiking,
      firingRateHz: this.firingRateHz,
      demyelinated: this.demyelinated,
      conductionVelocityMs: this.demyelinated ? 4.0 : 80.0,
      history: this.history.slice(),
    };
  }
}
