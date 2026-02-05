/**
 * SamplePad.js
 * Individual pad with sample triggering and audio routing
 * Handles playback, pitch shifting, volume, pan, and effects routing
 */

class SamplePad {
  constructor(padId, audioEngine, masterOutput) {
    this.padId = padId;
    this.audioEngine = audioEngine;
    this.audioContext = audioEngine.audioContext;

    // Audio Buffer
    this.audioBuffer = null;
    this.sampleId = null;

    // Audio nodes for this pad
    this.gainNode = this.audioContext.createGain();
    this.panNode = this.audioContext.createStereoPanner();

    // Active sources (for polyphony)
    this.activeSources = new Set();

    // Pad settings
    this.volume = 1.0;
    this.pan = 0;
    this.pitch = 0; // Semitones (-12 to +12)
    this.startPoint = 0; // 0-1
    this.endPoint = 1; // 0-1
    this.loopEnabled = false;
    this.mute = false;
    this.solo = false;

    // Setup audio routing
    this.setupAudioRouting(masterOutput);
  }

  /**
   * Setup audio node routing
   * @param {AudioNode} masterOutput - Master output to connect to
   */
  setupAudioRouting(masterOutput) {
    // Routing: sources -> gainNode -> panNode -> masterOutput
    this.gainNode.gain.value = this.volume;
    this.panNode.pan.value = this.pan;

    this.gainNode.connect(this.panNode);
    this.panNode.connect(masterOutput);
  }

  /**
   * Load an AudioBuffer into this pad
   * @param {AudioBuffer} audioBuffer
   * @param {string} sampleId
   */
  loadSample(audioBuffer, sampleId) {
    // Stop any currently playing sounds
    this.stopAll();

    this.audioBuffer = audioBuffer;
    this.sampleId = sampleId;

    console.log(`Pad ${this.padId}: Loaded sample ${sampleId} (${audioBuffer.duration.toFixed(2)}s)`);
  }

  /**
   * Trigger pad (play sample)
   * @param {number} velocity - Velocity (0.0 to 1.0)
   * @param {number} when - When to play (audioContext time), default is now
   * @returns {AudioBufferSourceNode|null} The source node created
   */
  trigger(velocity = 1.0, when = null) {
    if (!this.audioBuffer || this.mute) {
      return null;
    }

    // Create buffer source
    const source = this.audioContext.createBufferSource();
    source.buffer = this.audioBuffer;

    // Apply pitch shift via playback rate
    const pitchRatio = Math.pow(2, this.pitch / 12);
    source.playbackRate.value = pitchRatio;

    // Apply loop settings
    if (this.loopEnabled) {
      source.loop = true;
      source.loopStart = this.startPoint * this.audioBuffer.duration;
      source.loopEnd = this.endPoint * this.audioBuffer.duration;
    }

    // Calculate velocity-sensitive volume
    const velocityGain = Math.max(0, Math.min(1, velocity)) * this.volume;

    // Create a gain node for this specific trigger (for velocity)
    const triggerGain = this.audioContext.createGain();
    triggerGain.gain.value = velocityGain;

    // Connect: source -> triggerGain -> padGain
    source.connect(triggerGain);
    triggerGain.connect(this.gainNode);

    // Calculate start time and parameters
    const startTime = when !== null ? when : this.audioContext.currentTime;
    const offset = this.startPoint * this.audioBuffer.duration;
    const duration = (this.endPoint - this.startPoint) * this.audioBuffer.duration / pitchRatio;

    // Start playback
    if (this.loopEnabled) {
      source.start(startTime, offset);
    } else {
      source.start(startTime, offset, duration);
    }

    // Track active source
    this.activeSources.add(source);

    // Cleanup on end
    source.onended = () => {
      source.disconnect();
      triggerGain.disconnect();
      this.activeSources.delete(source);
    };

    return source;
  }

  /**
   * Stop all playing sounds from this pad
   */
  stopAll() {
    this.activeSources.forEach(source => {
      try {
        source.stop();
        source.disconnect();
      } catch (e) {
        // Source may already be stopped
      }
    });
    this.activeSources.clear();
  }

  /**
   * Set pad volume
   * @param {number} value - Volume (0.0 to 1.0)
   */
  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, value));
    // Don't update gain directly to preserve velocity sensitivity
    // Volume is applied per-trigger
  }

  /**
   * Set pan position
   * @param {number} value - Pan (-1.0 left to 1.0 right)
   */
  setPan(value) {
    this.pan = Math.max(-1, Math.min(1, value));
    this.panNode.pan.setValueAtTime(this.pan, this.audioContext.currentTime);
  }

  /**
   * Set pitch shift
   * @param {number} semitones - Pitch shift in semitones (-12 to +12)
   */
  setPitch(semitones) {
    this.pitch = Math.max(-12, Math.min(12, semitones));
  }

  /**
   * Set sample start point
   * @param {number} value - Start point (0.0 to 1.0)
   */
  setStartPoint(value) {
    this.startPoint = Math.max(0, Math.min(1, value));
    if (this.startPoint >= this.endPoint) {
      this.endPoint = Math.min(1, this.startPoint + 0.01);
    }
  }

  /**
   * Set sample end point
   * @param {number} value - End point (0.0 to 1.0)
   */
  setEndPoint(value) {
    this.endPoint = Math.max(0, Math.min(1, value));
    if (this.endPoint <= this.startPoint) {
      this.startPoint = Math.max(0, this.endPoint - 0.01);
    }
  }

  /**
   * Set loop enabled
   * @param {boolean} enabled
   */
  setLoopEnabled(enabled) {
    this.loopEnabled = enabled;
  }

  /**
   * Set mute state
   * @param {boolean} muted
   */
  setMute(muted) {
    this.mute = muted;
    if (muted) {
      this.stopAll();
    }
  }

  /**
   * Set solo state
   * @param {boolean} soloed
   */
  setSolo(soloed) {
    this.solo = soloed;
  }

  /**
   * Check if pad has a sample loaded
   * @returns {boolean}
   */
  hasSample() {
    return this.audioBuffer !== null;
  }

  /**
   * Clear sample from pad
   */
  clearSample() {
    this.stopAll();
    this.audioBuffer = null;
    this.sampleId = null;
  }

  /**
   * Get pad state as object
   * @returns {Object}
   */
  getState() {
    return {
      padId: this.padId,
      sampleId: this.sampleId,
      volume: this.volume,
      pan: this.pan,
      pitch: this.pitch,
      startPoint: this.startPoint,
      endPoint: this.endPoint,
      loopEnabled: this.loopEnabled,
      mute: this.mute,
      solo: this.solo,
      hasSample: this.hasSample()
    };
  }

  /**
   * Disconnect all audio nodes
   */
  disconnect() {
    this.stopAll();
    this.gainNode.disconnect();
    this.panNode.disconnect();
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SamplePad;
}
