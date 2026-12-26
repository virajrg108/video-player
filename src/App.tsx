import { useState, useCallback, useEffect, useRef } from 'react';
import type { SubtitleTrack, VideoSource } from './types/player';
import { srtToVtt } from './utils/srtToVtt';
import { extractYouTubeId } from './utils/youtube';
import { SourceBar } from './components/SourceBar';
import { VideoPlayer } from './components/VideoPlayer';
import { ShortcutsModal } from './components/ShortcutsModal';

export function App() {
  const [playlist, setPlaylist] = useState<VideoSource[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [subtitle, setSubtitle] = useState<SubtitleTrack | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const objectUrlsRef = useRef<Set<string>>(new Set());

  // Clean up all created object URLs on unmount
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  const handleSelectFiles = useCallback(
    (files: FileList) => {
      const videoFiles = Array.from(files).filter(
        (f) => f.type.startsWith('video/') || /\.(mp4|webm|ogg|mov|mkv|m4v)$/i.test(f.name)
      );
      if (videoFiles.length === 0) return;

      const newSources: VideoSource[] = videoFiles.map((file) => {
        const url = URL.createObjectURL(file);
        objectUrlsRef.current.add(url);
        return {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          storageKey: `local:${file.name}:${file.size}:${file.lastModified}`,
          title: file.name,
          url,
          kind: 'local',
          sizeBytes: file.size,
          mimeType: file.type,
        };
      });

      setPlaylist((prev) => {
        const next = [...prev, ...newSources];
        if (prev.length === 0 || activeIndex === -1) {
          setActiveIndex(0);
        } else {
          setActiveIndex(prev.length);
        }
        return next;
      });
    },
    [activeIndex]
  );

  const handleLoadUrl = useCallback((rawUrl: string) => {
    const ytId = extractYouTubeId(rawUrl);
    if (ytId) {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const newSource: VideoSource = {
        id,
        storageKey: `yt:${ytId}`,
        title: `YouTube Video (${ytId})`,
        url: rawUrl,
        kind: 'youtube',
        youtubeId: ytId,
      };
      setPlaylist((prev) => {
        const next = [...prev, newSource];
        setActiveIndex(next.length - 1);
        return next;
      });
      // Non-blocking title lookup via YouTube oEmbed
      fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${ytId}&format=json`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { title?: string } | null) => {
          if (data?.title) {
            setPlaylist((prev) =>
              prev.map((item) => (item.id === id ? { ...item, title: data.title! } : item))
            );
          }
        })
        .catch(() => {
          // Keep fallback title
        });
      return;
    }

    let parsedTitle = rawUrl;
    try {
      const u = new URL(rawUrl);
      const lastSegment = u.pathname.split('/').filter(Boolean).pop();
      if (lastSegment) parsedTitle = decodeURIComponent(lastSegment);
    } catch {
      return;
    }

    const newSource: VideoSource = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      storageKey: `url:${rawUrl}`,
      title: parsedTitle,
      url: rawUrl,
      kind: 'url',
    };

    setPlaylist((prev) => {
      const next = [...prev, newSource];
      setActiveIndex(next.length - 1);
      return next;
    });
  }, []);

  const handleRemoveFromPlaylist = useCallback(
    (id: string) => {
      setPlaylist((prev) => {
        const target = prev.find((item) => item.id === id);
        if (target && target.kind === 'local' && objectUrlsRef.current.has(target.url)) {
          URL.revokeObjectURL(target.url);
          objectUrlsRef.current.delete(target.url);
        }
        const idx = prev.findIndex((item) => item.id === id);
        const next = prev.filter((item) => item.id !== id);
        if (next.length === 0) {
          setActiveIndex(-1);
        } else if (idx <= activeIndex) {
          setActiveIndex(Math.max(0, activeIndex - 1));
        }
        return next;
      });
    },
    [activeIndex]
  );

  const handleSelectSubtitle = useCallback(async (file: File) => {
    const rawText = await file.text();
    const isSrt = file.name.toLowerCase().endsWith('.srt');
    const vttText = isSrt ? srtToVtt(rawText) : rawText;
    const blob = new Blob([vttText], { type: 'text/vtt' });
    const url = URL.createObjectURL(blob);
    objectUrlsRef.current.add(url);

    setSubtitle((prev) => {
      if (prev && objectUrlsRef.current.has(prev.url)) {
        URL.revokeObjectURL(prev.url);
        objectUrlsRef.current.delete(prev.url);
      }
      return {
        id: `${Date.now()}`,
        label: file.name,
        url,
      };
    });
  }, []);

  return (
    <div className="app-root">
      <SourceBar
        onSelectFiles={handleSelectFiles}
        onLoadUrl={handleLoadUrl}
        onSelectSubtitle={handleSelectSubtitle}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        hasVideo={activeIndex >= 0 && playlist.length > 0}
        subtitleLabel={subtitle?.label ?? null}
      />

      <main className="main-content">
        <VideoPlayer
          playlist={playlist}
          activeIndex={activeIndex}
          onSelectIndex={setActiveIndex}
          onRemoveFromPlaylist={handleRemoveFromPlaylist}
          onDropFiles={handleSelectFiles}
          subtitle={subtitle}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />
      </main>

      <ShortcutsModal isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}

export default App;
