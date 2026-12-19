import React, { useRef, useState, useCallback, useEffect } from 'react';
import type { LoopRange } from '../types/player';
import { formatTime } from '../utils/formatTime';

interface SeekBarProps {
  currentTime: number;
  duration: number;
  buffered: number;
  loopRange: LoopRange;
  onSeek: (time: number) => void;
}

export const SeekBar: React.FC<SeekBarProps> = ({
  currentTime,
  duration,
  buffered,
  loopRange,
  onSeek,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPercent, setHoverPercent] = useState<number>(0);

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
      {hoverTime !== null && duration > 0 && (
        <div
          className="seekbar-tooltip"
          style={{ left: `${Math.min(Math.max(hoverPercent, 4), 96)}%` }}
        >
          {formatTime(hoverTime)}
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
