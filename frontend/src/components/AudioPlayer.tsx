import React, { useRef, useEffect } from 'react';
import { API_BASE_URL } from '../constants';
import { usePlayerStore } from '../stores/playerStore';

export interface AudioPlayerProps {
  audioUrl: string;
  title?: string;
  autoPlay?: boolean;
  onPlay?: () => void;
  onPause?: () => void;
  onEnded?: () => void;
  onProgress?: (progress: { played: number; playedSeconds: number }) => void;
}

const AudioPlayer: React.FC<AudioPlayerProps> = ({
  audioUrl,
  title = 'AI生成播客',
  autoPlay = false,
  onPlay,
  onPause,
  onEnded,
  onProgress,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const volume = usePlayerStore((s) => s.playerState.volume);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    // 显式取消静音并应用全局音量，避免浏览器默认静音或音量为0
    try {
      audio.muted = false;
      audio.volume = Math.max(0, Math.min(1, volume ?? 1));
    } catch (e) {
      console.warn('设置音量/静音失败:', e);
    }

    const handleTimeUpdate = () => {
      if (onProgress && audio.duration) {
        onProgress({
          played: audio.currentTime / audio.duration,
          playedSeconds: audio.currentTime,
        });
      }
    };

    const handleLoaded = () => {
      console.info('Audio loaded. duration=', audio.duration, 'volume=', audio.volume, 'muted=', audio.muted);
    };

    const handleCanPlay = () => {
      console.info('Audio can play. readyState=', audio.readyState);
    };

    const handleVolumeChange = () => {
      console.info('Audio volume change. volume=', audio.volume, 'muted=', audio.muted);
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoaded);
    audio.addEventListener('canplay', handleCanPlay);
    audio.addEventListener('volumechange', handleVolumeChange);

    // 在用户点击播放时，使用 Web Audio 将 <audio> 连接到系统输出，避免浏览器静音/路由问题
    const handlePlayRoute = async () => {
      try {
        const AudioCtx: any = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          try {
            await ctx.resume();
          } catch {}
        }
        if (!sourceNodeRef.current) {
          sourceNodeRef.current = ctx.createMediaElementSource(audio);
          // 创建一个分析器用于记录能量，顺便连到输出
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 2048;
          sourceNodeRef.current.connect(analyser);
          analyser.connect(ctx.destination);
          // 简单能量日志，便于确认是否有实际波形
          const buf = new Uint8Array(analyser.frequencyBinCount);
          const logEnergy = () => {
            analyser.getByteFrequencyData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) sum += buf[i];
            const avg = sum / buf.length;
            if (!audio.paused) {
              console.info('WebAudio energy(avg)=', avg.toFixed(2));
              requestAnimationFrame(logEnergy);
            }
          };
          requestAnimationFrame(logEnergy);
          console.info('Audio routed via WebAudio. ctx.state=', ctx.state);
        }
      } catch (err) {
        console.warn('WebAudio 路由失败:', err);
      }
    };
    audio.addEventListener('play', handlePlayRoute);
    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoaded);
      audio.removeEventListener('canplay', handleCanPlay);
      audio.removeEventListener('volumechange', handleVolumeChange);
      audio.removeEventListener('play', handlePlayRoute);
    };
  }, [onProgress, volume]);

  const isValidAudioUrl = !!audioUrl && typeof audioUrl === 'string';
  const resolvedSrc = audioUrl.startsWith('http') ? audioUrl : `${API_BASE_URL}${audioUrl}`;

  return (
    <div className="bg-white rounded-lg shadow-lg p-4 sm:p-6">
      <div className="mb-4">
        <h3 className="text-base sm:text-lg font-semibold text-gray-800 truncate">{title}</h3>
        <p className="text-xs sm:text-sm text-gray-500">AI 智能播客生成</p>
      </div>

      {!isValidAudioUrl && (
        <div className="text-center py-8">
          <p className="text-gray-500">无效的音频文件地址</p>
        </div>
      )}

      {isValidAudioUrl && (
        <audio
          ref={audioRef}
          src={resolvedSrc}
          controls
          preload="auto"
          crossOrigin="anonymous"
          playsInline
          autoPlay={autoPlay}
          className="w-full"
          onPlay={onPlay}
          onPause={onPause}
          onEnded={onEnded}
          onError={(e) => {
            const target = e.target as HTMLAudioElement;
            // 打印更详细的错误信息与网络状态，便于诊断
            console.error('Audio error:', target.error);
            console.error('Audio networkState:', target.networkState, 'readyState:', target.readyState);
          }}
          onStalled={(e) => {
            const target = e.target as HTMLAudioElement;
            console.warn('Audio stalled. networkState:', target.networkState, 'readyState:', target.readyState);
          }}
          onAbort={(e) => {
            const target = e.target as HTMLAudioElement;
            console.warn('Audio aborted. networkState:', target.networkState, 'readyState:', target.readyState);
          }}
        >
          您的浏览器不支持 audio 标签。
        </audio>
      )}
    </div>
  );
};

export default AudioPlayer;