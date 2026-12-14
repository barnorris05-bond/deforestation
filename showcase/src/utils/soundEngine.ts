import { sceneStore } from "@/state/sceneStore";
import { clamp } from "@/utils/math";

class OrbitalSoundEngine {
  private ctx: AudioContext | null = null;
  private droneOsc: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private rafId: number | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public startDrone(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.masterGain) {
      this.filter = ctx.createBiquadFilter();
      this.filter.type = "lowpass";
      this.filter.frequency.value = 110;
      this.filter.Q.value = 2.4;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 0.0001;

      this.droneOsc = ctx.createOscillator();
      this.droneOsc.type = "sawtooth";
      this.droneOsc.frequency.value = 52;

      this.subOsc = ctx.createOscillator();
      this.subOsc.type = "sine";
      this.subOsc.frequency.value = 26;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.55;

      this.droneOsc.connect(this.filter);
      this.subOsc.connect(subGain);
      subGain.connect(this.filter);
      this.filter.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      this.droneOsc.start();
      this.subOsc.start();
    }

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.055, now, 0.25);
    sceneStore.audioEnabled = true;
    this.startModulationLoop();
  }

  public stopDrone(): void {
    sceneStore.audioEnabled = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.18);
    }
  }

  public toggle(): boolean {
    if (sceneStore.audioEnabled) {
      this.stopDrone();
      return false;
    }
    this.startDrone();
    this.playTick(1180);
    return true;
  }

  public playTick(freq = 1350): void {
    if (!sceneStore.audioEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.68, now + 0.045);

    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  private startModulationLoop(): void {
    if (this.rafId !== null) return;
    const update = () => {
      if (!sceneStore.audioEnabled || !this.ctx || !this.filter) {
        this.rafId = null;
        return;
      }
      const speed = clamp(Math.abs(sceneStore.scrollVelocity), 0, 45);
      const targetCutoff = 95 + speed * 14 + sceneStore.scrollProgress * 65;
      this.filter.frequency.setTargetAtTime(
        clamp(targetCutoff, 85, 620),
        this.ctx.currentTime,
        0.08
      );
      this.rafId = requestAnimationFrame(update);
    };
    this.rafId = requestAnimationFrame(update);
  }

  public dispose(): void {
    this.stopDrone();
    if (this.droneOsc) {
      try {
        this.droneOsc.stop();
      } catch {
        // Ignore already stopped oscillator
      }
      this.droneOsc.disconnect();
      this.droneOsc = null;
    }
    if (this.subOsc) {
      try {
        this.subOsc.stop();
      } catch {
        // Ignore already stopped oscillator
      }
      this.subOsc.disconnect();
      this.subOsc = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.filter = null;
    this.masterGain = null;
  }
}

export const soundEngine = new OrbitalSoundEngine();
