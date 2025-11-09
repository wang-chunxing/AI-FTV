import React, { useEffect, useRef, useState, useCallback } from 'react';
import WaveSurfer from 'wavesurfer.js';
import { Card, Space, Slider, Button, Typography, Tooltip, Progress, Tag } from 'antd';
import {
  PlayCircleOutlined,
  PauseCircleOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
  SoundOutlined,
  MutedOutlined,
  ClockCircleOutlined,
  DownloadOutlined,
  EyeOutlined,
  FileTextOutlined
} from '@ant-design/icons';
import { usePlayerStore } from '../stores/playerStore';
import { API_BASE_URL } from '../constants';

const { Text } = Typography;

interface EnhancedAudioPlayerProps {
  audioUrl: string;
  title?: string;
  autoPlay?: boolean;
  onPlay?: () => void;
  onPause?: () => void;
  onEnded?: () => void;
  onProgress?: (progress: { played: number; playedSeconds: number }) => void;
  showWaveform?: boolean;
  showControls?: boolean;
  showDocumentButton?: boolean;
  onViewDocument?: () => void;
  currentTime?: number;
  duration?: number;
  className?: string;
}

const EnhancedAudioPlayer: React.FC<EnhancedAudioPlayerProps> = ({
  audioUrl,
  title = 'AI生成播客',
  autoPlay = false,
  onPlay,
  onPause,
  onEnded,
  onProgress,
  showWaveform = true,
  showControls = true,
  showDocumentButton = false,
  onViewDocument,
  currentTime = 0,
  duration = 0,
  className = ''
}) => {
  const waveformRef = useRef<HTMLDivElement>(null);
  const wavesurferRef = useRef<WaveSurfer | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  
  const {
    playerState,
    setPlayerState,
    play: storePlay,
    pause: storePause,
    seek: storeSeek,
    setVolume
  } = usePlayerStore();

  const { isPlaying, volume } = playerState;

  // 格式化时间显示
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // 初始化WaveSurfer
  useEffect(() => {
    if (!waveformRef.current || !audioUrl) return;

    // 清理之前的实例
    if (wavesurferRef.current) {
      wavesurferRef.current.destroy();
      wavesurferRef.current = null;
    }

    // 创建新的WaveSurfer实例
    const wavesurfer = WaveSurfer.create({
      container: waveformRef.current,
      waveColor: '#4F46E5',
      progressColor: '#7C3AED',
      cursorColor: '#DC2626',
      cursorWidth: 2,
      barWidth: 2,
      barRadius: 3,
      barGap: 1,
      height: 80,
      normalize: true,
      interact: true,
      mediaControls: false,
      autoplay: false,
      audioRate: playbackRate,
      autoCenter: true,
      minPxPerSec: 1,
      fillParent: true,
      hideScrollbar: true,
      backend: 'MediaElement'
    });

    wavesurferRef.current = wavesurfer;

    // 设置音频源
    const resolvedUrl = audioUrl.startsWith('http') ? audioUrl : `${API_BASE_URL}${audioUrl}`;
    wavesurfer.load(resolvedUrl);

    // 事件监听
    wavesurfer.on('ready', () => {
      setIsReady(true);
      setIsLoading(false);
      setLoadError(null);
      const duration = wavesurfer.getDuration();
      setPlayerState({ duration });
      try {
        wavesurfer.setPlaybackRate(playbackRate);
      } catch (err) {
        console.warn('设置倍速失败，使用默认1.0x:', err);
      }
    });

    wavesurfer.on('play', () => {
      storePlay();
      onPlay?.();
    });

    wavesurfer.on('pause', () => {
      storePause();
      onPause?.();
    });

    wavesurfer.on('finish', () => {
      storePause();
      onEnded?.();
    });

    wavesurfer.on('audioprocess', () => {
      if (wavesurfer.isPlaying()) {
        const currentTime = wavesurfer.getCurrentTime();
        setPlayerState({ currentTime });
        onProgress?.({
          played: currentTime / wavesurfer.getDuration(),
          playedSeconds: currentTime
        });
      }
    });

    wavesurfer.on('interaction', (newTime: number) => {
      storeSeek(newTime);
    });

    wavesurfer.on('error', (error: Error) => {
      console.error('WaveSurfer error:', error);
      setIsLoading(false);
      setIsReady(false);
      setLoadError(error?.message || '音频波形加载失败');
    });

    // 自动播放
    if (autoPlay) {
      wavesurfer.once('ready', () => {
        setTimeout(() => wavesurfer.play(), 100);
      });
    }

    return () => {
      if (wavesurferRef.current) {
        wavesurferRef.current.destroy();
        wavesurferRef.current = null;
      }
    };
  }, [audioUrl, autoPlay]);

  // 倍速调整
  useEffect(() => {
    if (wavesurferRef.current && isReady) {
      try {
        wavesurferRef.current.setPlaybackRate(playbackRate);
      } catch (err) {
        console.warn('更新倍速失败:', err);
      }
    }
  }, [playbackRate, isReady]);

  // 同步音量
  useEffect(() => {
    if (wavesurferRef.current && isReady) {
      wavesurferRef.current.setVolume(volume);
    }
  }, [volume, isReady]);

  // 播放/暂停控制
  const handlePlayPause = useCallback(() => {
    if (!wavesurferRef.current || !isReady) return;
    
    if (isPlaying) {
      wavesurferRef.current.pause();
    } else {
      wavesurferRef.current.play();
    }
  }, [isPlaying, isReady]);

  // 跳转控制
  const handleSeek = useCallback((value: number) => {
    if (!wavesurferRef.current || !isReady) return;
    
    const duration = wavesurferRef.current.getDuration();
    const seekTime = (value / 100) * duration;
    wavesurferRef.current.seekTo(seekTime / duration);
    storeSeek(seekTime);
  }, [isReady, storeSeek]);

  // 音量控制
  const handleVolumeChange = useCallback((value: number) => {
    const newVolume = value / 100;
    setVolume(newVolume);
    if (wavesurferRef.current) {
      wavesurferRef.current.setVolume(newVolume);
    }
  }, [setVolume]);

  // 后退/前进
  const handleSkipBackward = useCallback(() => {
    if (!wavesurferRef.current || !isReady) return;
    const currentTime = wavesurferRef.current.getCurrentTime();
    const newTime = Math.max(0, currentTime - 10);
    const duration = wavesurferRef.current.getDuration();
    wavesurferRef.current.seekTo(newTime / duration);
    storeSeek(newTime);
  }, [isReady, storeSeek]);

  const handleSkipForward = useCallback(() => {
    if (!wavesurferRef.current || !isReady) return;
    const currentTime = wavesurferRef.current.getCurrentTime();
    const duration = wavesurferRef.current.getDuration();
    const newTime = Math.min(duration, currentTime + 10);
    wavesurferRef.current.seekTo(newTime / duration);
    storeSeek(newTime);
  }, [isReady, storeSeek]);

  // 下载音频
  const handleDownload = useCallback(async () => {
    if (!audioUrl) return;
    
    try {
      const response = await fetch(audioUrl.startsWith('http') ? audioUrl : `${API_BASE_URL}${audioUrl}`);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title}.mp3`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Download error:', error);
    }
  }, [audioUrl, title]);

  const currentProgress = isReady ? (wavesurferRef.current?.getCurrentTime() || 0) / (wavesurferRef.current?.getDuration() || 1) * 100 : 0;
  const currentTimeFormatted = isReady ? formatTime(wavesurferRef.current?.getCurrentTime() || 0) : '0:00';
  const durationFormatted = isReady ? formatTime(wavesurferRef.current?.getDuration() || 0) : '0:00';

  return (
    <Card className={`enhanced-audio-player ${className}`} size="small">
      {/* 标题区域 */}
      <div className="mb-4">
        <div className="flex items-center justify-between">
          <div>
            <Text className="text-base font-semibold text-gray-800">{title}</Text>
            <Text className="text-xs text-gray-500 block">AI 智能播客生成</Text>
          </div>
          <Space size="small">
            {showDocumentButton && onViewDocument && (
              <Tooltip title="查看原文档">
                <Button
                  type="text"
                  icon={<FileTextOutlined />}
                  onClick={onViewDocument}
                  size="small"
                />
              </Tooltip>
            )}
            <Tooltip title="下载音频">
              <Button
                type="text"
                icon={<DownloadOutlined />}
                onClick={handleDownload}
                size="small"
              />
            </Tooltip>
          </Space>
        </div>
      </div>

      {/* 波形可视化 */}
      {showWaveform && (
        <div className="mb-4">
          <div className="relative">
            <div
              ref={waveformRef}
              className="w-full h-20 bg-gray-50 rounded-lg border cursor-pointer"
            />
            {isLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-white bg-opacity-80 rounded-lg">
                <div className="text-center">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 mx-auto mb-2"></div>
                  <Text className="text-xs text-gray-600">加载音频波形...</Text>
                </div>
              </div>
            )}
            {loadError && !isLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-white bg-opacity-80 rounded-lg">
                <div className="text-center">
                  <Text className="text-xs text-red-500">波形加载失败，已切换为基础播放器</Text>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 进度条 */}
      <div className="mb-4">
        <Slider
          min={0}
          max={100}
          value={currentProgress}
          onChange={handleSeek}
          disabled={!isReady}
          tooltip={{ formatter: (value) => `${value.toFixed(1)}%` }}
          className="audio-progress-slider"
        />
        <div className="flex justify-between text-xs text-gray-500 mt-1">
          <span>{currentTimeFormatted}</span>
          <span>{durationFormatted}</span>
        </div>
      </div>

      {/* 控制按钮 */}
      {showControls && (
        <div className="flex items-center justify-between">
          <Space size="small">
            <Button
              type="text"
              icon={<StepBackwardOutlined />}
              onClick={handleSkipBackward}
              disabled={!isReady}
              size="small"
            />
            <Button
              type="primary"
              shape="circle"
              icon={isPlaying ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
              onClick={handlePlayPause}
              disabled={!isReady}
              size="middle"
            />
            <Button
              type="text"
              icon={<StepForwardOutlined />}
              onClick={handleSkipForward}
              disabled={!isReady}
              size="small"
            />
          </Space>

          {/* 音量控制 */}
          <Space size="small" className="flex items-center">
            <Button
              type="text"
              icon={volume > 0 ? <SoundOutlined /> : <MutedOutlined />}
              onClick={() => handleVolumeChange(volume > 0 ? 0 : 100)}
              size="small"
            />
            <Slider
              min={0}
              max={100}
              value={volume * 100}
              onChange={handleVolumeChange}
              className="w-20 volume-slider"
              tooltip={{ formatter: (value) => `${value}%` }}
            />
            {/* 倍速控制 */}
            <span className="text-xs text-gray-500 ml-2">倍速</span>
            <Space size="small">
              {[0.75, 1.0, 1.25, 1.5, 2.0].map((rate) => (
                <Button
                  key={rate}
                  type={playbackRate === rate ? 'primary' : 'default'}
                  size="small"
                  disabled={!isReady}
                  onClick={() => setPlaybackRate(rate)}
                >
                  {`${rate}x`}
                </Button>
              ))}
            </Space>
          </Space>
        </div>
      )}

      {/* 基础HTML音频播放器降级方案 */}
      {loadError && (
        <div className="mt-4">
          <audio
            controls
            src={audioUrl.startsWith('http') ? audioUrl : `${API_BASE_URL}${audioUrl}`}
            style={{ width: '100%' }}
          />
        </div>
      )}

      {/* 状态标签 */}
      <div className="mt-3 flex justify-between items-center">
        <Space size="small">
          {isReady && (
            <Tag color="success" className="text-xs">
              音频已加载
            </Tag>
          )}
          {isPlaying && (
            <Tag color="processing" className="text-xs">
              播放中
            </Tag>
          )}
        </Space>
        <Text className="text-xs text-gray-500">
          <ClockCircleOutlined /> {currentTimeFormatted} / {durationFormatted}
        </Text>
      </div>
    </Card>
  );
};

export default EnhancedAudioPlayer;