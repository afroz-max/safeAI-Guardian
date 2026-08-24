// Web Audio API Synthesizer for Emergency Siren & Web Speech API TTS

class AudioAlertSystem {
  private audioCtx: AudioContext | null = null;
  private oscillator1: OscillatorNode | null = null;
  private oscillator2: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;
  private isAlarmPlaying = false;

  private initContext() {
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  public playEmergencySiren() {
    try {
      this.initContext();
      if (!this.audioCtx || this.isAlarmPlaying) return;

      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.setValueAtTime(0.3, this.audioCtx.currentTime);
      this.gainNode.connect(this.audioCtx.destination);

      this.oscillator1 = this.audioCtx.createOscillator();
      this.oscillator1.type = 'sawtooth';
      this.oscillator1.frequency.setValueAtTime(750, this.audioCtx.currentTime);

      this.oscillator2 = this.audioCtx.createOscillator();
      this.oscillator2.type = 'square';
      this.oscillator2.frequency.setValueAtTime(950, this.audioCtx.currentTime);

      // Modulate frequency to create alarming wail
      const lfo = this.audioCtx.createOscillator();
      const lfoGain = this.audioCtx.createGain();
      lfo.frequency.value = 2.5; // 2.5 Hz siren sweep
      lfoGain.gain.value = 350;

      lfo.connect(this.oscillator1.frequency);
      lfo.connect(this.oscillator2.frequency);

      this.oscillator1.connect(this.gainNode);
      this.oscillator2.connect(this.gainNode);

      lfo.start();
      this.oscillator1.start();
      this.oscillator2.start();

      this.isAlarmPlaying = true;
    } catch (err) {
      console.warn('Audio alarm synthesis error:', err);
    }
  }

  public stopEmergencySiren() {
    try {
      if (this.oscillator1) {
        this.oscillator1.stop();
        this.oscillator1.disconnect();
        this.oscillator1 = null;
      }
      if (this.oscillator2) {
        this.oscillator2.stop();
        this.oscillator2.disconnect();
        this.oscillator2 = null;
      }
      this.isAlarmPlaying = false;
    } catch (err) {
      console.warn('Stop alarm error:', err);
      this.isAlarmPlaying = false;
    }
  }

  public isAlarmActive(): boolean {
    return this.isAlarmPlaying;
  }

  public playDiscreetChirp() {
    try {
      this.initContext();
      if (!this.audioCtx) return;

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, this.audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(800, this.audioCtx.currentTime + 0.15);

      gain.gain.setValueAtTime(0.1, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.15);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.15);
    } catch (e) {
      // ignore
    }
  }

  public speak(text: string, language: 'en' | 'te' | 'hi' = 'en') {
    if (!('speechSynthesis' in window)) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    
    // Choose appropriate voice
    const langCodes: Record<string, string> = {
      en: 'en-US',
      te: 'te-IN',
      hi: 'hi-IN',
    };

    utterance.lang = langCodes[language] || 'en-US';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    window.speechSynthesis.speak(utterance);
  }
}

export const audioAlert = new AudioAlertSystem();
