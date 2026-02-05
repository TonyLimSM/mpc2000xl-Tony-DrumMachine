/**
 * main.js
 * Main application initialization and UI coordination
 */

class MPC2000XL {
  constructor() {
    // Core systems
    this.audioEngine = null;
    this.eventBus = null;
    this.stateManager = null;
    this.sampleManager = null;
    this.padManager = null;
    this.bankManager = null;
    this.sequencer = null;
    this.keyboardController = null;

    // UI elements
    this.padElements = [];
    this.stepElements = [];
    this.isInitialized = false;
  }

  /**
   * Initialize the application
   */
  async initialize() {
    console.log('MPC2000XL: Starting initialization...');

    try {
      // Initialize core systems
      this.eventBus = new EventBus();
      this.stateManager = new StateManager(this.eventBus);
      this.audioEngine = new AudioEngine();

      // Initialize audio engine (requires user gesture)
      this.audioEngine.initialize();
      await this.audioEngine.resume();

      // Initialize audio layer
      this.sampleManager = new SampleManager(this.audioEngine, this.eventBus);
      this.padManager = new PadManager(this.audioEngine, this.sampleManager, this.eventBus);

      // Initialize bank manager
      this.bankManager = new BankManager(this.sampleManager, this.padManager, this.eventBus, this.stateManager);

      // Initialize sequencer
      this.sequencer = new Sequencer(this.audioEngine, this.padManager, this.eventBus, this.stateManager);

      // Initialize keyboard controller
      this.keyboardController = new KeyboardController(this.padManager, this.eventBus);
      this.keyboardController.initialize();

      // Initialize UI
      this.initializeUI();
      this.setupEventListeners();
      this.setupEventBusHandlers();

      // Load saved state
      this.stateManager.hydrate();

      this.isInitialized = true;
      this.updateLCD('MPC2000XL', 'READY');

      console.log('MPC2000XL: Initialization complete!');
    } catch (error) {
      console.error('Initialization error:', error);
      this.updateLCD('ERROR', error.message);
    }
  }

  /**
   * Initialize UI elements
   */
  initializeUI() {
    // Create pad grid
    const padGrid = document.getElementById('pad-grid');
    const keys = ['Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F', 'Z', 'X', 'C', 'V', 'T', 'G', 'B', 'N'];

    for (let i = 0; i < 16; i++) {
      const padElement = document.createElement('button');
      padElement.className = 'pad';
      padElement.dataset.padIndex = i;

      // Add pad number
      const padNumber = document.createElement('span');
      padNumber.className = 'pad-number';
      padNumber.textContent = (i + 1).toString().padStart(2, '0');
      padElement.appendChild(padNumber);

      // Add keyboard key hint
      const padKey = document.createElement('span');
      padKey.className = 'pad-key';
      padKey.textContent = keys[i];
      padElement.appendChild(padKey);

      // Add sample name display
      const sampleName = document.createElement('span');
      sampleName.className = 'pad-sample-name';
      padElement.appendChild(sampleName);

      padGrid.appendChild(padElement);
      this.padElements.push(padElement);
    }

    // Set initial master volume display
    const masterVolume = document.getElementById('master-volume');
    document.getElementById('master-volume-display').textContent = masterVolume.value + '%';

    // Create step grid
    this.createStepGrid();
  }

  /**
   * Create step grid UI
   */
  createStepGrid() {
    const stepGrid = document.getElementById('step-grid');
    this.stepElements = [];

    for (let i = 0; i < 16; i++) {
      const stepElement = document.createElement('button');
      stepElement.className = 'step';
      stepElement.dataset.step = i;
      stepElement.setAttribute('data-step', i + 1);

      stepGrid.appendChild(stepElement);
      this.stepElements.push(stepElement);
    }
  }

  /**
   * Setup UI event listeners
   */
  setupEventListeners() {
    // Pad clicks
    this.padElements.forEach((padElement, index) => {
      padElement.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.handlePadTrigger(index);
      });

      // Drag and drop sample onto pad
      padElement.addEventListener('dragover', (e) => {
        e.preventDefault();
        padElement.classList.add('drag-over');
      });

      padElement.addEventListener('dragleave', (e) => {
        padElement.classList.remove('drag-over');
      });

      padElement.addEventListener('drop', async (e) => {
        e.preventDefault();
        padElement.classList.remove('drag-over');

        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0 && files[0].type.startsWith('audio/')) {
          await this.loadSampleToPad(files[0], index);
        }
      });
    });

    // Load sample button
    const loadSampleBtn = document.getElementById('load-sample-btn');
    const fileInput = document.getElementById('file-input');

    loadSampleBtn.addEventListener('click', () => {
      fileInput.click();
    });

    fileInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files);
      await this.loadMultipleSamples(files);
      fileInput.value = ''; // Reset input
    });

    // Master volume slider
    const masterVolume = document.getElementById('master-volume');
    masterVolume.addEventListener('input', (e) => {
      const value = parseInt(e.target.value) / 100;
      this.audioEngine.setMasterVolume(value);
      document.getElementById('master-volume-display').textContent = e.target.value + '%';
    });

    // Transport controls
    document.getElementById('play-btn').addEventListener('click', () => {
      this.handlePlay();
    });

    document.getElementById('stop-btn').addEventListener('click', () => {
      this.handleStop();
    });

    document.getElementById('record-btn').addEventListener('click', () => {
      this.handleRecord();
    });

    // BPM controls
    const bpmInput = document.getElementById('bpm-input');
    const bpmSlider = document.getElementById('bpm-slider');

    bpmInput.addEventListener('change', (e) => {
      const bpm = parseInt(e.target.value);
      this.sequencer.setBPM(bpm);
      bpmSlider.value = bpm;
      document.getElementById('bpm-display').textContent = bpm;
    });

    bpmSlider.addEventListener('input', (e) => {
      const bpm = parseInt(e.target.value);
      this.sequencer.setBPM(bpm);
      bpmInput.value = bpm;
      document.getElementById('bpm-display').textContent = bpm;
    });

    // Quantize mode selector
    const quantizeMode = document.getElementById('quantize-mode');
    quantizeMode.addEventListener('change', (e) => {
      this.sequencer.setQuantizeMode(e.target.value);
      this.updateLCD('QUANTIZE', e.target.value.toUpperCase());
      setTimeout(() => this.updateLCD('MPC2000XL', 'READY'), 1500);
    });

    // Quantize amount slider
    const quantizeSlider = document.getElementById('quantize-slider');
    quantizeSlider.addEventListener('input', (e) => {
      const amount = parseInt(e.target.value);
      this.sequencer.setQuantizeAmount(amount);
      document.getElementById('quantize-amount').textContent = amount + '%';
    });

    // Clear pattern button
    document.getElementById('clear-pattern-btn').addEventListener('click', () => {
      if (confirm('Clear current pattern?')) {
        this.sequencer.clearPattern();
        this.updateStepGrid();
        this.updateLCD('PATTERN', 'CLEARED');
        setTimeout(() => this.updateLCD('MPC2000XL', 'READY'), 1500);
      }
    });

    // Bank buttons
    document.querySelectorAll('.bank-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const bankName = e.target.dataset.bank;
        this.switchToBank(bankName);
      });
    });

    // Save bank button
    document.getElementById('save-bank-btn').addEventListener('click', () => {
      this.bankManager.downloadBank();
      this.updateLCD('BANK SAVED', `Bank ${this.bankManager.getCurrentBank()}`);
      setTimeout(() => this.updateLCD('MPC2000XL', 'READY'), 1500);
    });

    // Load bank button
    document.getElementById('load-bank-btn').addEventListener('click', () => {
      document.getElementById('bank-file-input').click();
    });

    // Save all banks button
    document.getElementById('save-all-banks-btn').addEventListener('click', () => {
      this.bankManager.downloadAllBanks();
      this.updateLCD('ALL BANKS', 'SAVED');
      setTimeout(() => this.updateLCD('MPC2000XL', 'READY'), 1500);
    });

    // Load all banks button
    document.getElementById('load-all-banks-btn').addEventListener('click', () => {
      document.getElementById('bank-file-input').dataset.loadAll = 'true';
      document.getElementById('bank-file-input').click();
    });

    // Bank file input
    const bankFileInput = document.getElementById('bank-file-input');
    bankFileInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (file) {
        await this.loadBankFromFile(file, bankFileInput.dataset.loadAll === 'true');
        bankFileInput.value = '';
        delete bankFileInput.dataset.loadAll;
      }
    });

    // Step grid clicks
    this.stepElements.forEach((stepElement, index) => {
      stepElement.addEventListener('click', (e) => {
        e.preventDefault();
        this.handleStepClick(index);
      });
    });

    // Global drag and drop
    const dropOverlay = document.getElementById('drop-overlay');

    document.addEventListener('dragenter', (e) => {
      if (e.dataTransfer.types.includes('Files')) {
        dropOverlay.classList.add('active');
      }
    });

    dropOverlay.addEventListener('dragleave', (e) => {
      if (e.target === dropOverlay) {
        dropOverlay.classList.remove('active');
      }
    });

    dropOverlay.addEventListener('dragover', (e) => {
      e.preventDefault();
    });

    dropOverlay.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropOverlay.classList.remove('active');

      const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('audio/'));
      if (files.length > 0) {
        await this.loadMultipleSamples(files);
      }
    });
  }

  /**
   * Setup event bus handlers
   */
  setupEventBusHandlers() {
    // Pad triggered event
    this.eventBus.subscribe('pad-triggered', (data) => {
      this.visualizePadTrigger(data.padIndex);
    });

    // Sample loaded event
    this.eventBus.subscribe('sample-loaded', () => {
      this.updateMemoryDisplay();
    });

    // Pad sample loaded event
    this.eventBus.subscribe('pad-sample-loaded', (data) => {
      this.updatePadDisplay(data.padIndex);
    });

    // Keyboard trigger event
    this.eventBus.subscribe('keyboard-trigger', (data) => {
      this.visualizePadTrigger(data.padIndex);
    });

    // Sequencer events
    this.eventBus.subscribe('sequencer-step', (data) => {
      this.updateCurrentStep(data.step);
    });

    this.eventBus.subscribe('event-recorded', (data) => {
      this.updateStepDisplay(data.step);
    });

    this.eventBus.subscribe('pattern-cleared', () => {
      this.updateStepGrid();
    });

    // Bank events
    this.eventBus.subscribe('bank-changed', (data) => {
      this.updateBankUI(data.bankName);
      this.updateAllPadDisplays();
    });

    this.eventBus.subscribe('bank-loaded', (data) => {
      this.updateAllPadDisplays();
    });
  }

  /**
   * Handle pad trigger (mouse click)
   */
  handlePadTrigger(padIndex) {
    const velocity = 0.8; // Default velocity for mouse clicks
    this.padManager.triggerPad(padIndex, velocity);
  }

  /**
   * Load sample to specific pad
   */
  async loadSampleToPad(file, padIndex) {
    try {
      this.updateLCD('LOADING...', file.name);

      const { sampleId } = await this.sampleManager.loadFromFile(file);
      this.padManager.loadSampleToPad(padIndex, sampleId);

      this.updateLCD('LOADED', file.name);
      this.updatePadDisplay(padIndex);
      this.updateMemoryDisplay();

      // Auto-hide message after 2 seconds
      setTimeout(() => {
        this.updateLCD('MPC2000XL', 'READY');
      }, 2000);
    } catch (error) {
      console.error('Failed to load sample:', error);
      this.updateLCD('ERROR', 'Failed to load');
    }
  }

  /**
   * Load multiple samples to next available pads
   */
  async loadMultipleSamples(files) {
    for (const file of files) {
      if (!file.type.startsWith('audio/')) {
        continue;
      }

      try {
        const padIndex = await this.padManager.loadFileToNextEmptyPad(file);
        this.updatePadDisplay(padIndex);
        this.updateLCD('LOADED', file.name);
      } catch (error) {
        console.error('Failed to load file:', error);
        this.updateLCD('ERROR', 'No empty pads');
        break;
      }
    }

    this.updateMemoryDisplay();

    setTimeout(() => {
      this.updateLCD('MPC2000XL', 'READY');
    }, 2000);
  }

  /**
   * Update pad visual display
   */
  updatePadDisplay(padIndex) {
    const pad = this.padManager.getPad(padIndex);
    const padElement = this.padElements[padIndex];

    if (pad && pad.hasSample()) {
      padElement.classList.add('has-sample');

      const metadata = this.sampleManager.getMetadata(pad.sampleId);
      if (metadata) {
        const sampleNameElement = padElement.querySelector('.pad-sample-name');
        if (sampleNameElement) {
          sampleNameElement.textContent = metadata.name.replace(/\.[^/.]+$/, ''); // Remove extension
        }
      }
    } else {
      padElement.classList.remove('has-sample');
      const sampleNameElement = padElement.querySelector('.pad-sample-name');
      if (sampleNameElement) {
        sampleNameElement.textContent = '';
      }
    }
  }

  /**
   * Visualize pad trigger (animation)
   */
  visualizePadTrigger(padIndex) {
    const padElement = this.padElements[padIndex];
    padElement.classList.add('triggered');

    setTimeout(() => {
      padElement.classList.remove('triggered');
    }, 150);
  }

  /**
   * Update LCD display
   */
  updateLCD(line1, line2 = '') {
    document.getElementById('lcd-line1').textContent = line1;
    document.getElementById('lcd-line2').textContent = line2;
  }

  /**
   * Update memory display
   */
  updateMemoryDisplay() {
    const stats = this.sampleManager.getMemoryStats();
    const memoryDisplay = document.getElementById('memory-display');
    memoryDisplay.textContent = `${stats.currentUsageMB}MB`;

    // Color code based on usage
    memoryDisplay.classList.remove('warning', 'critical');
    if (stats.percentageUsed > 80) {
      memoryDisplay.classList.add('critical');
    } else if (stats.percentageUsed > 60) {
      memoryDisplay.classList.add('warning');
    }
  }

  /**
   * Handle play button
   */
  handlePlay() {
    const playBtn = document.getElementById('play-btn');

    if (this.sequencer.isPlaying) {
      // Stop playback
      this.sequencer.stop();
      playBtn.classList.remove('playing');
      this.updateLCD('SEQUENCER', 'STOPPED');
    } else {
      // Start playback
      this.sequencer.start();
      playBtn.classList.add('playing');
      this.updateLCD('SEQUENCER', 'PLAYING');
    }
  }

  /**
   * Handle stop button
   */
  handleStop() {
    const playBtn = document.getElementById('play-btn');
    const recordBtn = document.getElementById('record-btn');

    playBtn.classList.remove('playing');
    recordBtn.classList.remove('recording');

    // Stop sequencer and all sounds
    this.sequencer.stop();
    this.padManager.stopAll();

    // Clear current step visualization
    this.stepElements.forEach(el => el.classList.remove('current'));

    this.updateLCD('MPC2000XL', 'STOPPED');
  }

  /**
   * Handle record button
   */
  handleRecord() {
    const recordBtn = document.getElementById('record-btn');

    if (this.sequencer.isRecording) {
      // Stop recording
      this.sequencer.stopRecording();
      recordBtn.classList.remove('recording');
      this.updateLCD('SEQUENCER', 'REC STOPPED');
      setTimeout(() => this.updateLCD('MPC2000XL', 'READY'), 1500);
    } else {
      // Start recording
      this.sequencer.startRecording();
      recordBtn.classList.add('recording');
      this.updateLCD('SEQUENCER', 'RECORDING');

      // Also start playback
      const playBtn = document.getElementById('play-btn');
      playBtn.classList.add('playing');
    }

    this.updateStepGrid();
  }

  /**
   * Handle step click (for manual step programming)
   */
  handleStepClick(stepIndex) {
    // Get selected pad (assume pad 0 for now, or could track last triggered pad)
    const selectedPadIndex = 0; // TODO: Track selected pad

    const pattern = this.sequencer.getCurrentPattern();
    if (pattern) {
      pattern.toggleEvent(stepIndex, selectedPadIndex, 0.8);
      this.updateStepDisplay(stepIndex);
    }
  }

  /**
   * Update current step visualization
   */
  updateCurrentStep(step) {
    this.stepElements.forEach((el, index) => {
      el.classList.toggle('current', index === step);
    });
  }

  /**
   * Update single step display
   */
  updateStepDisplay(stepIndex) {
    const pattern = this.sequencer.getCurrentPattern();
    if (!pattern) return;

    const stepElement = this.stepElements[stepIndex];
    const hasEvents = pattern.hasEventsAtStep(stepIndex);

    stepElement.classList.toggle('has-event', hasEvents);
  }

  /**
   * Update entire step grid
   */
  updateStepGrid() {
    const pattern = this.sequencer.getCurrentPattern();
    if (!pattern) return;

    this.stepElements.forEach((stepElement, index) => {
      const hasEvents = pattern.hasEventsAtStep(index);
      stepElement.classList.toggle('has-event', hasEvents);
    });
  }

  /**
   * Switch to a different bank
   */
  switchToBank(bankName) {
    this.bankManager.switchBank(bankName);
    this.updateLCD('BANK ' + bankName, 'LOADED');
    setTimeout(() => this.updateLCD('MPC2000XL', 'READY'), 1000);
  }

  /**
   * Update bank UI (highlight active bank button)
   */
  updateBankUI(bankName) {
    document.querySelectorAll('.bank-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.bank === bankName);
    });
  }

  /**
   * Update all pad displays
   */
  updateAllPadDisplays() {
    for (let i = 0; i < 16; i++) {
      this.updatePadDisplay(i);
    }
  }

  /**
   * Load bank from JSON file
   */
  async loadBankFromFile(file, loadAll = false) {
    try {
      const text = await file.text();
      const data = JSON.parse(text);

      if (loadAll) {
        this.bankManager.importAllBanks(data);
        this.updateLCD('ALL BANKS', 'LOADED');
      } else {
        this.bankManager.importBank(data);
        this.updateLCD('BANK LOADED', data.bankName || this.bankManager.getCurrentBank());
      }

      this.updateAllPadDisplays();
      this.updateMemoryDisplay();

      setTimeout(() => this.updateLCD('MPC2000XL', 'READY'), 1500);
    } catch (error) {
      console.error('Failed to load bank:', error);
      this.updateLCD('ERROR', 'Load failed');
      setTimeout(() => this.updateLCD('MPC2000XL', 'READY'), 1500);
    }
  }
}

// Initialize app when DOM is loaded
let mpc;

document.addEventListener('DOMContentLoaded', () => {
  // Display initial message
  document.getElementById('lcd-line1').textContent = 'Click to start';
  document.getElementById('lcd-line2').textContent = 'Audio Engine';

  // Initialize on first user interaction (required for Web Audio API)
  const initOnInteraction = async () => {
    document.removeEventListener('click', initOnInteraction);
    document.removeEventListener('keydown', initOnInteraction);

    mpc = new MPC2000XL();
    await mpc.initialize();
  };

  document.addEventListener('click', initOnInteraction, { once: true });
  document.addEventListener('keydown', initOnInteraction, { once: true });
});
