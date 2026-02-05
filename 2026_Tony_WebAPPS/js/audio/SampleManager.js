/**
 * SampleManager.js
 * Manages loading, storing, and tracking audio samples
 * Implements LRU cache with memory management
 */

class SampleManager {
  constructor(audioEngine, eventBus) {
    this.audioEngine = audioEngine;
    this.eventBus = eventBus;

    this.samples = new Map(); // sampleId -> AudioBuffer
    this.sampleMetadata = new Map(); // sampleId -> metadata
    this.maxMemoryBytes = 100 * 1024 * 1024; // 100MB limit
    this.currentMemoryUsage = 0;
  }

  /**
   * Generate unique sample ID
   */
  generateSampleId() {
    return 'sample_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  /**
   * Calculate AudioBuffer memory size
   * @param {AudioBuffer} audioBuffer
   * @returns {number} Size in bytes
   */
  calculateBufferSize(audioBuffer) {
    // Each sample is 4 bytes (Float32)
    return audioBuffer.length * audioBuffer.numberOfChannels * 4;
  }

  /**
   * Load audio file from File object
   * @param {File} file - Audio file to load
   * @returns {Promise<Object>} Sample data {sampleId, audioBuffer, metadata}
   */
  async loadFromFile(file) {
    if (!file.type.startsWith('audio/')) {
      throw new Error(`Invalid file type: ${file.type}`);
    }

    try {
      // Read file as ArrayBuffer
      const arrayBuffer = await file.arrayBuffer();

      // Decode audio data
      const audioBuffer = await this.audioEngine.audioContext.decodeAudioData(arrayBuffer);

      // Generate sample ID
      const sampleId = this.generateSampleId();

      // Create metadata
      const metadata = {
        id: sampleId,
        name: file.name,
        duration: audioBuffer.duration,
        sampleRate: audioBuffer.sampleRate,
        numberOfChannels: audioBuffer.numberOfChannels,
        fileSize: file.size,
        loadedAt: Date.now()
      };

      // Store sample
      this.addSample(sampleId, audioBuffer, metadata);

      // Emit event
      if (this.eventBus) {
        this.eventBus.emit('sample-loaded', { sampleId, metadata });
      }

      return {
        sampleId,
        audioBuffer,
        metadata
      };
    } catch (error) {
      console.error('Failed to load audio file:', error);
      throw new Error(`Failed to decode audio file: ${file.name}`);
    }
  }

  /**
   * Load audio file from URL
   * @param {string} url - URL to audio file
   * @param {string} name - Optional name for the sample
   * @returns {Promise<Object>} Sample data
   */
  async loadFromURL(url, name = null) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await this.audioEngine.audioContext.decodeAudioData(arrayBuffer);

      const sampleId = this.generateSampleId();
      const metadata = {
        id: sampleId,
        name: name || url.split('/').pop(),
        duration: audioBuffer.duration,
        sampleRate: audioBuffer.sampleRate,
        numberOfChannels: audioBuffer.numberOfChannels,
        fileSize: arrayBuffer.byteLength,
        loadedAt: Date.now(),
        url: url
      };

      this.addSample(sampleId, audioBuffer, metadata);

      if (this.eventBus) {
        this.eventBus.emit('sample-loaded', { sampleId, metadata });
      }

      return {
        sampleId,
        audioBuffer,
        metadata
      };
    } catch (error) {
      console.error('Failed to load audio from URL:', error);
      throw error;
    }
  }

  /**
   * Add sample to storage
   * @param {string} sampleId
   * @param {AudioBuffer} audioBuffer
   * @param {Object} metadata
   */
  addSample(sampleId, audioBuffer, metadata) {
    const bufferSize = this.calculateBufferSize(audioBuffer);

    // Check if we need to free memory
    while (this.currentMemoryUsage + bufferSize > this.maxMemoryBytes && this.samples.size > 0) {
      this.evictLeastRecentlyUsed();
    }

    // Store sample and metadata
    this.samples.set(sampleId, audioBuffer);
    this.sampleMetadata.set(sampleId, {
      ...metadata,
      size: bufferSize,
      lastAccessed: Date.now()
    });

    this.currentMemoryUsage += bufferSize;

    console.log(`Sample loaded: ${metadata.name} (${(bufferSize / 1024 / 1024).toFixed(2)}MB) | Total: ${(this.currentMemoryUsage / 1024 / 1024).toFixed(2)}MB / ${(this.maxMemoryBytes / 1024 / 1024).toFixed(0)}MB`);
  }

  /**
   * Get sample by ID
   * @param {string} sampleId
   * @returns {AudioBuffer|null}
   */
  getSample(sampleId) {
    if (this.samples.has(sampleId)) {
      // Update last accessed time
      const metadata = this.sampleMetadata.get(sampleId);
      if (metadata) {
        metadata.lastAccessed = Date.now();
      }
      return this.samples.get(sampleId);
    }
    return null;
  }

  /**
   * Get sample metadata
   * @param {string} sampleId
   * @returns {Object|null}
   */
  getMetadata(sampleId) {
    return this.sampleMetadata.get(sampleId) || null;
  }

  /**
   * Remove sample from storage
   * @param {string} sampleId
   */
  removeSample(sampleId) {
    const metadata = this.sampleMetadata.get(sampleId);
    if (metadata) {
      this.currentMemoryUsage -= metadata.size;
      this.samples.delete(sampleId);
      this.sampleMetadata.delete(sampleId);

      if (this.eventBus) {
        this.eventBus.emit('sample-removed', { sampleId });
      }

      console.log(`Sample removed: ${metadata.name}`);
    }
  }

  /**
   * Evict least recently used sample
   */
  evictLeastRecentlyUsed() {
    let oldestTime = Date.now();
    let oldestId = null;

    this.sampleMetadata.forEach((metadata, id) => {
      if (metadata.lastAccessed < oldestTime) {
        oldestTime = metadata.lastAccessed;
        oldestId = id;
      }
    });

    if (oldestId) {
      console.warn(`Memory limit reached. Evicting sample: ${this.sampleMetadata.get(oldestId).name}`);
      this.removeSample(oldestId);
    }
  }

  /**
   * Get memory statistics
   * @returns {Object} Memory stats
   */
  getMemoryStats() {
    return {
      currentUsage: this.currentMemoryUsage,
      maxMemory: this.maxMemoryBytes,
      percentageUsed: (this.currentMemoryUsage / this.maxMemoryBytes) * 100,
      sampleCount: this.samples.size,
      currentUsageMB: (this.currentMemoryUsage / 1024 / 1024).toFixed(2),
      maxMemoryMB: (this.maxMemoryBytes / 1024 / 1024).toFixed(0)
    };
  }

  /**
   * Check if sample exists
   * @param {string} sampleId
   * @returns {boolean}
   */
  hasSample(sampleId) {
    return this.samples.has(sampleId);
  }

  /**
   * Get all sample IDs
   * @returns {string[]}
   */
  getAllSampleIds() {
    return Array.from(this.samples.keys());
  }

  /**
   * Get all sample metadata
   * @returns {Object[]}
   */
  getAllMetadata() {
    return Array.from(this.sampleMetadata.values());
  }

  /**
   * Clear all samples
   */
  clear() {
    this.samples.clear();
    this.sampleMetadata.clear();
    this.currentMemoryUsage = 0;

    if (this.eventBus) {
      this.eventBus.emit('samples-cleared');
    }

    console.log('All samples cleared');
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SampleManager;
}
