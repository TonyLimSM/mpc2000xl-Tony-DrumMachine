/**
 * AudioEngine.js
 * Core Web Audio API engine for MPC2000XL
 * Manages AudioContext, master routing, and timing coordination
 */

class AudioEngine {
  constructor() {
    this.audioContext = null;
    this.masterGainNode = null;
    this.analyserNode = null;
    this.isInitialized = false;
  }

  /**
   * Initialize the audio engine
   * Must be called after a user gesture due to browser autoplay policies
   */
  initialize() {
    if (this.isInitialized) {
      console.warn('AudioEngine already initialized');
      return;
    }

    // Create AudioContext
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.audioContext = new AudioContextClass({
      latencyHint: 'interactive', // Optimize for low latency
      sampleRate: 48000 // Explicitly set sample rate
    });

    // Create master gain node
    this.masterGainNode = this.audioContext.createGain();
    this.masterGainNode.gain.value = 0.8; // Default master volume

    // Create analyser for visualizations
    this.analyserNode = this.audioContext.createAnalyser();
    this.analyserNode.fftSize = 2048;

    // Chain: masterGain -> analyser -> destination
    this.masterGainNode.connect(this.analyserNode);
    this.analyserNode.connect(this.audioContext.destination);

    this.isInitialized = true;

    console.log(`AudioEngine initialized:
      Sample Rate: ${this.audioContext.sampleRate}Hz
      Base Latency: ${this.audioContext.baseLatency || 'N/A'}s
      State: ${this.audioContext.state}`);
  }

  /**
   * Resume audio context (required after initialization or if suspended)
   * Returns a promise that resolves when context is running
   */
  async resume() {
    if (!this.audioContext) {
      throw new Error('AudioEngine not initialized');
    }

    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
      console.log('AudioContext resumed');
    }

    return this.audioContext.state;
  }

  /**
   * Suspend audio context (pause all audio)
   */
  async suspend() {
    if (this.audioContext && this.audioContext.state === 'running') {
      await this.audioContext.suspend();
      console.log('AudioContext suspended');
    }
  }

  /**
   * Get current audio time (for precise scheduling)
   */
  getCurrentTime() {
    if (!this.audioContext) {
      throw new Error('AudioEngine not initialized');
    }
    return this.audioContext.currentTime;
  }

  /**
   * Set master volume
   * @param {number} value - Volume level (0.0 to 1.0)
   */
  setMasterVolume(value) {
    if (this.masterGainNode) {
      const clampedValue = Math.max(0, Math.min(1, value));
      this.masterGainNode.gain.setValueAtTime(
        clampedValue,
        this.audioContext.currentTime
      );
    }
  }

  /**
   * Get master volume
   * @returns {number} Current master volume (0.0 to 1.0)
   */
  getMasterVolume() {
    return this.masterGainNode ? this.masterGainNode.gain.value : 0;
  }

  /**
   * Get analyser data for visualizations
   * @returns {Uint8Array} Time domain data
   */
  getAnalyserData() {
    if (!this.analyserNode) return null;

    const bufferLength = this.analyserNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    this.analyserNode.getByteTimeDomainData(dataArray);
    return dataArray;
  }

  /**
   * Get frequency data for visualizations
   * @returns {Uint8Array} Frequency domain data
   */
  getFrequencyData() {
    if (!this.analyserNode) return null;

    const bufferLength = this.analyserNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    this.analyserNode.getByteFrequencyData(dataArray);
    return dataArray;
  }

  /**
   * Cleanup and close audio context
   */
  async close() {
    if (this.audioContext) {
      await this.audioContext.close();
      this.isInitialized = false;
      console.log('AudioEngine closed');
    }
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AudioEngine;
}
