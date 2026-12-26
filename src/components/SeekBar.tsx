import React, { useRef, useState, useCallback, useEffect } from 'react';
import type { LoopRange } from '../types/player';
import { formatTime } from '../utils/formatTime';

interface SeekBarProps {
  currentTime: number;
  duration: number;
  buffered: number;
  loopRange: LoopRange;
  previewVideoUrl?: string | null;
  onSeek: (time: number) => void;
}

const PREVIEW_WIDTH = 160;
const PREVIEW_HEIGHT = 90;

export const SeekBar: React.FC<SeekBarProps> = ({
  currentTime,
  duration,
  buffered,
  loopRange,
  previewVideoUrl,
  onSeek,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const isSeekingPreviewRef = useRef(false);

  const [isDragging, setIsDragging] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPercent, setHoverPercent] = useState<number>(0);
  const [hasPreviewFrame, setHasPreviewFrame] = useState(false);

  // Reset preview frame state when video URL changes
  useEffect(() => {
    setHasPreviewFrame(false);
    pendingSeekRef.current = null;
    isSeekingPreviewRef.current = false;
  }, [previewVideoUrl]);

  const flushPreviewSeek = useCallback((targetTime: number) => {
    const pv = previewVideoRef.current;
    if (!pv || pv.readyState < 1) return;

    if (isSeekingPreviewRef.current) {
      pendingSeekRef.current = targetTime;
      return;
    }

    if (Math.abs(pv.currentTime - targetTime) < 0.15) {
      return;
    }

    isSeekingPreviewRef.current = true;
    try {
      pv.currentTime = targetTime;
    } catch {
      isSeekingPreviewRef.current = false;
    }
  }, []);

  const handlePreviewSeeked = useCallback(() => {
    isSeekingPreviewRef.current = false;
    const pv = previewVideoRef.current;
    const canvas = previewCanvasRef.current;

    if (pv && canvas && pv.videoWidth > 0 && pv.videoHeight > 0) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const videoAspect = pv.videoWidth / pv.videoHeight;
        const canvasAspect = canvas.width / canvas.height;
        let drawW = canvas.width;
        let drawH = canvas.height;
        let drawX = 0;
        let drawY = 0;

        if (videoAspect > canvasAspect) {
          drawH = canvas.width / videoAspect;
          drawY = (canvas.height - drawH) / 2;
        } else {
          drawW = canvas.height * videoAspect;
          drawX = (canvas.width - drawW) / 2;
        }

        try {
          ctx.drawImage(pv, drawX, drawY, drawW, drawH);
          setHasPreviewFrame(true);
        } catch {
          setHasPreviewFrame(false);
        }
      }
    }

    if (pendingSeekRef.current !== null) {
      const next = pendingSeekRef.current;
      pendingSeekRef.current = null;
      flushPreviewSeek(next);
    }
  }, [flushPreviewSeek]);

  const calcTimeFromClientX = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track || duration <= 0) return { time: 0, percent: 0 };
      const rect = track.getBoundingClientRect();
      const ratio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
      return { time: ratio * duration, percent: ratio * 100 };
    },
    [duration]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    const { time } = calcTimeFromClientX(e.clientX);
    onSeek(time);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const { time, percent } = calcTimeFromClientX(e.clientX);
    setHoverTime(time);
    setHoverPercent(percent);
    if (previewVideoUrl && duration > 0) {
      flushPreviewSeek(time);
    }
    if (isDragging) {
      onSeek(time);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setIsDragging(false);
    }
  };

  useEffect(() => {
    if (!isDragging) return;
    const stopDrag = () => setIsDragging(false);
    window.addEventListener('pointerup', stopDrag);
    return () => window.removeEventListener('pointerup', stopDrag);
  }, [isDragging]);

  const progressPercent = duration > 0 ? Math.min((currentTime / duration) * 100, 100) : 0;
  const bufferedPercent = duration > 0 ? Math.min((buffered / duration) * 100, 100) : 0;

  const loopAPercent =
    duration > 0 && loopRange.a !== null ? Math.min((loopRange.a / duration) * 100, 100) : null;
  const loopBPercent =
    duration > 0 && loopRange.b !== null ? Math.min((loopRange.b / duration) * 100, 100) : null;

  const showPreviewCard = Boolean(previewVideoUrl && hoverTime !== null && duration > 0);
  const tooltipLeft = showPreviewCard
    ? Math.min(Math.max(hoverPercent, 9), 91)
    : Math.min(Math.max(hoverPercent, 4), 96);

  return (
    <div
      ref={trackRef}
      className="seekbar-container"
      role="slider"
      aria-label="Video progress"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(currentTime)}
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        if (!isDragging) setHoverTime(null);
      }}
    >
      {/* Hidden secondary video element used only to decode hover preview frames */}
      {previewVideoUrl && (
        <video
          ref={previewVideoRef}
          key={previewVideoUrl}
          src={previewVideoUrl}
          muted
          playsInline
          preload="auto"
          className="seekbar-hidden-video"
          aria-hidden="true"
          onSeeked={handlePreviewSeeked}
        />
      )}

      {hoverTime !== null && duration > 0 && (
        <div
          className={`seekbar-tooltip ${showPreviewCard ? 'has-preview' : ''}`}
          style={{ left: `${tooltipLeft}%` }}
        >
          {showPreviewCard && (
            <canvas
              ref={previewCanvasRef}
              width={PREVIEW_WIDTH}
              height={PREVIEW_HEIGHT}
              className={`seekbar-preview-canvas ${hasPreviewFrame ? 'ready' : ''}`}
            />
          )}
          <span className="seekbar-tooltip-time">{formatTime(hoverTime)}</span>
        </div>
      )}

      <div className="seekbar-track">
        <div className="seekbar-buffered" style={{ width: `${bufferedPercent}%` }} />

        {loopAPercent !== null && loopBPercent !== null && (
          <div
            className="seekbar-loop-range"
            style={{
              left: `${Math.min(loopAPercent, loopBPercent)}%`,
              width: `${Math.abs(loopBPercent - loopAPercent)}%`,
            }}
          />
        )}

        <div className="seekbar-played" style={{ width: `${progressPercent}%` }}>
          <div className={`seekbar-thumb ${isDragging ? 'dragging' : ''}`} />
        </div>

        {loopAPercent !== null && (
          <div
            className="seekbar-marker seekbar-marker-a"
            style={{ left: `${loopAPercent}%` }}
            title={`Loop Start (A): ${formatTime(loopRange.a!)}`}
          />
        )}
        {loopBPercent !== null && (
          <div
            className="seekbar-marker seekbar-marker-b"
            style={{ left: `${loopBPercent}%` }}
            title={`Loop End (B): ${formatTime(loopRange.b!)}`}
          />
        )}
      </div>
    </div>
  );
};
