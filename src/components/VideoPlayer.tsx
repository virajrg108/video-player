import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Volume1,
  Maximize,
  Minimize,
  PictureInPicture2,
  Camera,
  Download,
  Copy,
  Captions,
  Repeat,
  Upload,
  SkipBack,
  SkipForward,
  AlertCircle,
  X,
} from 'lucide-react';
import type { HudNotification, LoopRange, SubtitleTrack, VideoSource } from '../types/player';
import { formatBytes, formatTime } from '../utils/formatTime';
import {
  clearPlaybackPosition,
  getPlaybackPosition,
  savePlaybackPosition,
} from '../utils/playbackStorage';
import {
  getYouTubeErrorMessage,
  loadYouTubeIframeApi,
  type YTPlayerInstance,
} from '../utils/youtube';
import { SeekBar } from './SeekBar';
import { HudOverlay } from './HudOverlay';

interface VideoPlayerProps {
  playlist: VideoSource[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onRemoveFromPlaylist: (id: string) => void;
  onDropFiles: (files: FileList) => void;
  subtitle: SubtitleTrack | null;
  onOpenShortcuts: () => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
const SEEK_STEP_SECONDS = 10;
const FRAME_STEP_SECONDS = 1 / 30;

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  playlist,
  activeIndex,
  onSelectIndex,
  onRemoveFromPlaylist,
  onDropFiles,
  subtitle,
  onOpenShortcuts,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const ytHostRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef(false);
  const hideControlsTimer = useRef<number | null>(null);
  const hudTimer = useRef<number | null>(null);
  const lastSavedAtRef = useRef<number>(0);

  const activeSource = activeIndex >= 0 && activeIndex < playlist.length ? playlist[activeIndex] : null;
  const isYouTube = activeSource?.kind === 'youtube' && Boolean(activeSource.youtubeId);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [showScreenshotMenu, setShowScreenshotMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [activeSubtitleLines, setActiveSubtitleLines] = useState<string[]>([]);
  const [loopRange, setLoopRange] = useState<LoopRange>({ a: null, b: null });
  const [hud, setHud] = useState<HudNotification | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resolution, setResolution] = useState<string | null>(null);

  const showHud = useCallback(
    (icon: HudNotification['icon'], text: string) => {
      if (hudTimer.current) window.clearTimeout(hudTimer.current);
      setHud({ id: Date.now(), icon, text });
      hudTimer.current = window.setTimeout(() => setHud(null), 900);
    },
    []
  );

  const resetHideTimer = useCallback(() => {
    setControlsVisible(true);
    if (hideControlsTimer.current) window.clearTimeout(hideControlsTimer.current);
    if (isPlaying) {
      hideControlsTimer.current = window.setTimeout(() => {
        setControlsVisible(false);
        setShowSpeedMenu(false);
        setShowScreenshotMenu(false);
      }, 2500);
    }
  }, [isPlaying]);

  useEffect(() => {
    resetHideTimer();
    return () => {
      if (hideControlsTimer.current) window.clearTimeout(hideControlsTimer.current);
    };
  }, [isPlaying, resetHideTimer]);

  // Reset per-video state when source changes
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setBuffered(0);
    setLoopRange({ a: null, b: null });
    setErrorMsg(null);
    setResolution(null);
    setShowSpeedMenu(false);
    setShowScreenshotMenu(false);
    lastSavedAtRef.current = 0;
  }, [activeSource?.id]);

  // Sync playbackRate to video or YouTube player
  useEffect(() => {
    if (isYouTube) {
      if (ytReadyRef.current && ytPlayerRef.current) {
        try {
          ytPlayerRef.current.setPlaybackRate(playbackRate);
        } catch {
          // Ignore unsupported playback rate errors
        }
      }
      return;
    }
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, activeSource?.id, isYouTube]);

  // Save playback position before page unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (!activeSource) return;
      if (isYouTube && ytReadyRef.current && ytPlayerRef.current) {
        const t = ytPlayerRef.current.getCurrentTime?.() ?? 0;
        if (t > 1) void savePlaybackPosition(activeSource.storageKey, t);
        return;
      }
      const video = videoRef.current;
      if (video && video.currentTime > 1) {
        void savePlaybackPosition(activeSource.storageKey, video.currentTime);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [activeSource, isYouTube]);

  // Initialize YouTube IFrame Player when active source is a YouTube video
  useEffect(() => {
    if (!isYouTube || !activeSource?.youtubeId) {
      return;
    }
    let cancelled = false;
    ytReadyRef.current = false;

    const host = ytHostRef.current;
    if (!host) return;
    host.innerHTML = '';
    const mountEl = document.createElement('div');
    mountEl.style.width = '100%';
    mountEl.style.height = '100%';
    host.appendChild(mountEl);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled) return;
        const player = new YT.Player(mountEl, {
          videoId: activeSource.youtubeId!,
          playerVars: {
            controls: 1,
            disablekb: 0,
            fs: 1,
            rel: 1,
            iv_load_policy: 1,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              const yt = event.target;
              ytReadyRef.current = true;
              ytPlayerRef.current = yt;
              yt.setVolume(Math.round(volume * 100));
              if (isMuted) yt.mute();
              else yt.unMute();
              yt.setPlaybackRate(playbackRate);
              const d = yt.getDuration?.() ?? 0;
              setDuration(d);
              setResolution(null);

              void getPlaybackPosition(activeSource.storageKey).then((savedTime) => {
                if (cancelled) return;
                if (savedTime !== null && savedTime > 1 && (d === 0 || savedTime < d - 2)) {
                  yt.seekTo(savedTime, true);
                  setCurrentTime(savedTime);
                  showHud('play', `Resumed at ${formatTime(savedTime)}`);
                }
              });
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const state = event.data;
              if (state === YT.PlayerState.PLAYING) {
                setIsPlaying(true);
                const d = event.target.getDuration?.() ?? 0;
                if (d > 0) setDuration(d);
              } else if (state === YT.PlayerState.PAUSED) {
                setIsPlaying(false);
                const t = event.target.getCurrentTime?.() ?? 0;
                const d = event.target.getDuration?.() ?? 0;
                if (t > 1 && (d === 0 || t < d - 2)) {
                  void savePlaybackPosition(activeSource.storageKey, t);
                }
              } else if (state === YT.PlayerState.ENDED) {
                setIsPlaying(false);
                void clearPlaybackPosition(activeSource.storageKey);
                if (activeIndex < playlist.length - 1) {
                  onSelectIndex(activeIndex + 1);
                }
              }
            },
            onError: (event) => {
              if (cancelled) return;
              setErrorMsg(getYouTubeErrorMessage(event.data));
            },
          },
        });
        ytPlayerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg('Failed to load the YouTube player. Check your network connection.');
        }
      });

    return () => {
      cancelled = true;
      ytReadyRef.current = false;
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      ytPlayerRef.current = null;
      if (host) host.innerHTML = '';
    };
  }, [activeSource?.id, activeSource?.storageKey, activeSource?.youtubeId, isYouTube]);

  // Poll YouTube player for current time, buffer progress, A-B loop, and IndexedDB persistence
  useEffect(() => {
    if (!isYouTube || !activeSource) return;
    const interval = window.setInterval(() => {
      const yt = ytPlayerRef.current;
      if (!yt || !ytReadyRef.current) return;
      const t = yt.getCurrentTime?.() ?? 0;
      const d = yt.getDuration?.() ?? 0;
      const frac = yt.getVideoLoadedFraction?.() ?? 0;
      setCurrentTime(t);
      if (d > 0) {
        setDuration(d);
        setBuffered(d * frac);
      }

      if (loopRange.a !== null && loopRange.b !== null && t >= loopRange.b) {
        yt.seekTo(loopRange.a, true);
      }

      if (isPlaying && t > 1 && d > 0 && t < d - 2) {
        const now = Date.now();
        if (now - lastSavedAtRef.current >= 1000) {
          lastSavedAtRef.current = now;
          void savePlaybackPosition(activeSource.storageKey, t);
        }
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [isYouTube, activeSource, isPlaying, loopRange.a, loopRange.b]);

  // Sync subtitle track visibility & extract active cues for YouTube-style positioning
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !subtitle) {
      setActiveSubtitleLines([]);
      return;
    }

    const syncTrack = () => {
      const track = video.textTracks[0];
      if (!track) return;
      // Keep native rendering hidden so our custom overlay renders cues above the control bar
      track.mode = captionsEnabled ? 'hidden' : 'disabled';
      if (!captionsEnabled || !track.activeCues) {
        setActiveSubtitleLines([]);
        return;
      }
      const lines: string[] = [];
      for (let i = 0; i < track.activeCues.length; i += 1) {
        const cue = track.activeCues[i] as VTTCue;
        if (cue.text) {
          lines.push(cue.text.replace(/<[^>]+>/g, ''));
        }
      }
      setActiveSubtitleLines(lines);
    };

    syncTrack();
    const track = video.textTracks[0];
    if (track) {
      track.addEventListener('cuechange', syncTrack);
      return () => track.removeEventListener('cuechange', syncTrack);
    }
  }, [captionsEnabled, subtitle?.id, activeSource?.id]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = useCallback(() => {
    if (!activeSource) return;
    if (isYouTube) {
      const yt = ytPlayerRef.current;
      if (!yt || !ytReadyRef.current) return;
      if (isPlaying) {
        yt.pauseVideo();
        showHud('pause', 'Pause');
      } else {
        yt.playVideo();
        showHud('play', 'Play');
      }
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      video
        .play()
        .then(() => showHud('play', 'Play'))
        .catch(() => {
          setErrorMsg('Unable to start playback. Check source format or browser permissions.');
        });
    } else {
      video.pause();
      showHud('pause', 'Pause');
    }
  }, [activeSource, isYouTube, isPlaying, showHud]);

  const seekBy = useCallback(
    (delta: number) => {
      if (!activeSource || duration <= 0) return;
      if (isYouTube) {
        const yt = ytPlayerRef.current;
        if (!yt || !ytReadyRef.current) return;
        const curr = yt.getCurrentTime?.() ?? currentTime;
        const target = Math.min(Math.max(curr + delta, 0), duration);
        yt.seekTo(target, true);
        setCurrentTime(target);
        showHud(delta >= 0 ? 'forward' : 'backward', `${delta >= 0 ? '+' : ''}${delta}s`);
        resetHideTimer();
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      const target = Math.min(Math.max(video.currentTime + delta, 0), duration);
      video.currentTime = target;
      setCurrentTime(target);
      showHud(delta >= 0 ? 'forward' : 'backward', `${delta >= 0 ? '+' : ''}${delta}s`);
      resetHideTimer();
    },
    [activeSource, isYouTube, currentTime, duration, showHud, resetHideTimer]
  );

  const seekTo = useCallback(
    (time: number) => {
      if (duration <= 0) return;
      const clamped = Math.min(Math.max(time, 0), duration);
      if (isYouTube) {
        const yt = ytPlayerRef.current;
        if (!yt || !ytReadyRef.current) return;
        yt.seekTo(clamped, true);
        setCurrentTime(clamped);
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      video.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [duration, isYouTube]
  );

  const updateVolume = useCallback(
    (newVol: number) => {
      const clamped = Math.min(Math.max(newVol, 0), 1);
      setVolume(clamped);
      if (isYouTube) {
        const yt = ytPlayerRef.current;
        if (yt && ytReadyRef.current) {
          yt.setVolume(Math.round(clamped * 100));
          if (clamped > 0 && isMuted) {
            yt.unMute();
            setIsMuted(false);
          } else if (clamped === 0) {
            yt.mute();
            setIsMuted(true);
          }
        }
        showHud(clamped === 0 ? 'mute' : 'volume', `${Math.round(clamped * 100)}%`);
        resetHideTimer();
        return;
      }
      const video = videoRef.current;
      if (video) {
        video.volume = clamped;
        if (clamped > 0 && video.muted) {
          video.muted = false;
          setIsMuted(false);
        } else if (clamped === 0) {
          video.muted = true;
          setIsMuted(true);
        }
      }
      showHud(clamped === 0 ? 'mute' : 'volume', `${Math.round(clamped * 100)}%`);
      resetHideTimer();
    },
    [isYouTube, isMuted, showHud, resetHideTimer]
  );

  const toggleMute = useCallback(() => {
    if (isYouTube) {
      const yt = ytPlayerRef.current;
      if (!yt || !ytReadyRef.current) return;
      const nextMuted = !isMuted;
      if (nextMuted) yt.mute();
      else yt.unMute();
      setIsMuted(nextMuted);
      showHud(nextMuted ? 'mute' : 'volume', nextMuted ? 'Muted' : `${Math.round(volume * 100)}%`);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    showHud(nextMuted ? 'mute' : 'volume', nextMuted ? 'Muted' : `${Math.round(volume * 100)}%`);
  }, [isYouTube, isMuted, volume, showHud]);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP errors
    }
  }, []);

  const changeSpeed = useCallback(
    (nextRate: number) => {
      setPlaybackRate(nextRate);
      setShowSpeedMenu(false);
      showHud('speed', `${nextRate}x`);
    },
    [showHud]
  );

  const captureScreenshot = useCallback(
    async (mode: 'download' | 'clipboard') => {
      const video = videoRef.current;
      if (!video || !activeSource || video.videoWidth === 0) return;
      setShowScreenshotMenu(false);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        if (mode === 'download') {
          const dataUrl = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = `${activeSource.title.replace(/\.[^/.]+$/, '')}_${Math.floor(video.currentTime)}s.png`;
          a.click();
          showHud('screenshot', 'Screenshot saved');
        } else {
          if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
            showHud('screenshot', 'Clipboard not supported');
            return;
          }
          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/png')
          );
          if (!blob) {
            showHud('screenshot', 'Blocked by remote CORS');
            return;
          }
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          showHud('screenshot', 'Copied to clipboard');
        }
      } catch {
        showHud('screenshot', 'Blocked by remote CORS');
      }
    },
    [activeSource, showHud]
  );

  const setLoopPointA = useCallback(() => {
    if (!activeSource) return;
    const t = isYouTube ? ytPlayerRef.current?.getCurrentTime?.() ?? currentTime : videoRef.current?.currentTime ?? 0;
    setLoopRange((prev) => ({
      a: t,
      b: prev.b !== null && prev.b > t ? prev.b : null,
    }));
    showHud('loop', `Loop A: ${formatTime(t)}`);
  }, [activeSource, isYouTube, currentTime, showHud]);

  const setLoopPointB = useCallback(() => {
    if (!activeSource) return;
    const t = isYouTube ? ytPlayerRef.current?.getCurrentTime?.() ?? currentTime : videoRef.current?.currentTime ?? 0;
    setLoopRange((prev) => {
      const a = prev.a ?? 0;
      if (t <= a) return { a: t, b: a };
      return { a, b: t };
    });
    showHud('loop', `Loop B: ${formatTime(t)}`);
  }, [activeSource, isYouTube, currentTime, showHud]);

  const clearLoop = useCallback(() => {
    setLoopRange({ a: null, b: null });
    showHud('loop', 'Loop cleared');
  }, [showHud]);

  // Global keyboard shortcuts (input-safe)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        onOpenShortcuts();
        return;
      }

      if (!activeSource || isYouTube) return;

      switch (e.key) {
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          seekBy(-SEEK_STEP_SECONDS);
          break;
        case 'ArrowRight':
          e.preventDefault();
          seekBy(SEEK_STEP_SECONDS);
          break;
        case 'ArrowUp':
          e.preventDefault();
          updateVolume(volume + 0.05);
          break;
        case 'ArrowDown':
          e.preventDefault();
          updateVolume(volume - 0.05);
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 'p':
        case 'P':
          e.preventDefault();
          togglePiP();
          break;
        case 'c':
        case 'C':
          if (subtitle) {
            e.preventDefault();
            setCaptionsEnabled((prev) => {
              const next = !prev;
              showHud('captions', next ? 'Captions On' : 'Captions Off');
              return next;
            });
          }
          break;
        case 's':
        case 'S':
          e.preventDefault();
          captureScreenshot(e.shiftKey ? 'clipboard' : 'download');
          break;
        case 'a':
        case 'A':
          e.preventDefault();
          setLoopPointA();
          break;
        case 'b':
        case 'B':
          e.preventDefault();
          setLoopPointB();
          break;
        case 'r':
        case 'R':
          e.preventDefault();
          clearLoop();
          break;
        case '[': {
          e.preventDefault();
          const idx = SPEED_OPTIONS.indexOf(playbackRate);
          if (idx > 0) changeSpeed(SPEED_OPTIONS[idx - 1]);
          break;
        }
        case ']': {
          e.preventDefault();
          const idx = SPEED_OPTIONS.indexOf(playbackRate);
          if (idx >= 0 && idx < SPEED_OPTIONS.length - 1) changeSpeed(SPEED_OPTIONS[idx + 1]);
          break;
        }
        case ',':
          if (videoRef.current?.paused) {
            e.preventDefault();
            seekTo(currentTime - FRAME_STEP_SECONDS);
          }
          break;
        case '.':
          if (videoRef.current?.paused) {
            e.preventDefault();
            seekTo(currentTime + FRAME_STEP_SECONDS);
          }
          break;
        case 'Home':
          e.preventDefault();
          seekTo(0);
          break;
        case 'End':
          e.preventDefault();
          seekTo(duration);
          break;
        default:
          if (/^[0-9]$/.test(e.key) && duration > 0) {
            e.preventDefault();
            const pct = Number(e.key) / 10;
            seekTo(duration * pct);
          }
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeSource,
    isYouTube,
    togglePlay,
    seekBy,
    updateVolume,
    volume,
    toggleMute,
    toggleFullscreen,
    togglePiP,
    subtitle,
    showHud,
    captureScreenshot,
    setLoopPointA,
    setLoopPointB,
    clearLoop,
    playbackRate,
    changeSpeed,
    currentTime,
    duration,
    seekTo,
    onOpenShortcuts,
  ]);

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    const t = video.currentTime;
    setCurrentTime(t);

    if (video.buffered.length > 0) {
      setBuffered(video.buffered.end(video.buffered.length - 1));
    }

    if (loopRange.a !== null && loopRange.b !== null && t >= loopRange.b) {
      video.currentTime = loopRange.a;
    }

    // Persist playback position to IndexedDB (throttled to ~1s)
    if (activeSource && t > 1 && duration > 0 && t < duration - 2) {
      const now = Date.now();
      if (now - lastSavedAtRef.current >= 1000) {
        lastSavedAtRef.current = now;
        void savePlaybackPosition(activeSource.storageKey, t);
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onDropFiles(e.dataTransfer.files);
    }
  };

  const VolumeIcon = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className="player-shell">
      <div
        ref={containerRef}
        className={`player-stage ${isFullscreen ? 'is-fullscreen' : ''} ${
          !isYouTube && !controlsVisible && isPlaying ? 'hide-cursor' : ''
        }`}
        onMouseMove={resetHideTimer}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {activeSource ? (
          <>
            {isYouTube ? (
              <div className="youtube-stage">
                <div ref={ytHostRef} className="youtube-host" />
              </div>
            ) : (
              <video
                ref={videoRef}
                key={activeSource.id}
                src={activeSource.url}
                className="video-element"
                playsInline
                onClick={togglePlay}
                onDoubleClick={toggleFullscreen}
                onPlay={() => setIsPlaying(true)}
                onPause={() => {
                  setIsPlaying(false);
                  const v = videoRef.current;
                  if (v && activeSource && v.currentTime > 1 && (!v.duration || v.currentTime < v.duration - 2)) {
                    void savePlaybackPosition(activeSource.storageKey, v.currentTime);
                  }
                }}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={() => {
                  const v = videoRef.current;
                  if (!v || !activeSource) return;
                  const videoDuration = v.duration || 0;
                  setDuration(videoDuration);
                  if (v.videoWidth && v.videoHeight) {
                    setResolution(`${v.videoWidth}×${v.videoHeight}`);
                  }
                  void getPlaybackPosition(activeSource.storageKey).then((savedTime) => {
                    if (
                      savedTime !== null &&
                      savedTime > 1 &&
                      (videoDuration === 0 || savedTime < videoDuration - 2) &&
                      videoRef.current === v
                    ) {
                      v.currentTime = savedTime;
                      setCurrentTime(savedTime);
                      showHud('play', `Resumed at ${formatTime(savedTime)}`);
                    }
                  });
                }}
                onEnded={() => {
                  setIsPlaying(false);
                  if (activeSource) {
                    void clearPlaybackPosition(activeSource.storageKey);
                  }
                  if (activeIndex < playlist.length - 1) {
                    onSelectIndex(activeIndex + 1);
                  }
                }}
                onError={() => {
                  setErrorMsg(
                    'Failed to load this video. If using a link, ensure it is a direct video URL (e.g. .mp4/.webm) and allows browser playback.'
                  );
                }}
              >
                {subtitle && (
                  <track
                    key={subtitle.id}
                    kind="subtitles"
                    src={subtitle.url}
                    label={subtitle.label}
                    default={captionsEnabled}
                  />
                )}
              </video>
            )}

            {!isYouTube && captionsEnabled && activeSubtitleLines.length > 0 && (
              <div
                className={`subtitle-overlay ${controlsVisible ? 'controls-up' : ''}`}
                aria-live="off"
              >
                <div className="subtitle-box">
                  {activeSubtitleLines.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              </div>
            )}

            <HudOverlay notification={hud} />

            {errorMsg && (
              <div className="error-banner">
                <AlertCircle size={22} />
                <p>{errorMsg}</p>
              </div>
            )}

            {/* Top Info Overlay (local / direct URL videos only; YouTube uses its native controls) */}
            {!isYouTube && (
              <div className={`player-top-bar ${controlsVisible ? 'visible' : ''}`}>
                <div className="video-meta">
                  <span className="video-title">{activeSource.title}</span>
                  <span className="video-badges">
                    {resolution && <span className="badge">{resolution}</span>}
                    {activeSource.sizeBytes && (
                      <span className="badge">{formatBytes(activeSource.sizeBytes)}</span>
                    )}
                    <span className="badge">
                      {activeSource.kind === 'local' ? 'Local' : 'URL'}
                    </span>
                  </span>
                </div>
              </div>
            )}

            {/* Bottom Controls (local / direct URL videos only; YouTube uses its native controls) */}
            {!isYouTube && (
            <div className={`controls-overlay ${controlsVisible ? 'visible' : ''}`}>
              <SeekBar
                currentTime={currentTime}
                duration={duration}
                buffered={buffered}
                loopRange={loopRange}
                previewVideoUrl={activeSource.url}
                onSeek={seekTo}
              />

              <div className="controls-row">
                <div className="controls-left">
                  <button
                    type="button"
                    className="ctrl-btn"
                    onClick={togglePlay}
                    title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
                  </button>

                  <button
                    type="button"
                    className="ctrl-btn"
                    onClick={() => seekBy(-SEEK_STEP_SECONDS)}
                    title="Backward 10s (←)"
                    aria-label="Backward 10 seconds"
                  >
                    <RotateCcw size={18} />
                  </button>

                  <button
                    type="button"
                    className="ctrl-btn"
                    onClick={() => seekBy(SEEK_STEP_SECONDS)}
                    title="Forward 10s (→)"
                    aria-label="Forward 10 seconds"
                  >
                    <RotateCw size={18} />
                  </button>

                  <div className="volume-group">
                    <button
                      type="button"
                      className="ctrl-btn"
                      onClick={toggleMute}
                      title="Mute / Unmute (M)"
                      aria-label="Mute"
                    >
                      <VolumeIcon size={18} />
                    </button>
                    <input
                      type="range"
                      className="volume-slider"
                      min={0}
                      max={1}
                      step={0.02}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => updateVolume(parseFloat(e.target.value))}
                      aria-label="Volume"
                    />
                  </div>

                  <span className="time-display">
                    {formatTime(currentTime)} <span className="time-sep">/</span> {formatTime(duration)}
                  </span>
                </div>

                <div className="controls-right">
                  {/* A-B Loop Controls */}
                  <div className="ab-group">
                    <button
                      type="button"
                      className={`ctrl-btn text-btn ${loopRange.a !== null ? 'active-ctrl' : ''}`}
                      onClick={setLoopPointA}
                      title="Set Loop Start A (A)"
                    >
                      A
                    </button>
                    <button
                      type="button"
                      className={`ctrl-btn text-btn ${loopRange.b !== null ? 'active-ctrl' : ''}`}
                      onClick={setLoopPointB}
                      title="Set Loop End B (B)"
                    >
                      B
                    </button>
                    {(loopRange.a !== null || loopRange.b !== null) && (
                      <button
                        type="button"
                        className="ctrl-btn active-ctrl"
                        onClick={clearLoop}
                        title="Clear A-B Loop (R)"
                      >
                        <Repeat size={16} />
                      </button>
                    )}
                  </div>

                  {/* Playback Speed */}
                  <div className="speed-wrapper">
                    <button
                      type="button"
                      className={`ctrl-btn text-btn ${playbackRate !== 1 ? 'active-ctrl' : ''}`}
                      onClick={() => {
                        setShowSpeedMenu((s) => !s);
                        setShowScreenshotMenu(false);
                      }}
                      title="Playback Speed ([ / ])"
                    >
                      {playbackRate}x
                    </button>
                    {showSpeedMenu && (
                      <div className="speed-menu">
                        {SPEED_OPTIONS.map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            className={`speed-option ${rate === playbackRate ? 'selected' : ''}`}
                            onClick={() => changeSpeed(rate)}
                          >
                            {rate}x
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {!isYouTube && subtitle && (
                    <button
                      type="button"
                      className={`ctrl-btn ${captionsEnabled ? 'active-ctrl' : ''}`}
                      onClick={() => setCaptionsEnabled((c) => !c)}
                      title="Toggle Subtitles (C)"
                      aria-label="Toggle Subtitles"
                    >
                      <Captions size={18} />
                    </button>
                  )}

                  {/* Screenshot Options (local/direct videos only) */}
                  {!isYouTube && (
                    <div className="speed-wrapper">
                      <button
                        type="button"
                        className={`ctrl-btn ${showScreenshotMenu ? 'active-ctrl' : ''}`}
                        onClick={() => {
                          setShowScreenshotMenu((s) => !s);
                          setShowSpeedMenu(false);
                        }}
                        title="Screenshot Options (S: Save, Shift+S: Copy)"
                        aria-label="Screenshot Options"
                      >
                        <Camera size={18} />
                      </button>
                      {showScreenshotMenu && (
                        <div className="speed-menu action-menu">
                          <button
                            type="button"
                            className="action-option"
                            onClick={() => captureScreenshot('download')}
                          >
                            <Download size={14} />
                            <span>Save as PNG</span>
                          </button>
                          <button
                            type="button"
                            className="action-option"
                            onClick={() => captureScreenshot('clipboard')}
                          >
                            <Copy size={14} />
                            <span>Copy to Clipboard</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {!isYouTube && document.pictureInPictureEnabled && (
                    <button
                      type="button"
                      className="ctrl-btn"
                      onClick={togglePiP}
                      title="Picture-in-Picture (P)"
                      aria-label="Picture in Picture"
                    >
                      <PictureInPicture2 size={18} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="ctrl-btn"
                    onClick={toggleFullscreen}
                    title="Fullscreen (F)"
                    aria-label="Fullscreen"
                  >
                    {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
                  </button>
                </div>
              </div>
            </div>
            )}
          </>
        ) : (
          <div className="empty-stage">
            <div className="empty-icon">
              <Upload size={34} />
            </div>
            <h2>Drop a video file here</h2>
            <p>
              Select a local video from your computer or paste a direct video link above.
              <br />
              Press <kbd>Space</kbd> to play/pause, <kbd>←</kbd> / <kbd>→</kbd> to seek ±10s, and{' '}
              <kbd>?</kbd> for all shortcuts.
            </p>
          </div>
        )}

        {isDragOver && (
          <div className="drop-overlay">
            <Upload size={42} />
            <span>Drop video file(s) to load</span>
          </div>
        )}
      </div>

      {/* Playlist Strip when multiple videos are queued */}
      {playlist.length > 1 && (
        <div className="playlist-bar">
          <div className="playlist-nav">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={activeIndex <= 0}
              onClick={() => onSelectIndex(activeIndex - 1)}
              title="Previous video"
            >
              <SkipBack size={14} />
            </button>
            <span className="playlist-count">
              Queue ({activeIndex + 1}/{playlist.length})
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={activeIndex >= playlist.length - 1}
              onClick={() => onSelectIndex(activeIndex + 1)}
              title="Next video"
            >
              <SkipForward size={14} />
            </button>
          </div>
          <div className="playlist-items">
            {playlist.map((item, idx) => (
              <div
                key={item.id}
                className={`playlist-chip ${idx === activeIndex ? 'active' : ''}`}
                onClick={() => onSelectIndex(idx)}
              >
                <span className="chip-title">{item.title}</span>
                <button
                  type="button"
                  className="chip-remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveFromPlaylist(item.id);
                  }}
                  aria-label={`Remove ${item.title}`}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
