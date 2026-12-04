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
import { Pause, Play, Volume2, X } from "lucide-react";
import { AlbumArtwork } from "./AlbumArtwork";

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
  pause: () => void;
  stop: () => void;
}

const AudioPreviewContext = createContext<AudioPreviewContextValue>({
  currentTrack: null,
  isPlaying: false,
  progress: 0,
  toggleTrack: () => {},
  pause: () => {},
  stop: () => {},
});

export function useAudioPreview() {
  return useContext(AudioPreviewContext);
}

export function AudioPreviewProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTrack, setCurrentTrack] = useState<PreviewTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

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
      value={{ currentTrack, isPlaying, progress, toggleTrack, pause, stop }}
    >
      {children}

      {/* Floating Editorial Glass Mini-Player */}
      {currentTrack && (
        <div className="fixed bottom-5 right-5 z-50 w-[300px] overflow-hidden rounded-2xl border border-white/15 bg-[#0D0D14]/88 p-3 shadow-[0_24px_60px_rgba(0,0,0,0.85)] backdrop-blur-2xl sm:w-[330px]">
          <div className="flex items-center gap-3">
            <AlbumArtwork
              src={currentTrack.artworkUrl}
              alt={currentTrack.title}
              size="sm"
              rounded="md"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <Volume2 className="h-3 w-3 shrink-0 text-[#FA2D48]" />
                <p className="truncate text-xs font-semibold text-white">
                  {currentTrack.title}
                </p>
              </div>
              <p className="truncate text-[11px] text-white/55">
                {currentTrack.artist} · 30s Preview
              </p>
            </div>
            <button
              onClick={() => toggleTrack(currentTrack)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-black transition hover:bg-white/90"
              aria-label={isPlaying ? "Pause preview" : "Play preview"}
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5 fill-black" />
              ) : (
                <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-black" />
              )}
            </button>
            <button
              onClick={stop}
              className="rounded-full p-1 text-white/45 transition hover:bg-white/10 hover:text-white"
              aria-label="Close preview player"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FA2D48] to-[#38BDF8] transition-all duration-150"
              style={{ width: `${Math.min(100, progress * 100)}%` }}
            />
          </div>
        </div>
      )}
    </AudioPreviewContext.Provider>
  );
}
