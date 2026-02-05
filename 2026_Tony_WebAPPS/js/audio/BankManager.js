/**
 * BankManager.js
 * Manages MPC-style sound banks (A, B, C, D)
 * Each bank holds 16 pad assignments
 */

class BankManager {
  constructor(sampleManager, padManager, eventBus, stateManager) {
    this.sampleManager = sampleManager;
    this.padManager = padManager;
    this.eventBus = eventBus;
    this.stateManager = stateManager;

    // Bank names
    this.bankNames = ['A', 'B', 'C', 'D'];
    this.currentBank = 'A';

    // Bank data structure: bankName -> array of 16 pad configs
    this.banks = {
      'A': this.createEmptyBank(),
      'B': this.createEmptyBank(),
      'C': this.createEmptyBank(),
      'D': this.createEmptyBank()
    };
  }

  /**
   * Create empty bank with 16 empty pad slots
   */
  createEmptyBank() {
    return Array.from({ length: 16 }, (_, i) => ({
      padIndex: i,
      sampleId: null,
      sampleName: null,
      volume: 1.0,
      pan: 0,
      pitch: 0,
      startPoint: 0,
      endPoint: 1,
      loopEnabled: false
    }));
  }

  /**
   * Get current bank name
   */
  getCurrentBank() {
    return this.currentBank;
  }

  /**
   * Switch to a different bank
   * @param {string} bankName - Bank name (A, B, C, or D)
   */
  switchBank(bankName) {
    if (!this.bankNames.includes(bankName)) {
      console.error(`Invalid bank name: ${bankName}`);
      return;
    }

    // Save current bank state before switching
    this.saveCurrentBankState();

    // Switch to new bank
    this.currentBank = bankName;

    // Load the new bank into pads
    this.loadBankIntoPads(bankName);

    if (this.eventBus) {
      this.eventBus.emit('bank-changed', { bankName });
    }

    console.log(`Switched to bank ${bankName}`);
  }

  /**
   * Save current pad states to current bank
   */
  saveCurrentBankState() {
    const bank = this.banks[this.currentBank];

    for (let i = 0; i < 16; i++) {
      const pad = this.padManager.getPad(i);
      if (pad) {
        bank[i] = {
          padIndex: i,
          sampleId: pad.sampleId,
          sampleName: pad.sampleId ? this.sampleManager.getMetadata(pad.sampleId)?.name : null,
          volume: pad.volume,
          pan: pad.pan,
          pitch: pad.pitch,
          startPoint: pad.startPoint,
          endPoint: pad.endPoint,
          loopEnabled: pad.loopEnabled
        };
      }
    }
  }

  /**
   * Load bank data into pads
   * @param {string} bankName
   */
  loadBankIntoPads(bankName) {
    const bank = this.banks[bankName];

    // Clear all pads first
    for (let i = 0; i < 16; i++) {
      this.padManager.clearPad(i);
    }

    // Load bank data
    bank.forEach((padConfig, index) => {
      if (padConfig.sampleId && this.sampleManager.hasSample(padConfig.sampleId)) {
        // Sample still exists in memory, load it
        this.padManager.loadSampleToPad(index, padConfig.sampleId);

        // Restore pad settings
        const pad = this.padManager.getPad(index);
        if (pad) {
          pad.setVolume(padConfig.volume);
          pad.setPan(padConfig.pan);
          pad.setPitch(padConfig.pitch);
          pad.setStartPoint(padConfig.startPoint);
          pad.setEndPoint(padConfig.endPoint);
          pad.setLoopEnabled(padConfig.loopEnabled);
        }
      }
    });

    if (this.eventBus) {
      this.eventBus.emit('bank-loaded', { bankName });
    }
  }

  /**
   * Export current bank to JSON
   * @returns {Object} Bank data with sample information
   */
  exportBank(bankName = this.currentBank) {
    this.saveCurrentBankState();

    const bank = this.banks[bankName];
    const exportData = {
      bankName,
      version: '1.0',
      exportedAt: Date.now(),
      pads: bank.map(padConfig => {
        // Include sample metadata if available
        const metadata = padConfig.sampleId ?
          this.sampleManager.getMetadata(padConfig.sampleId) : null;

        return {
          ...padConfig,
          sampleMetadata: metadata ? {
            name: metadata.name,
            duration: metadata.duration,
            sampleRate: metadata.sampleRate
          } : null
        };
      })
    };

    return exportData;
  }

  /**
   * Export all banks to JSON
   * @returns {Object} All banks data
   */
  exportAllBanks() {
    this.saveCurrentBankState();

    return {
      version: '1.0',
      currentBank: this.currentBank,
      exportedAt: Date.now(),
      banks: {
        A: this.exportBank('A'),
        B: this.exportBank('B'),
        C: this.exportBank('C'),
        D: this.exportBank('D')
      }
    };
  }

  /**
   * Import bank from JSON
   * @param {Object} bankData - Bank data to import
   * @param {string} targetBank - Which bank to import to (optional)
   */
  importBank(bankData, targetBank = null) {
    const bankName = targetBank || bankData.bankName || this.currentBank;

    if (!this.bankNames.includes(bankName)) {
      console.error(`Invalid bank name: ${bankName}`);
      return;
    }

    // Import pad configurations
    if (bankData.pads && Array.isArray(bankData.pads)) {
      this.banks[bankName] = bankData.pads.map((padConfig, index) => ({
        padIndex: index,
        sampleId: padConfig.sampleId || null,
        sampleName: padConfig.sampleName || null,
        volume: padConfig.volume || 1.0,
        pan: padConfig.pan || 0,
        pitch: padConfig.pitch || 0,
        startPoint: padConfig.startPoint || 0,
        endPoint: padConfig.endPoint || 1,
        loopEnabled: padConfig.loopEnabled || false
      }));
    }

    console.log(`Imported bank ${bankName}`);

    // If importing to current bank, reload it
    if (bankName === this.currentBank) {
      this.loadBankIntoPads(bankName);
    }

    if (this.eventBus) {
      this.eventBus.emit('bank-imported', { bankName });
    }
  }

  /**
   * Import all banks from JSON
   * @param {Object} allBanksData - All banks data
   */
  importAllBanks(allBanksData) {
    if (allBanksData.banks) {
      Object.entries(allBanksData.banks).forEach(([bankName, bankData]) => {
        if (this.bankNames.includes(bankName)) {
          this.importBank(bankData, bankName);
        }
      });

      // Switch to the bank that was current when exported
      if (allBanksData.currentBank) {
        this.switchBank(allBanksData.currentBank);
      }
    }
  }

  /**
   * Download bank as JSON file
   * @param {string} bankName - Bank to download (optional, defaults to current)
   */
  downloadBank(bankName = this.currentBank) {
    const bankData = this.exportBank(bankName);
    const json = JSON.stringify(bankData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `mpc-bank-${bankName}-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    console.log(`Downloaded bank ${bankName}`);
  }

  /**
   * Download all banks as JSON file
   */
  downloadAllBanks() {
    const allBanksData = this.exportAllBanks();
    const json = JSON.stringify(allBanksData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `mpc-all-banks-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    console.log('Downloaded all banks');
  }

  /**
   * Clear a bank
   * @param {string} bankName
   */
  clearBank(bankName = this.currentBank) {
    this.banks[bankName] = this.createEmptyBank();

    if (bankName === this.currentBank) {
      this.loadBankIntoPads(bankName);
    }

    console.log(`Cleared bank ${bankName}`);

    if (this.eventBus) {
      this.eventBus.emit('bank-cleared', { bankName });
    }
  }

  /**
   * Copy bank to another bank
   * @param {string} fromBank
   * @param {string} toBank
   */
  copyBank(fromBank, toBank) {
    if (!this.bankNames.includes(fromBank) || !this.bankNames.includes(toBank)) {
      console.error('Invalid bank names');
      return;
    }

    // Save current state if copying from current bank
    if (fromBank === this.currentBank) {
      this.saveCurrentBankState();
    }

    // Deep copy
    this.banks[toBank] = JSON.parse(JSON.stringify(this.banks[fromBank]));

    console.log(`Copied bank ${fromBank} to ${toBank}`);

    if (this.eventBus) {
      this.eventBus.emit('bank-copied', { fromBank, toBank });
    }
  }

  /**
   * Get bank state for saving
   * @returns {Object} All banks state
   */
  getState() {
    this.saveCurrentBankState();

    return {
      currentBank: this.currentBank,
      banks: this.banks
    };
  }

  /**
   * Load bank state
   * @param {Object} state
   */
  loadState(state) {
    if (state.banks) {
      this.banks = state.banks;
    }

    if (state.currentBank && this.bankNames.includes(state.currentBank)) {
      this.currentBank = state.currentBank;
      this.loadBankIntoPads(this.currentBank);
    }
  }

  /**
   * Check if bank has any samples
   * @param {string} bankName
   * @returns {boolean}
   */
  bankHasSamples(bankName) {
    return this.banks[bankName].some(pad => pad.sampleId !== null);
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = BankManager;
}
