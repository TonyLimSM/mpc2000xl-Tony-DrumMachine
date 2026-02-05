/**
 * Pattern.js
 * Pattern storage with events (note-on triggers)
 * Stores step-based sequencer data
 */

class Pattern {
  constructor(id, name = 'New Pattern', length = 16) {
    this.id = id;
    this.name = name;
    this.length = length; // Number of steps (16 = 1 bar of 16th notes)
    this.events = []; // Array of note events
    this.createdAt = Date.now();
    this.modifiedAt = Date.now();
  }

  /**
   * Add event to pattern
   * @param {Object} event - Event object {step, padIndex, velocity, microTiming}
   */
  addEvent(event) {
    // Ensure step is within bounds
    if (event.step < 0 || event.step >= this.length) {
      console.warn(`Step ${event.step} out of bounds for pattern length ${this.length}`);
      return;
    }

    const newEvent = {
      id: this.generateEventId(),
      step: event.step,
      padIndex: event.padIndex,
      velocity: event.velocity || 0.8,
      microTiming: event.microTiming || 0, // Fine timing offset (-0.5 to +0.5)
      timestamp: Date.now()
    };

    this.events.push(newEvent);

    // Keep events sorted by step, then by timestamp
    this.events.sort((a, b) => {
      if (a.step !== b.step) {
        return a.step - b.step;
      }
      return a.timestamp - b.timestamp;
    });

    this.modifiedAt = Date.now();

    return newEvent;
  }

  /**
   * Get all events at a specific step
   * @param {number} step - Step number
   * @returns {Array} Events at this step
   */
  getEventsAtStep(step) {
    return this.events.filter(e => e.step === step);
  }

  /**
   * Remove event by ID
   * @param {string} eventId
   */
  removeEvent(eventId) {
    const initialLength = this.events.length;
    this.events = this.events.filter(e => e.id !== eventId);

    if (this.events.length < initialLength) {
      this.modifiedAt = Date.now();
    }
  }

  /**
   * Remove all events at a specific step
   * @param {number} step
   */
  removeEventsAtStep(step) {
    const initialLength = this.events.length;
    this.events = this.events.filter(e => e.step !== step);

    if (this.events.length < initialLength) {
      this.modifiedAt = Date.now();
    }
  }

  /**
   * Remove all events for a specific pad
   * @param {number} padIndex
   */
  removeEventsForPad(padIndex) {
    const initialLength = this.events.length;
    this.events = this.events.filter(e => e.padIndex !== padIndex);

    if (this.events.length < initialLength) {
      this.modifiedAt = Date.now();
    }
  }

  /**
   * Toggle event at step for pad
   * @param {number} step
   * @param {number} padIndex
   * @param {number} velocity
   * @returns {boolean} True if event was added, false if removed
   */
  toggleEvent(step, padIndex, velocity = 0.8) {
    const existingEvent = this.events.find(e => e.step === step && e.padIndex === padIndex);

    if (existingEvent) {
      this.removeEvent(existingEvent.id);
      return false;
    } else {
      this.addEvent({ step, padIndex, velocity });
      return true;
    }
  }

  /**
   * Check if step has any events
   * @param {number} step
   * @returns {boolean}
   */
  hasEventsAtStep(step) {
    return this.events.some(e => e.step === step);
  }

  /**
   * Get total number of events
   * @returns {number}
   */
  getEventCount() {
    return this.events.length;
  }

  /**
   * Clear all events
   */
  clear() {
    this.events = [];
    this.modifiedAt = Date.now();
  }

  /**
   * Clone this pattern
   * @param {string} newId - ID for the cloned pattern
   * @returns {Pattern} Cloned pattern
   */
  clone(newId) {
    const cloned = new Pattern(newId, `${this.name} (Copy)`, this.length);
    cloned.events = this.events.map(e => ({ ...e, id: this.generateEventId() }));
    return cloned;
  }

  /**
   * Set pattern length (truncate or extend)
   * @param {number} newLength
   */
  setLength(newLength) {
    if (newLength < this.length) {
      // Remove events beyond new length
      this.events = this.events.filter(e => e.step < newLength);
    }
    this.length = newLength;
    this.modifiedAt = Date.now();
  }

  /**
   * Generate unique event ID
   * @returns {string}
   */
  generateEventId() {
    return 'event_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  /**
   * Serialize to JSON
   * @returns {Object}
   */
  toJSON() {
    return {
      id: this.id,
      name: this.name,
      length: this.length,
      events: this.events,
      createdAt: this.createdAt,
      modifiedAt: this.modifiedAt
    };
  }

  /**
   * Deserialize from JSON
   * @param {Object} data
   * @returns {Pattern}
   */
  static fromJSON(data) {
    const pattern = new Pattern(data.id, data.name, data.length);
    pattern.events = data.events || [];
    pattern.createdAt = data.createdAt || Date.now();
    pattern.modifiedAt = data.modifiedAt || Date.now();
    return pattern;
  }

  /**
   * Get pattern statistics
   * @returns {Object}
   */
  getStats() {
    const padCounts = {};
    this.events.forEach(e => {
      padCounts[e.padIndex] = (padCounts[e.padIndex] || 0) + 1;
    });

    return {
      totalEvents: this.events.length,
      uniquePads: Object.keys(padCounts).length,
      padCounts: padCounts,
      density: (this.events.length / this.length).toFixed(2)
    };
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Pattern;
}
