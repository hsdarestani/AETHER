import type { InstrumentId } from '../types';

const midiToHz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
const scaleNotes = [0, 2, 4, 7, 9];

export class AudioEngine {
  context: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private thereminOsc: OscillatorNode | null = null;
  private thereminGain: GainNode | null = null;
  private conductorTimer: number | null = null;
  private conductorStep = 0;
  private active = false;

  async unlock() {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'interactive' });
      this.master = this.context.createGain();
      this.master.gain.value = 0.62;
      this.compressor = this.context.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 8;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.18;
      this.master.connect(this.compressor).connect(this.context.destination);
    }
    if (this.context.state !== 'running') await this.context.resume();
    this.active = true;
  }

  suspend() { this.context?.suspend(); this.active = false; }
  get isActive() { return this.active && this.context?.state === 'running'; }
  setOutput(value: number) { if (this.master) this.master.gain.setTargetAtTime(value, this.context!.currentTime, 0.02); }

  private envelope(gain: GainNode, at: number, attack = 0.008, decay = 0.18, sustain = 0.2, release = 0.22, peak = 0.3) {
    gain.gain.cancelScheduledValues(at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * sustain), at + attack + decay);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay + release);
  }

  note(midi: number, velocity = 0.7, instrument: InstrumentId = 'piano', duration = 0.5) {
    if (!this.context || !this.master) return;
    const at = this.context.currentTime;
    const frequency = midiToHz(midi);
    if (instrument === 'strings') return this.pluckedString(frequency, velocity, duration);
    if (instrument === 'drums') return this.percussion(midi, velocity);
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    const filter = this.context.createBiquadFilter();
    osc.type = instrument === 'synth' ? 'sawtooth' : instrument === 'conductor' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(frequency, at);
    filter.type = 'lowpass';
    filter.frequency.value = instrument === 'synth' ? 1200 + velocity * 4200 : 5000;
    filter.Q.value = 0.9;
    osc.connect(filter).connect(gain).connect(this.master);
    this.envelope(gain, at, instrument === 'synth' ? 0.025 : 0.006, 0.13, 0.3, duration, 0.23 * velocity);
    osc.start(at);
    osc.stop(at + duration + 0.5);
  }

  private pluckedString(frequency: number, velocity: number, duration: number) {
    if (!this.context || !this.master) return;
    const at = this.context.currentTime;
    const noise = this.context.createBufferSource();
    const buffer = this.context.createBuffer(1, this.context.sampleRate * 0.12, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.8);
    noise.buffer = buffer;
    const delay = this.context.createDelay(1);
    delay.delayTime.value = Math.min(0.08, 1 / frequency);
    const feedback = this.context.createGain();
    feedback.gain.value = 0.47;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(6000, frequency * 5 + velocity * 2400);
    const gain = this.context.createGain();
    gain.gain.value = 0.0001;
    noise.connect(filter).connect(delay).connect(feedback).connect(delay);
    delay.connect(gain).connect(this.master);
    gain.gain.setValueAtTime(0.22 * velocity, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.35, duration));
    noise.start(at);
    noise.stop(at + 0.13);
  }

  private percussion(kind: number, velocity: number) {
    if (!this.context || !this.master) return;
    const at = this.context.currentTime;
    const gain = this.context.createGain();
    const filter = this.context.createBiquadFilter();
    const osc = this.context.createOscillator();
    if (kind === 36) {
      osc.type = 'sine'; osc.frequency.setValueAtTime(140, at); osc.frequency.exponentialRampToValueAtTime(48, at + 0.16);
      filter.type = 'lowpass'; filter.frequency.value = 240;
    } else if (kind === 42 || kind === 46) {
      osc.type = 'square'; osc.frequency.value = 4200; filter.type = 'highpass'; filter.frequency.value = kind === 46 ? 2800 : 5000;
    } else {
      osc.type = 'triangle'; osc.frequency.setValueAtTime(210, at); osc.frequency.exponentialRampToValueAtTime(90, at + 0.08);
      filter.type = 'bandpass'; filter.frequency.value = 1400;
    }
    osc.connect(filter).connect(gain).connect(this.master);
    this.envelope(gain, at, 0.002, kind === 36 ? 0.12 : 0.04, 0.15, kind === 36 ? 0.24 : 0.12, 0.32 * velocity);
    osc.start(at); osc.stop(at + 0.5);
  }

  updateTheremin(pitch: number, volume: number, vibrato = 0) {
    if (!this.context || !this.master) return;
    const at = this.context.currentTime;
    if (!this.thereminOsc) {
      this.thereminOsc = this.context.createOscillator();
      this.thereminGain = this.context.createGain();
      this.thereminOsc.type = 'sine';
      this.thereminGain.gain.value = 0.0001;
      this.thereminOsc.connect(this.thereminGain).connect(this.master);
      this.thereminOsc.start();
    }
    this.thereminOsc.frequency.setTargetAtTime(pitch, at, 0.025);
    this.thereminOsc.detune.setTargetAtTime(vibrato * 18, at, 0.05);
    this.thereminGain!.gain.setTargetAtTime(Math.max(0.0001, volume * 0.22), at, 0.045);
  }

  stopTheremin() { if (this.thereminGain && this.context) this.thereminGain.gain.setTargetAtTime(0.0001, this.context.currentTime, 0.04); }

  startConductor(tempo = 92, intensity = 0.6) {
    if (this.conductorTimer !== null) return;
    const tick = () => {
      const root = 48 + [0, 5, 7, 3][this.conductorStep % 4];
      this.note(root, intensity, 'conductor', 0.55);
      if (this.conductorStep % 2 === 0) this.note(root + 12 + scaleNotes[this.conductorStep % scaleNotes.length], intensity * 0.6, 'conductor', 0.35);
      this.conductorStep++;
    };
    tick();
    this.conductorTimer = window.setInterval(tick, 60000 / tempo);
  }

  stopConductor() { if (this.conductorTimer !== null) { window.clearInterval(this.conductorTimer); this.conductorTimer = null; } }
}
