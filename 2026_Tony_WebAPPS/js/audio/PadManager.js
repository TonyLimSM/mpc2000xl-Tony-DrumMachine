/**
 * PadManager.js
 * Manages all 16 sample pads
 * Coordinates pad triggering, sample assignment, and solo/mute logic
 */

class PadManager {
  constructor(audioEngine, sampleManager, eventBus) {
    this.audioEngine = audioEngine;
    this.sampleManager = sampleManager;
    this.eventBus = eventBus;

    // Create 16 pads
    this.pads = [];
    this.numPads = 16;

    this.initializePads();
  }

  /**
   * Initialize all 16 pads
   */
  initializePads() {
    const masterOutput = this.audioEngine.masterGainNode;

    for (let i = 0; i < this.numPads; i++) {
      const pad = new SamplePad(i, this.audioEngine, masterOutput);
      this.pads.push(pad);
    }

    console.log(`PadManager: Initialized ${this.numPads} pads`);
  }

  /**
   * Get pad by index
   * @param {number} index - Pad index (0-15)
   * @returns {SamplePad|null}
   */
  getPad(index) {
    if (index >= 0 && index < this.numPads) {
      return this.pads[index];
    }
    return null;
  }

  /**
   * Trigger a pad
   * @param {number} padIndex - Pad index (0-15)
   * @param {number} velocity - Velocity (0.0 to 1.0)
   * @param {number} when - When to trigger (audioContext time)
   * @param {boolean} fromSequencer - True if triggered by sequencer (not user)
   * @returns {AudioBufferSourceNode|null}
   */
  triggerPad(padIndex, velocity = 1.0, when = null, fromSequencer = false) {
    const pad = this.getPad(padIndex);
    if (!pad) {
      return null;
    }

    // Handle solo logic
    const anySolo = this.pads.some(p => p.solo);
    if (anySolo && !pad.solo) {
      return null; // Don't trigger if another pad is soloed
    }

    const source = pad.trigger(velocity, when);

    if (source && this.eventBus) {
      this.eventBus.emit('pad-triggered', {
        padIndex,
        velocity,
        time: when || this.audioEngine.getCurrentTime(),
        fromSequencer  // Flag to indicate source of trigger
      });
    }

    return source;
  }

  /**
   * Load sample into a pad
   * @param {number} padIndex - Pad index (0-15)
   * @param {string} sampleId - Sample ID from SampleManager
   * @returns {boolean} Success
   */
  loadSampleToPad(padIndex, sampleId) {
    const pad = this.getPad(padIndex);
    if (!pad) {
      return false;
    }

    const audioBuffer = this.sampleManager.getSample(sampleId);
    if (!audioBuffer) {
      console.error(`Sample ${sampleId} not found`);
      return false;
    }

    pad.loadSample(audioBuffer, sampleId);

    if (this.eventBus) {
      this.eventBus.emit('pad-sample-loaded', {
        padIndex,
        sampleId
      });
    }

    return true;
  }

  /**
   * Load sample file to next empty pad
   * @param {File} file - Audio file
   * @returns {Promise<number>} Pad index where sample was loaded, or -1 if no empty pad
   */
  async loadFileToNextEmptyPad(file) {
    const emptyPadIndex = this.findEmptyPad();
    if (emptyPadIndex === -1) {
      throw new Error('No empty pads available');
    }

    try {
      const { sampleId } = await this.sampleManager.loadFromFile(file);
      this.loadSampleToPad(emptyPadIndex, sampleId);
      return emptyPadIndex;
    } catch (error) {
      console.error('Failed to load file to pad:', error);
      throw error;
    }
  }

  /**
   * Find first empty pad
   * @returns {number} Pad index, or -1 if no empty pad found
   */
  findEmptyPad() {
    for (let i = 0; i < this.numPads; i++) {
      if (!this.pads[i].hasSample()) {
        return i;
      }
    }
    return -1;
  }

  /**
   * Clear sample from pad
   * @param {number} padIndex
   */
  clearPad(padIndex) {
    const pad = this.getPad(padIndex);
    if (pad) {
      pad.clearSample();

      if (this.eventBus) {
        this.eventBus.emit('pad-cleared', { padIndex });
      }
    }
  }

  /**
   * Clear all pads
   */
  clearAllPads() {
    this.pads.forEach((pad, index) => {
      pad.clearSample();
    });

    if (this.eventBus) {
      this.eventBus.emit('pads-cleared');
    }
  }

  /**
   * Stop all sounds from all pads
   */
  stopAll() {
    this.pads.forEach(pad => pad.stopAll());
  }

  /**
   * Set mute for a pad
   * @param {number} padIndex
   * @param {boolean} muted
   */
  setMute(padIndex, muted) {
    const pad = this.getPad(padIndex);
    if (pad) {
      pad.setMute(muted);

      if (this.eventBus) {
        this.eventBus.emit('pad-mute-changed', { padIndex, muted });
      }
    }
  }

  /**
   * Set solo for a pad
   * @param {number} padIndex
   * @param {boolean} soloed
   */
  setSolo(padIndex, soloed) {
    const pad = this.getPad(padIndex);
    if (pad) {
      pad.setSolo(soloed);

      if (this.eventBus) {
        this.eventBus.emit('pad-solo-changed', { padIndex, soloed });
      }
    }
  }

  /**
   * Clear all solo states
   */
  clearAllSolo() {
    this.pads.forEach((pad, index) => {
      pad.setSolo(false);
    });

    if (this.eventBus) {
      this.eventBus.emit('all-solo-cleared');
    }
  }

  /**
   * Set volume for a pad
   * @param {number} padIndex
   * @param {number} volume - Volume (0.0 to 1.0)
   */
  setVolume(padIndex, volume) {
    const pad = this.getPad(padIndex);
    if (pad) {
      pad.setVolume(volume);
    }
  }

  /**
   * Set pan for a pad
   * @param {number} padIndex
   * @param {number} pan - Pan (-1.0 to 1.0)
   */
  setPan(padIndex, pan) {
    const pad = this.getPad(padIndex);
    if (pad) {
      pad.setPan(pan);
    }
  }

  /**
   * Set pitch for a pad
   * @param {number} padIndex
   * @param {number} semitones - Pitch shift in semitones
   */
  setPitch(padIndex, semitones) {
    const pad = this.getPad(padIndex);
    if (pad) {
      pad.setPitch(semitones);
    }
  }

  /**
   * Get state of all pads
   * @returns {Object[]} Array of pad states
   */
  getAllPadStates() {
    return this.pads.map(pad => pad.getState());
  }

  /**
   * Get number of loaded pads
   * @returns {number}
   */
  getLoadedPadCount() {
    return this.pads.filter(pad => pad.hasSample()).length;
  }

  /**
   * Check if any pads are soloed
   * @returns {boolean}
   */
  hasAnySolo() {
    return this.pads.some(pad => pad.solo);
  }

  /**
   * Disconnect all pads
   */
  disconnect() {
    this.pads.forEach(pad => pad.disconnect());
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PadManager;
}
