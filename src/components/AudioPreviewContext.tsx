"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { Pause, Play, X } from "lucide-react";

export interface PreviewTrack {
  title: string;
  artist: string;
  artworkUrl?: string;
  previewUrl: string;
}

interface AudioPreviewContextValue {
  currentTrack: PreviewTrack | null;
  isPlaying: boolean;
  progress: number;
  toggleTrack: (track: PreviewTrack) => void;
  play: (track: PreviewTrack) => void;
  pause: () => void;
  stop: () => void;
  setPlayerHidden: (hidden: boolean) => void;
}

const AudioPreviewContext = createContext<AudioPreviewContextValue>({
  currentTrack: null,
  isPlaying: false,
  progress: 0,
  toggleTrack: () => {},
  play: () => {},
  pause: () => {},
  stop: () => {},
  setPlayerHidden: () => {},
});

export function useAudioPreview() {
  return useContext(AudioPreviewContext);
}

export function AudioPreviewProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTrack, setCurrentTrack] = useState<PreviewTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [playerHidden, setPlayerHidden] = useState(false);

  useEffect(() => {
    const audio = new Audio();
    audio.volume = 0.72;
    audioRef.current = audio;

    const onTimeUpdate = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setProgress(audio.currentTime / audio.duration);
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      setProgress(0);
    };
    const onPause = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("play", onPlay);

    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("play", onPlay);
    };
  }, []);

  const toggleTrack = useCallback(
    (track: PreviewTrack) => {
      const audio = audioRef.current;
      if (!audio || !track.previewUrl) return;

      if (currentTrack?.previewUrl === track.previewUrl) {
        if (audio.paused) {
          audio.play().catch(() => {});
        } else {
          audio.pause();
        }
        return;
      }

      audio.src = track.previewUrl;
      audio.currentTime = 0;
      setCurrentTrack(track);
      setProgress(0);
      audio.play().catch(() => {});
    },
    [currentTrack]
  );

  const play = useCallback((track: PreviewTrack) => {
    const audio = audioRef.current;
    if (!audio || !track.previewUrl) return;
    if (audio.src !== track.previewUrl) {
      audio.src = track.previewUrl;
      audio.currentTime = 0;
      setCurrentTrack(track);
      setProgress(0);
    }
    audio.play().catch(() => {});
  }, []);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setCurrentTrack(null);
    setIsPlaying(false);
    setProgress(0);
  }, []);

  return (
    <AudioPreviewContext.Provider
      value={{ currentTrack, isPlaying, progress, toggleTrack, play, pause, stop, setPlayerHidden }}
    >
      {children}

      {currentTrack && !playerHidden && (
        <div className="fixed bottom-4 left-1/2 z-50 w-[min(92vw,360px)] -translate-x-1/2 overflow-hidden rounded-full bg-ink p-1.5 pr-3 text-paper shadow-[0_20px_50px_-12px_rgba(13,13,15,0.6)] sm:left-auto sm:right-5 sm:translate-x-0">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentTrack.artworkUrl}
              alt=""
              className={`h-10 w-10 shrink-0 rounded-full object-cover ${isPlaying ? "spin-slow" : ""}`}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold">{currentTrack.title}</p>
              <p className="truncate text-[11px] text-paper/55">{currentTrack.artist} · preview</p>
            </div>
            <button
              onClick={() => toggleTrack(currentTrack)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lime text-ink"
              aria-label={isPlaying ? "Pause preview" : "Play preview"}
            >
              {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
            </button>
            <button
              onClick={stop}
              className="rounded-full p-1 text-paper/45 transition hover:text-paper"
              aria-label="Close player"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-[2px] bg-paper/10">
            <div className="h-full bg-lime transition-[width] duration-150" style={{ width: `${Math.min(100, progress * 100)}%` }} />
          </div>
        </div>
      )}
    </AudioPreviewContext.Provider>
  );
}
