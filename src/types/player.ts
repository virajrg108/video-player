export interface VideoSource {
  id: string;
  storageKey: string;
  title: string;
  url: string;
  kind: 'local' | 'url' | 'youtube';
  youtubeId?: string;
  sizeBytes?: number;
  mimeType?: string;
}

export interface SubtitleTrack {
  id: string;
  label: string;
  url: string;
}

export interface HudNotification {
  id: number;
  icon: 'play' | 'pause' | 'forward' | 'backward' | 'volume' | 'mute' | 'speed' | 'loop' | 'screenshot' | 'captions';
  text: string;
}

export interface LoopRange {
  a: number | null;
  b: number | null;
}
