/**
 * StateManager.js
 * Centralized state management with observable pattern
 * Handles state persistence to localStorage
 */

class StateManager {
  constructor(eventBus) {
    this.eventBus = eventBus;
    this.state = this.getInitialState();
    this.subscribers = new Map(); // path -> Set of callbacks
    this.storageKey = 'mpc2000xl_state';
  }

  /**
   * Get initial/default state structure
   */
  getInitialState() {
    return {
      pads: Array.from({ length: 16 }, (_, i) => ({
        id: i,
        sampleId: null,
        sampleName: null,
        volume: 1.0,
        pan: 0,
        pitch: 0,
        startPoint: 0,
        endPoint: 1,
        loopEnabled: false,
        mute: false,
        solo: false
      })),
      sequencer: {
        bpm: 120,
        isPlaying: false,
        isRecording: false,
        currentStep: 0,
        currentPattern: 0,
        patterns: []
      },
      effects: {
        filter: {
          enabled: false,
          type: 'lowpass',
          frequency: 20000,
          q: 1
        },
        delay: {
          enabled: false,
          time: 500,
          feedback: 0.3,
          mix: 0.5
        },
        reverb: {
          enabled: false,
          roomSize: 2,
          decay: 2,
          mix: 0.3
        }
      },
      ui: {
        currentMode: 'MAIN',
        selectedPad: 0,
        selectedPattern: 0,
        lcdLine1: 'MPC2000XL',
        lcdLine2: 'READY'
      },
      master: {
        volume: 0.8
      }
    };
  }

  /**
   * Get value at path (supports dot notation)
   * @param {string} path - Path to value (e.g., 'pads.0.volume')
   * @returns {*} Value at path
   */
  get(path) {
    const keys = path.split('.');
    let value = this.state;

    for (const key of keys) {
      if (value === null || value === undefined) {
        return undefined;
      }
      value = value[key];
    }

    return value;
  }

  /**
   * Set value at path
   * @param {string} path - Path to value (e.g., 'pads.0.volume')
   * @param {*} value - New value
   */
  set(path, value) {
    const keys = path.split('.');
    const lastKey = keys.pop();
    let target = this.state;

    // Navigate to parent object
    for (const key of keys) {
      if (!(key in target)) {
        target[key] = {};
      }
      target = target[key];
    }

    // Store old value for change notification
    const oldValue = target[lastKey];

    // Set new value
    target[lastKey] = value;

    // Notify subscribers
    this.notify(path, value, oldValue);

    // Emit event through event bus
    if (this.eventBus) {
      this.eventBus.emit('state-changed', { path, value, oldValue });
    }

    // Persist to localStorage (debounced in production)
    this.persist();
  }

  /**
   * Update multiple values at once
   * @param {Object} updates - Object with path-value pairs
   */
  updateMultiple(updates) {
    Object.entries(updates).forEach(([path, value]) => {
      this.set(path, value);
    });
  }

  /**
   * Subscribe to changes at a specific path
   * @param {string} path - Path to watch
   * @param {Function} callback - Function to call on change
   * @returns {Function} Unsubscribe function
   */
  subscribe(path, callback) {
    if (!this.subscribers.has(path)) {
      this.subscribers.set(path, new Set());
    }

    this.subscribers.get(path).add(callback);

    // Return unsubscribe function
    return () => this.unsubscribe(path, callback);
  }

  /**
   * Unsubscribe from changes
   * @param {string} path - Path being watched
   * @param {Function} callback - Callback to remove
   */
  unsubscribe(path, callback) {
    if (this.subscribers.has(path)) {
      this.subscribers.get(path).delete(callback);

      if (this.subscribers.get(path).size === 0) {
        this.subscribers.delete(path);
      }
    }
  }

  /**
   * Notify subscribers of changes
   * @param {string} path - Path that changed
   * @param {*} newValue - New value
   * @param {*} oldValue - Old value
   */
  notify(path, newValue, oldValue) {
    // Notify exact path subscribers
    if (this.subscribers.has(path)) {
      this.subscribers.get(path).forEach(callback => {
        try {
          callback(newValue, oldValue);
        } catch (error) {
          console.error(`Error in state subscriber for '${path}':`, error);
        }
      });
    }

    // Notify parent path subscribers (e.g., 'pads' when 'pads.0.volume' changes)
    const pathParts = path.split('.');
    for (let i = pathParts.length - 1; i > 0; i--) {
      const parentPath = pathParts.slice(0, i).join('.');
      if (this.subscribers.has(parentPath)) {
        this.subscribers.get(parentPath).forEach(callback => {
          try {
            callback(this.get(parentPath), undefined);
          } catch (error) {
            console.error(`Error in state subscriber for '${parentPath}':`, error);
          }
        });
      }
    }
  }

  /**
   * Persist state to localStorage
   */
  persist() {
    try {
      const stateJson = JSON.stringify(this.state);
      localStorage.setItem(this.storageKey, stateJson);
    } catch (error) {
      console.error('Failed to persist state:', error);
    }
  }

  /**
   * Load state from localStorage
   */
  hydrate() {
    try {
      const stateJson = localStorage.getItem(this.storageKey);
      if (stateJson) {
        const loadedState = JSON.parse(stateJson);
        this.state = this.mergeState(this.getInitialState(), loadedState);
        console.log('State loaded from localStorage');

        // Emit hydration event
        if (this.eventBus) {
          this.eventBus.emit('state-hydrated', this.state);
        }
      }
    } catch (error) {
      console.error('Failed to load state:', error);
      this.state = this.getInitialState();
    }
  }

  /**
   * Merge loaded state with initial state (handles version changes)
   * @param {Object} initial - Initial state structure
   * @param {Object} loaded - Loaded state from storage
   * @returns {Object} Merged state
   */
  mergeState(initial, loaded) {
    const merged = { ...initial };

    for (const key in loaded) {
      if (key in initial) {
        if (typeof initial[key] === 'object' && !Array.isArray(initial[key])) {
          merged[key] = this.mergeState(initial[key], loaded[key]);
        } else {
          merged[key] = loaded[key];
        }
      }
    }

    return merged;
  }

  /**
   * Reset state to initial values
   */
  reset() {
    this.state = this.getInitialState();
    this.persist();

    if (this.eventBus) {
      this.eventBus.emit('state-reset', this.state);
    }
  }

  /**
   * Clear localStorage
   */
  clearStorage() {
    localStorage.removeItem(this.storageKey);
  }

  /**
   * Export state as JSON string
   * @returns {string} JSON string of current state
   */
  exportState() {
    return JSON.stringify(this.state, null, 2);
  }

  /**
   * Import state from JSON string
   * @param {string} jsonString - JSON string to import
   */
  importState(jsonString) {
    try {
      const imported = JSON.parse(jsonString);
      this.state = this.mergeState(this.getInitialState(), imported);
      this.persist();

      if (this.eventBus) {
        this.eventBus.emit('state-imported', this.state);
      }
    } catch (error) {
      console.error('Failed to import state:', error);
      throw error;
    }
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = StateManager;
}
