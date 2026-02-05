# MPC2000XL Web Sampler

A fully-featured web-based recreation of the iconic Akai MPC2000XL sampler.

## Features

- **16 Velocity-Sensitive Pads** - Trigger samples with mouse or keyboard
- **16-Step Sequencer** - Record and play back patterns with precise timing
- **Polyphonic Recording** - Layer multiple sounds at the same step
- **4 Quantization Modes**:
  - Off - Free-form, unquantized recording
  - Quantize - Snap to 16th note grid
  - Humanize - Grid with random variation for organic feel
  - Swing - Shuffle/groove with adjustable amount
- **A/B/C/D Bank System** - 4 banks with 16 pads each (64 pads total)
- **Bank Save/Load** - Export and import banks as JSON
- **Authentic MPC2000XL Design** - Classic gray chassis with orange LCD
- **Web Audio API** - Low-latency, professional-grade audio engine
- **Keyboard Control** - Full QWERTY keyboard mapping

## Usage

1. **Click anywhere** to start (Web Audio API requires user interaction)
2. **Load samples** - Click "Load Sample" button or drag-drop audio files
3. **Trigger pads** - Click pads or use keyboard shortcuts
4. **Record patterns** - Press PLAY, then REC, then trigger pads
5. **Adjust BPM** - Use slider or input field (60-240 BPM)
6. **Change banks** - Click A/B/C/D buttons to switch between banks
7. **Save your work** - Use "Save Bank" or "Save All" to export

## Keyboard Controls

### Pad Triggers
- **Row 1**: Q, W, E, R (Pads 1-4)
- **Row 2**: A, S, D, F (Pads 5-8)
- **Row 3**: Z, X, C, V (Pads 9-12)
- **Row 4**: T, G, B, N (Pads 13-16)

### Velocity Modifiers
- **Normal**: Default velocity (80%)
- **Shift + Key**: Hard hit (100%)
- **Alt + Key**: Soft hit (50%)

## Technical Details

- Built with vanilla JavaScript (no frameworks)
- Web Audio API for audio processing
- 100ms lookahead scheduling for tight timing
- Observable state pattern with localStorage persistence
- LRU cache for sample memory management (100MB limit)
- Micro-timing offsets for humanization and swing

## Browser Compatibility

Works on all modern browsers with Web Audio API support:
- Chrome/Edge (recommended)
- Firefox
- Safari (desktop and iOS)

## Credits

Inspired by the legendary Akai MPC2000XL

Built with Claude Code
