import React, { useRef, useState } from 'react';
import { FolderOpen, Link2, Captions, Keyboard, Sparkles } from 'lucide-react';

interface SourceBarProps {
  onSelectFiles: (files: FileList) => void;
  onLoadUrl: (url: string) => void;
  onSelectSubtitle: (file: File) => void;
  onOpenShortcuts: () => void;
  hasVideo: boolean;
  subtitleLabel: string | null;
}

const SAMPLE_VIDEO_URL = 'https://media.w3.org/2010/05/sintel/trailer.mp4';

export const SourceBar: React.FC<SourceBarProps> = ({
  onSelectFiles,
  onLoadUrl,
  onSelectSubtitle,
  onOpenShortcuts,
  hasVideo,
  subtitleLabel,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);
  const [urlInput, setUrlInput] = useState('');

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    onLoadUrl(trimmed);
  };

  return (
    <header className="source-bar">
      <div className="brand">
        <div className="brand-dot" />
        <span className="brand-name">PrismPlayer</span>
      </div>

      <form className="url-form" onSubmit={handleUrlSubmit}>
        <Link2 size={16} className="url-icon" />
        <input
          type="url"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="Paste direct video URL (.mp4, .webm) or YouTube link..."
          aria-label="Video URL"
        />
        <button type="submit" className="btn btn-primary" disabled={!urlInput.trim()}>
          Load URL
        </button>
      </form>

      <div className="source-actions">
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onSelectFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => fileInputRef.current?.click()}
          title="Open local video file(s)"
        >
          <FolderOpen size={16} />
          <span>Local File</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setUrlInput(SAMPLE_VIDEO_URL);
            onLoadUrl(SAMPLE_VIDEO_URL);
          }}
          title="Load sample MP4 video"
        >
          <Sparkles size={16} />
          <span className="hide-sm">Sample</span>
        </button>

        <input
          ref={subInputRef}
          type="file"
          accept=".vtt,.srt,text/vtt"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onSelectSubtitle(file);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          className={`btn btn-ghost ${subtitleLabel ? 'active-chip' : ''}`}
          onClick={() => subInputRef.current?.click()}
          disabled={!hasVideo}
          title={subtitleLabel ? `Loaded: ${subtitleLabel}` : 'Load .vtt or .srt subtitles'}
        >
          <Captions size={16} />
          <span className="hide-sm">{subtitleLabel ? 'Subs Loaded' : 'Subtitles'}</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onOpenShortcuts}
          title="Keyboard Shortcuts (?)"
          aria-label="Keyboard Shortcuts"
        >
          <Keyboard size={16} />
        </button>
      </div>
    </header>
  );
};
