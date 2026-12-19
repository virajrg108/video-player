import React, { useEffect } from 'react';
import { X, Keyboard } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS = [
  {
    title: 'Playback & Seeking',
    items: [
      { keys: ['Space', 'K'], desc: 'Play / Pause' },
      { keys: ['←', '→'], desc: 'Seek backward / forward 10 seconds' },
      { keys: ['0 – 9'], desc: 'Jump to 0% – 90% of video' },
      { keys: [',', '.'], desc: 'Step backward / forward 1 frame (when paused)' },
      { keys: ['Home', 'End'], desc: 'Jump to start / end' },
    ],
  },
  {
    title: 'Audio & Speed',
    items: [
      { keys: ['↑', '↓'], desc: 'Volume up / down 5%' },
      { keys: ['M'], desc: 'Mute / Unmute' },
      { keys: ['[', ']'], desc: 'Decrease / Increase playback speed' },
    ],
  },
  {
    title: 'Advanced Controls',
    items: [
      { keys: ['F'], desc: 'Toggle Fullscreen' },
      { keys: ['P'], desc: 'Toggle Picture-in-Picture' },
      { keys: ['A', 'B'], desc: 'Set A-B Loop start / end' },
      { keys: ['R'], desc: 'Clear A-B Loop' },
      { keys: ['C'], desc: 'Toggle Subtitles / Captions' },
      { keys: ['S'], desc: 'Save frame screenshot as PNG' },
      { keys: ['Shift', 'S'], desc: 'Copy frame screenshot to clipboard' },
      { keys: ['?'], desc: 'Show / Hide this shortcuts guide' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Keyboard Shortcuts">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Keyboard size={20} />
            <h2>Keyboard Shortcuts</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close shortcuts">
            <X size={18} />
          </button>
        </div>

        <div className="shortcuts-grid">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="shortcut-section">
              <h3>{group.title}</h3>
              <div className="shortcut-list">
                {group.items.map((item) => (
                  <div key={item.desc} className="shortcut-row">
                    <span className="shortcut-desc">{item.desc}</span>
                    <span className="shortcut-keys">
                      {item.keys.map((k) => (
                        <kbd key={k}>{k}</kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
