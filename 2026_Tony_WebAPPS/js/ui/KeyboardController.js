/**
 * KeyboardController.js
 * Maps QWERTY keyboard keys to pad triggers
 * MPC-style layout with velocity control via modifier keys
 */

class KeyboardController {
  constructor(padManager, eventBus) {
    this.padManager = padManager;
    this.eventBus = eventBus;

    // MPC-style keyboard mapping (4x4 grid)
    this.keyMapping = {
      'q': 0,  'w': 1,  'e': 2,  'r': 3,
      'a': 4,  's': 5,  'd': 6,  'f': 7,
      'z': 8,  'x': 9,  'c': 10, 'v': 11,
      't': 12, 'g': 13, 'b': 14, 'n': 15
    };

    // Track which keys are currently pressed (prevent retriggering)
    this.activeKeys = new Set();

    // Enabled state
    this.enabled = true;
  }

  /**
   * Initialize keyboard event listeners
   */
  initialize() {
    document.addEventListener('keydown', (e) => this.handleKeyDown(e));
    document.addEventListener('keyup', (e) => this.handleKeyUp(e));

    console.log('KeyboardController initialized');
    console.log('Key mapping:', this.keyMapping);
  }

  /**
   * Handle keydown event
   * @param {KeyboardEvent} event
   */
  handleKeyDown(event) {
    if (!this.enabled) return;

    // Don't interfere with input fields
    if (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA') {
      return;
    }

    const key = event.key.toLowerCase();

    // Prevent retriggering on key repeat
    if (this.activeKeys.has(key)) {
      return;
    }

    // Check if this key is mapped to a pad
    const padIndex = this.keyMapping[key];
    if (padIndex !== undefined) {
      event.preventDefault();
      this.activeKeys.add(key);

      // Calculate velocity based on modifier keys
      const velocity = this.calculateVelocity(event);

      // Trigger pad
      this.padManager.triggerPad(padIndex, velocity);

      // Emit event for UI feedback
      if (this.eventBus) {
        this.eventBus.emit('keyboard-trigger', {
          key,
          padIndex,
          velocity
        });
      }
    }

    // Special keys
    this.handleSpecialKeys(event);
  }

  /**
   * Handle keyup event
   * @param {KeyboardEvent} event
   */
  handleKeyUp(event) {
    const key = event.key.toLowerCase();
    this.activeKeys.delete(key);
  }

  /**
   * Calculate velocity from keyboard modifiers
   * @param {KeyboardEvent} event
   * @returns {number} Velocity (0.0 to 1.0)
   */
  calculateVelocity(event) {
    // Shift = accent (hard hit)
    if (event.shiftKey) {
      return 1.0;
    }

    // Alt = soft hit
    if (event.altKey) {
      return 0.5;
    }

    // Normal velocity
    return 0.8;
  }

  /**
   * Handle special function keys
   * @param {KeyboardEvent} event
   */
  handleSpecialKeys(event) {
    // Spacebar = play/stop
    if (event.code === 'Space' && !event.repeat) {
      event.preventDefault();
      if (this.eventBus) {
        this.eventBus.emit('keyboard-spacebar');
      }
    }

    // Escape = stop all sounds
    if (event.code === 'Escape') {
      event.preventDefault();
      this.padManager.stopAll();
      if (this.eventBus) {
        this.eventBus.emit('keyboard-stop-all');
      }
    }
  }

  /**
   * Enable keyboard control
   */
  enable() {
    this.enabled = true;
  }

  /**
   * Disable keyboard control
   */
  disable() {
    this.enabled = false;
    this.activeKeys.clear();
  }

  /**
   * Check if keyboard control is enabled
   * @returns {boolean}
   */
  isEnabled() {
    return this.enabled;
  }

  /**
   * Get pad index for a key
   * @param {string} key
   * @returns {number|undefined} Pad index or undefined
   */
  getPadForKey(key) {
    return this.keyMapping[key.toLowerCase()];
  }

  /**
   * Get key for a pad index
   * @param {number} padIndex
   * @returns {string|undefined} Key or undefined
   */
  getKeyForPad(padIndex) {
    for (const [key, index] of Object.entries(this.keyMapping)) {
      if (index === padIndex) {
        return key.toUpperCase();
      }
    }
    return undefined;
  }

  /**
   * Set custom key mapping
   * @param {Object} mapping - Key to pad index mapping
   */
  setKeyMapping(mapping) {
    this.keyMapping = mapping;
    console.log('Key mapping updated:', this.keyMapping);
  }

  /**
   * Reset to default key mapping
   */
  resetKeyMapping() {
    this.keyMapping = {
      'q': 0,  'w': 1,  'e': 2,  'r': 3,
      'a': 4,  's': 5,  'd': 6,  'f': 7,
      'z': 8,  'x': 9,  'c': 10, 'v': 11,
      't': 12, 'g': 13, 'b': 14, 'n': 15
    };
    console.log('Key mapping reset to default');
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = KeyboardController;
}
