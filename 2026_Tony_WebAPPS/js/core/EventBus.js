/**
 * EventBus.js
 * Lightweight pub/sub system for decoupling components
 * Enables loose coupling between audio engine, UI, and sequencer
 */

class EventBus {
  constructor() {
    this.events = new Map(); // eventName -> Set of callbacks
  }

  /**
   * Subscribe to an event
   * @param {string} eventName - Name of the event
   * @param {Function} callback - Function to call when event is emitted
   * @returns {Function} Unsubscribe function
   */
  subscribe(eventName, callback) {
    if (!this.events.has(eventName)) {
      this.events.set(eventName, new Set());
    }

    this.events.get(eventName).add(callback);

    // Return unsubscribe function
    return () => this.unsubscribe(eventName, callback);
  }

  /**
   * Subscribe to an event only once
   * @param {string} eventName - Name of the event
   * @param {Function} callback - Function to call when event is emitted
   * @returns {Function} Unsubscribe function
   */
  subscribeOnce(eventName, callback) {
    const wrappedCallback = (...args) => {
      callback(...args);
      this.unsubscribe(eventName, wrappedCallback);
    };

    return this.subscribe(eventName, wrappedCallback);
  }

  /**
   * Unsubscribe from an event
   * @param {string} eventName - Name of the event
   * @param {Function} callback - The callback to remove
   */
  unsubscribe(eventName, callback) {
    if (this.events.has(eventName)) {
      this.events.get(eventName).delete(callback);

      // Clean up empty event sets
      if (this.events.get(eventName).size === 0) {
        this.events.delete(eventName);
      }
    }
  }

  /**
   * Emit an event with data
   * @param {string} eventName - Name of the event
   * @param {*} data - Data to pass to subscribers
   */
  emit(eventName, data) {
    if (this.events.has(eventName)) {
      this.events.get(eventName).forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in event handler for '${eventName}':`, error);
        }
      });
    }
  }

  /**
   * Remove all subscribers for an event
   * @param {string} eventName - Name of the event
   */
  clear(eventName) {
    if (eventName) {
      this.events.delete(eventName);
    } else {
      // Clear all events
      this.events.clear();
    }
  }

  /**
   * Get number of subscribers for an event
   * @param {string} eventName - Name of the event
   * @returns {number} Number of subscribers
   */
  getSubscriberCount(eventName) {
    return this.events.has(eventName) ? this.events.get(eventName).size : 0;
  }

  /**
   * Check if event has any subscribers
   * @param {string} eventName - Name of the event
   * @returns {boolean} True if event has subscribers
   */
  hasSubscribers(eventName) {
    return this.getSubscriberCount(eventName) > 0;
  }

  /**
   * Get list of all event names
   * @returns {string[]} Array of event names
   */
  getEventNames() {
    return Array.from(this.events.keys());
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = EventBus;
}
