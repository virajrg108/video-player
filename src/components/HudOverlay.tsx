import React from 'react';
import {
  Play,
  Pause,
  RotateCw,
  RotateCcw,
  Volume2,
  VolumeX,
  Gauge,
  Repeat,
  Camera,
  Captions,
} from 'lucide-react';
import type { HudNotification } from '../types/player';

interface HudOverlayProps {
  notification: HudNotification | null;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({ notification }) => {
  if (!notification) return null;

  const renderIcon = () => {
    switch (notification.icon) {
      case 'play':
        return <Play size={28} fill="currentColor" />;
      case 'pause':
        return <Pause size={28} fill="currentColor" />;
      case 'forward':
        return <RotateCw size={28} />;
      case 'backward':
        return <RotateCcw size={28} />;
      case 'volume':
        return <Volume2 size={28} />;
      case 'mute':
        return <VolumeX size={28} />;
      case 'speed':
        return <Gauge size={28} />;
      case 'loop':
        return <Repeat size={28} />;
      case 'screenshot':
        return <Camera size={28} />;
      case 'captions':
        return <Captions size={28} />;
    }
  };

  return (
    <div key={notification.id} className="hud-overlay" aria-live="polite">
      <div className="hud-pill">
        {renderIcon()}
        <span>{notification.text}</span>
      </div>
    </div>
  );
};
