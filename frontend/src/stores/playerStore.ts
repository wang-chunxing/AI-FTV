import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PlayerState } from '../types';
import { DEFAULT_VOLUME, DEFAULT_PLAYBACK_RATE, STORAGE_KEYS } from '../constants';

interface PlayerStore {
  playerState: PlayerState;
  currentTaskId: string | null;
  isPlayerVisible: boolean;
  
  // 操作函数
  setPlayerState: (state: Partial<PlayerState>) => void;
  setCurrentTaskId: (taskId: string | null) => void;
  setPlayerVisible: (visible: boolean) => void;
  play: () => void;
  pause: () => void;
  seek: (time: number) => void;
  setVolume: (volume: number) => void;
  setPlaybackRate: (rate: number) => void;
  resetPlayer: () => void;
}

export const usePlayerStore = create<PlayerStore>()(
  persist(
    (set, get) => ({
      playerState: {
        isPlaying: false,
        currentTime: 0,
        duration: 0,
        volume: DEFAULT_VOLUME,
        playbackRate: DEFAULT_PLAYBACK_RATE
      },
      currentTaskId: null,
      isPlayerVisible: false,
      
      setPlayerState: (state) => set((prev) => ({
        playerState: { ...prev.playerState, ...state }
      })),
      
      setCurrentTaskId: (taskId) => set({ currentTaskId: taskId }),
      
      setPlayerVisible: (visible) => set({ isPlayerVisible: visible }),
      
      play: () => set((prev) => ({
        playerState: { ...prev.playerState, isPlaying: true }
      })),
      
      pause: () => set((prev) => ({
        playerState: { ...prev.playerState, isPlaying: false }
      })),
      
      seek: (time) => set((prev) => ({
        playerState: { ...prev.playerState, currentTime: time }
      })),
      
      setVolume: (volume) => set((prev) => ({
        playerState: { ...prev.playerState, volume }
      })),
      
      setPlaybackRate: (rate) => set((prev) => ({
        playerState: { ...prev.playerState, playbackRate: rate }
      })),
      
      resetPlayer: () => set((prev) => ({
        playerState: {
          isPlaying: false,
          currentTime: 0,
          duration: 0,
          volume: prev.playerState.volume,
          playbackRate: prev.playerState.playbackRate
        },
        currentTaskId: null,
        isPlayerVisible: false
      }))
    }),
    {
      name: STORAGE_KEYS.PLAYER_SETTINGS,
      partialize: (state) => ({
        playerState: {
          volume: state.playerState.volume,
          playbackRate: state.playerState.playbackRate
        }
      })
    }
  )
);