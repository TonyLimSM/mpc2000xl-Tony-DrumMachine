/**
 * Sequencer.js
 * High-precision sequencer using Web Audio clock
 * Handles pattern playback, recording, and timing
 */

class Sequencer {
  constructor(audioEngine, padManager, eventBus, stateManager) {
    this.audioEngine = audioEngine;
    this.padManager = padManager;
    this.eventBus = eventBus;
    this.stateManager = stateManager;

    // Timing
    this.bpm = 120;
    this.subdivision = 16; // 16th notes per pattern

    // Playback state
    this.isPlaying = false;
    this.currentStep = 0;

    // Recording state
    this.isRecording = false;
    this.recordingStartTime = null;
    this.quantizeMode = 'quantize'; // 'off', 'quantize', 'humanize', 'swing'
    this.quantizeAmount = 50; // 0-100 (for humanize/swing intensity)
    this.quantizeValue = 16; // 16th note quantization

    // Scheduling (Web Audio clock-based)
    this.scheduleAheadTime = 0.1; // Schedule 100ms ahead
    this.lookahead = 25; // Check every 25ms
    this.nextNoteTime = 0;
    this.timerID = null;

    // Pattern management
    this.patterns = new Map();
    this.currentPatternId = null;

    // Create default pattern
    this.createPattern('default', 'Pattern 1', 16);
    this.setCurrentPattern('default');

    // Subscribe to pad triggers for recording
    if (this.eventBus) {
      this.eventBus.subscribe('pad-triggered', (data) => {
        this.handlePadTriggerForRecording(data);
      });
    }
  }

  /**
   * Create a new pattern
   * @param {string} id
   * @param {string} name
   * @param {number} length
   * @returns {Pattern}
   */
  createPattern(id, name, length = 16) {
    const pattern = new Pattern(id, name, length);
    this.patterns.set(id, pattern);
    return pattern;
  }

  /**
   * Get pattern by ID
   * @param {string} id
   * @returns {Pattern|null}
   */
  getPattern(id) {
    return this.patterns.get(id) || null;
  }

  /**
   * Get current pattern
   * @returns {Pattern|null}
   */
  getCurrentPattern() {
    return this.currentPatternId ? this.patterns.get(this.currentPatternId) : null;
  }

  /**
   * Set current pattern
   * @param {string} patternId
   */
  setCurrentPattern(patternId) {
    if (this.patterns.has(patternId)) {
      this.currentPatternId = patternId;

      if (this.eventBus) {
        this.eventBus.emit('pattern-changed', { patternId });
      }
    }
  }

  /**
   * Start playback
   */
  start() {
    if (this.isPlaying) {
      return;
    }

    this.isPlaying = true;
    this.currentStep = 0;
    this.nextNoteTime = this.audioEngine.getCurrentTime();

    this.schedule();

    if (this.eventBus) {
      this.eventBus.emit('sequencer-started', { bpm: this.bpm });
    }

    console.log('Sequencer started');
  }

  /**
   * Stop playback
   */
  stop() {
    if (!this.isPlaying) {
      return;
    }

    this.isPlaying = false;
    this.currentStep = 0;

    if (this.timerID) {
      clearTimeout(this.timerID);
      this.timerID = null;
    }

    // Stop recording if active
    if (this.isRecording) {
      this.stopRecording();
    }

    if (this.eventBus) {
      this.eventBus.emit('sequencer-stopped');
    }

    console.log('Sequencer stopped');
  }

  /**
   * Main scheduling loop (Web Audio clock-based)
   */
  schedule() {
    const currentTime = this.audioEngine.getCurrentTime();

    // Schedule all notes that need to play before next interval
    while (this.nextNoteTime < currentTime + this.scheduleAheadTime) {
      this.scheduleNote(this.currentStep, this.nextNoteTime);
      this.advanceStep();
    }

    // Continue scheduling if playing
    if (this.isPlaying) {
      this.timerID = setTimeout(() => this.schedule(), this.lookahead);
    }
  }

  /**
   * Schedule a single step
   * @param {number} step - Step number to schedule
   * @param {number} time - Web Audio time to schedule at
   */
  scheduleNote(step, time) {
    const pattern = this.getCurrentPattern();
    if (!pattern) {
      return;
    }

    // Get all events at this step
    const events = pattern.getEventsAtStep(step);

    // Trigger each event
    events.forEach(event => {
      const adjustedTime = time + (event.microTiming || 0) * this.getStepDuration();
      // Pass fromSequencer=true to prevent recording these triggered events
      this.padManager.triggerPad(event.padIndex, event.velocity, adjustedTime, true);
    });

    // Emit step event for UI update (use setTimeout to sync with actual playback)
    const msUntilStep = (time - this.audioEngine.getCurrentTime()) * 1000;
    setTimeout(() => {
      if (this.eventBus) {
        this.eventBus.emit('sequencer-step', {
          step,
          time,
          hasEvents: events.length > 0
        });
      }
    }, Math.max(0, msUntilStep));
  }

  /**
   * Advance to next step
   */
  advanceStep() {
    const pattern = this.getCurrentPattern();
    const patternLength = pattern ? pattern.length : this.subdivision;

    const stepDuration = this.getStepDuration();
    this.nextNoteTime += stepDuration;

    this.currentStep = (this.currentStep + 1) % patternLength;
  }

  /**
   * Get duration of one step in seconds
   * @returns {number}
   */
  getStepDuration() {
    const secondsPerBeat = 60.0 / this.bpm;
    const secondsPerSubdivision = secondsPerBeat / (this.subdivision / 4);
    return secondsPerSubdivision;
  }

  /**
   * Set BPM
   * @param {number} bpm - Beats per minute (60-240)
   */
  setBPM(bpm) {
    this.bpm = Math.max(60, Math.min(240, bpm));

    if (this.eventBus) {
      this.eventBus.emit('bpm-changed', { bpm: this.bpm });
    }

    if (this.stateManager) {
      this.stateManager.set('sequencer.bpm', this.bpm);
    }

    console.log(`BPM set to ${this.bpm}`);
  }

  /**
   * Start recording
   */
  startRecording() {
    if (this.isRecording) {
      return;
    }

    this.isRecording = true;
    this.recordingStartTime = this.audioEngine.getCurrentTime();

    // Start playback if not already playing
    if (!this.isPlaying) {
      this.start();
    }

    if (this.eventBus) {
      this.eventBus.emit('recording-started');
    }

    console.log('Recording started');
  }

  /**
   * Stop recording
   */
  stopRecording() {
    if (!this.isRecording) {
      return;
    }

    this.isRecording = false;
    this.recordingStartTime = null;

    if (this.eventBus) {
      this.eventBus.emit('recording-stopped');
    }

    console.log('Recording stopped');
  }

  /**
   * Handle pad trigger for recording
   * @param {Object} data - Trigger data {padIndex, velocity, time, fromSequencer}
   */
  handlePadTriggerForRecording(data) {
    if (!this.isRecording || !this.recordingStartTime) {
      return;
    }

    // IMPORTANT: Don't record events triggered by the sequencer itself
    // Only record user-triggered events (mouse, keyboard)
    if (data.fromSequencer) {
      return;
    }

    const pattern = this.getCurrentPattern();
    if (!pattern) {
      return;
    }

    // Calculate time offset from start of recording
    const currentTime = this.audioEngine.getCurrentTime();
    const timeOffset = currentTime - this.recordingStartTime;

    // Convert time to step position
    let stepPosition = this.timeToStep(timeOffset);

    // Wrap to pattern length
    const patternLength = pattern.length;
    stepPosition = stepPosition % patternLength;

    // Apply quantization based on mode
    const { step, microTiming } = this.applyQuantization(stepPosition, patternLength);

    // Add event to pattern (NOTE: Pattern supports multiple events at same step for polyphony)
    pattern.addEvent({
      step,
      padIndex: data.padIndex,
      velocity: data.velocity,
      microTiming
    });

    if (this.eventBus) {
      this.eventBus.emit('event-recorded', { step, padIndex: data.padIndex });
    }
  }

  /**
   * Convert time to step position
   * @param {number} timeInSeconds
   * @returns {number} Step position (can be fractional)
   */
  timeToStep(timeInSeconds) {
    const stepDuration = this.getStepDuration();
    return timeInSeconds / stepDuration;
  }

  /**
   * Clear current pattern
   */
  clearPattern() {
    const pattern = this.getCurrentPattern();
    if (pattern) {
      pattern.clear();

      if (this.eventBus) {
        this.eventBus.emit('pattern-cleared');
      }
    }
  }

  /**
   * Apply quantization to a step position
   * @param {number} stepPosition - Raw step position (fractional)
   * @param {number} patternLength - Pattern length
   * @returns {Object} {step, microTiming}
   */
  applyQuantization(stepPosition, patternLength) {
    let step = Math.floor(stepPosition);
    let microTiming = stepPosition - step;

    switch (this.quantizeMode) {
      case 'off':
        // No quantization - preserve exact timing
        step = step % patternLength;
        break;

      case 'quantize':
        // Snap to grid
        const quantizeGrid = patternLength / this.quantizeValue;
        const quantizedPosition = Math.round(stepPosition / quantizeGrid) * quantizeGrid;
        step = Math.floor(quantizedPosition) % patternLength;
        microTiming = 0;
        break;

      case 'humanize':
        // Quantize but add slight random variation
        const humanizeGrid = patternLength / this.quantizeValue;
        const quantizedPos = Math.round(stepPosition / humanizeGrid) * humanizeGrid;
        step = Math.floor(quantizedPos) % patternLength;

        // Add random variation based on amount (0-100%)
        const variationAmount = (this.quantizeAmount / 100) * 0.5; // Max 50% of step
        const randomVariation = (Math.random() - 0.5) * variationAmount;
        microTiming = randomVariation;
        break;

      case 'swing':
        // Apply swing/shuffle to even steps
        const swingGrid = patternLength / this.quantizeValue;
        let swingPos = Math.round(stepPosition / swingGrid) * swingGrid;
        const swingStep = Math.floor(swingPos);

        // Apply swing to every other 16th note
        if (swingStep % 2 === 1) {
          // Odd steps get delayed (swing amount 0-100% = 0-33% delay)
          const swingDelay = (this.quantizeAmount / 100) * 0.33;
          microTiming = swingDelay;
        } else {
          microTiming = 0;
        }

        step = swingStep % patternLength;
        break;

      default:
        step = step % patternLength;
    }

    return { step, microTiming };
  }

  /**
   * Set quantization mode
   * @param {string} mode - 'off', 'quantize', 'humanize', 'swing'
   */
  setQuantizeMode(mode) {
    if (['off', 'quantize', 'humanize', 'swing'].includes(mode)) {
      this.quantizeMode = mode;

      if (this.eventBus) {
        this.eventBus.emit('quantize-mode-changed', { mode: this.quantizeMode });
      }

      console.log(`Quantize mode set to ${mode}`);
    }
  }

  /**
   * Set quantization amount (for humanize/swing)
   * @param {number} amount - Amount 0-100
   */
  setQuantizeAmount(amount) {
    this.quantizeAmount = Math.max(0, Math.min(100, amount));

    if (this.eventBus) {
      this.eventBus.emit('quantize-amount-changed', { amount: this.quantizeAmount });
    }
  }

  /**
   * Set quantization value
   * @param {number} value - Quantization grid (4, 8, 16, 32)
   */
  setQuantizeValue(value) {
    this.quantizeValue = value;

    if (this.eventBus) {
      this.eventBus.emit('quantize-value-changed', { value: this.quantizeValue });
    }
  }

  /**
   * Get sequencer state
   * @returns {Object}
   */
  getState() {
    return {
      bpm: this.bpm,
      isPlaying: this.isPlaying,
      isRecording: this.isRecording,
      currentStep: this.currentStep,
      currentPatternId: this.currentPatternId,
      quantizeEnabled: this.quantizeEnabled,
      quantizeValue: this.quantizeValue,
      patterns: Array.from(this.patterns.values()).map(p => p.toJSON())
    };
  }

  /**
   * Load state
   * @param {Object} state
   */
  loadState(state) {
    if (state.bpm) this.setBPM(state.bpm);
    if (state.quantizeEnabled !== undefined) this.quantizeEnabled = state.quantizeEnabled;
    if (state.quantizeValue) this.quantizeValue = state.quantizeValue;

    // Load patterns
    if (state.patterns && Array.isArray(state.patterns)) {
      this.patterns.clear();
      state.patterns.forEach(patternData => {
        const pattern = Pattern.fromJSON(patternData);
        this.patterns.set(pattern.id, pattern);
      });
    }

    if (state.currentPatternId && this.patterns.has(state.currentPatternId)) {
      this.setCurrentPattern(state.currentPatternId);
    }
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Sequencer;
}
