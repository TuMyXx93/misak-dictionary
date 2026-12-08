/**
 * AudioPlayerContext — Spec 007 (Medios Escalonados)
 *
 * Contexto global de reproducción de audio con arquitectura single-instance (R-010):
 * - Una única instancia nativa de HTMLAudioElement para toda la aplicación (R-013).
 * - Detención inmediata de cualquier audio previo al iniciar una nueva reproducción.
 * - Estados de reproducción controlados: 'idle' | 'loading' | 'playing' | 'paused' | 'error'.
 * - Preservación estricta de rendimiento (cero dependencias externas pesadas).
 */

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export type AudioPlaybackState = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

function safeResetCurrentTime(audio: HTMLAudioElement): void {
  if (typeof audio.readyState === 'number' && audio.readyState === 0) {
    return;
  }
  try {
    audio.currentTime = 0;
  } catch {
    // WebKit/iOS Safari puede lanzar InvalidStateError si el medio aún no es seekable
  }
}

export interface AudioPlayerContextValue {
  /** ID o UUID del audio actualmente cargado o reproduciéndose */
  currentTrackId: string | null;
  /** Estado de reproducción actual */
  playbackState: AudioPlaybackState;
  /** Mensaje de error descriptivo en caso de fallo */
  errorMessage: string | null;
  /**
   * Reproduce el audio indicado o alterna su reproducción si ya es el activo.
   * Si ya hay otro audio activo, lo detiene inmediatamente (R-010).
   */
  play: (trackId: string, srcUrl: string) => Promise<void>;
  /** Pausa la reproducción actual */
  pause: () => void;
  /** Detiene y resetea la reproducción actual */
  stop: () => void;
  /** Comprueba si el track indicado se está reproduciendo actualmente */
  isPlaying: (trackId: string) => boolean;
  /** Comprueba si el track indicado se está cargando actualmente */
  isLoading: (trackId: string) => boolean;
}

const AudioPlayerContext = createContext<AudioPlayerContextValue | null>(null);

interface AudioPlayerProviderProps {
  children: ReactNode;
}

export const AudioPlayerProvider = ({ children }: AudioPlayerProviderProps) => {
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [playbackState, setPlaybackState] = useState<AudioPlaybackState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Instancia única nativa persistente (R-010, R-013)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playbackStateRef = useRef<AudioPlaybackState>('idle');
  const playSeqRef = useRef(0);

  const updatePlaybackState = useCallback((nextState: AudioPlaybackState) => {
    playbackStateRef.current = nextState;
    setPlaybackState(nextState);
  }, []);

  useEffect(() => {
    // Inicializar singleton nativo de audio
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const handlePlaying = () => {
      updatePlaybackState('playing');
      setErrorMessage(null);
    };

    const handleWaiting = () => {
      if (playbackStateRef.current !== 'idle' && playbackStateRef.current !== 'paused') {
        updatePlaybackState('loading');
      }
    };

    const handlePause = () => {
      // Solo responder a pausas externas mientras estaba reproduciendo (evita pisar transiciones entre pistas)
      if (!audio.ended && playbackStateRef.current === 'playing') {
        updatePlaybackState('paused');
      }
    };

    const handleEnded = () => {
      updatePlaybackState('idle');
      setCurrentTrackId(null);
    };

    const handleError = () => {
      if (playbackStateRef.current === 'idle') {
        return;
      }
      updatePlaybackState('error');
      setErrorMessage(describeMediaError(audio.error));
    };

    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      playSeqRef.current += 1;
      playbackStateRef.current = 'idle';
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audio.pause();
      if (typeof audio.removeAttribute === 'function') {
        audio.removeAttribute('src');
      } else {
        audio.src = '';
      }
      audioRef.current = null;
    };
  }, [updatePlaybackState]);

  const stop = useCallback(() => {
    playSeqRef.current += 1;
    updatePlaybackState('idle');
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      safeResetCurrentTime(audio);
    }
    setCurrentTrackId(null);
    setErrorMessage(null);
  }, [updatePlaybackState]);

  const pause = useCallback(() => {
    playSeqRef.current += 1;
    updatePlaybackState('paused');
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
    }
  }, [updatePlaybackState]);

  const runPlaybackAttempt = useCallback(
    async (audio: HTMLAudioElement, seq: number, fallbackMessage: string) => {
      try {
        await audio.play();
        if (playSeqRef.current === seq) {
          updatePlaybackState('playing');
        }
      } catch (err) {
        if (playSeqRef.current !== seq) {
          return;
        }
        if (isAbortError(err)) {
          // Navegadores móviles lanzan AbortError cuando otro gesto o cambio de pista interrumpe play()
          updatePlaybackState('idle');
          setCurrentTrackId(null);
          return;
        }
        updatePlaybackState('error');
        setErrorMessage(err instanceof Error && err.message ? err.message : fallbackMessage);
      }
    },
    [updatePlaybackState],
  );

  const play = useCallback(
    async (trackId: string, srcUrl: string) => {
      const audio = audioRef.current;
      if (!audio) return;

      // Si se pulsa sobre el mismo track activo
      if (currentTrackId === trackId) {
        if (playbackStateRef.current === 'loading') {
          // Permite cancelar limpiamente una carga colgada sin dejar el spinner bloqueado
          stop();
          return;
        }

        if (playbackStateRef.current === 'playing') {
          pause();
          return;
        }

        if (playbackStateRef.current === 'paused') {
          const seq = ++playSeqRef.current;
          updatePlaybackState('loading');
          setErrorMessage(null);
          await runPlaybackAttempt(audio, seq, 'Error al reanudar la reproducción');
          return;
        }

        if (playbackStateRef.current === 'error') {
          const seq = ++playSeqRef.current;
          updatePlaybackState('loading');
          setErrorMessage(null);
          safeResetCurrentTime(audio);
          audio.src = srcUrl;
          await runPlaybackAttempt(audio, seq, 'Error al reproducir el archivo de audio');
          return;
        }
      }

      // Si es un track diferente o el reproductor estaba idle (R-010 Single-Instance)
      const seq = ++playSeqRef.current;
      updatePlaybackState('loading');
      audio.pause();
      safeResetCurrentTime(audio);

      // Notificar a reproductores de video culturales para exclusión mutua audiovisual
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('misak:audio-play', { detail: { trackId } }));
      }

      setCurrentTrackId(trackId);
      setErrorMessage(null);

      // Asignar src sin invocar audio.load() redundante para preservar el gesto de usuario en Safari iOS
      audio.src = srcUrl;
      await runPlaybackAttempt(
        audio,
        seq,
        'Error al iniciar la reproducción del audio comunitario',
      );
    },
    [currentTrackId, pause, runPlaybackAttempt, stop, updatePlaybackState],
  );

  const isPlaying = useCallback(
    (trackId: string) => {
      return currentTrackId === trackId && playbackState === 'playing';
    },
    [currentTrackId, playbackState],
  );

  const isLoading = useCallback(
    (trackId: string) => {
      return currentTrackId === trackId && playbackState === 'loading';
    },
    [currentTrackId, playbackState],
  );

  const value = useMemo<AudioPlayerContextValue>(
    () => ({
      currentTrackId,
      playbackState,
      errorMessage,
      play,
      pause,
      stop,
      isPlaying,
      isLoading,
    }),
    [currentTrackId, playbackState, errorMessage, play, pause, stop, isPlaying, isLoading],
  );

  return <AudioPlayerContext.Provider value={value}>{children}</AudioPlayerContext.Provider>;
};

// biome-ignore lint/style/useComponentExportOnlyModules: hook exportado junto a su provider para cohesión del contexto
export const useAudioPlayer = (): AudioPlayerContextValue => {
  const context = useContext(AudioPlayerContext);
  if (!context) {
    throw new Error('useAudioPlayer debe ser utilizado dentro de un AudioPlayerProvider');
  }
  return context;
};

// biome-ignore lint/style/useComponentExportOnlyModules: hook opcional para coordinar video y audio sin acoplar árboles de test aislados
export const useOptionalAudioPlayer = (): AudioPlayerContextValue | null =>
  useContext(AudioPlayerContext);

function isAbortError(err: unknown): boolean {
  if (err instanceof Error) {
    return err.name === 'AbortError';
  }
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'AbortError'
  );
}

function describeMediaError(mediaError: MediaError | null): string {
  if (!mediaError) {
    return 'No se pudo reproducir el archivo de audio comunitario.';
  }
  switch (mediaError.code) {
    case 1:
      return 'La reproducción del audio fue cancelada antes de completarse.';
    case 2:
      return 'Error de red al cargar el audio comunitario.';
    case 3:
      return 'El formato o flujo del archivo de audio no pudo decodificarse.';
    case 4:
      return 'Fuente de audio no disponible o no compatible en este dispositivo.';
    default:
      return 'No se pudo reproducir el archivo de audio comunitario.';
  }
}
