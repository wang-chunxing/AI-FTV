import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, Typography, Button, Space, Alert, Spin, Descriptions, Tag, Progress, Empty, Collapse, Modal, Input } from 'antd';
import { ArrowLeftOutlined, DownloadOutlined, HistoryOutlined, FileTextOutlined, EyeOutlined, AudioOutlined } from '@ant-design/icons';
import EnhancedAudioPlayer from '../components/EnhancedAudioPlayer';
// 移除 OnlyOfficeViewer，改用内置 Modal 文本预览
import { useTaskStore, useUIStore } from '../stores';
import { taskService, websocketService } from '../services';
import { PodcastTask, TaskStatus, PodcastScript, ScriptSegment } from '../types';
import { ROUTES, API_BASE_URL } from '../constants';

const { Title, Paragraph, Text } = Typography;

const PlayerPage: React.FC = () => {
  const { taskId } = useParams<{ taskId: string }>();
  const navigate = useNavigate();
  const { getTaskById, setCurrentTask, updateTask } = useTaskStore();
  const { setLoading, setError } = useUIStore();
  
  const [task, setTask] = useState<PodcastTask | null>(null);
  const [audioUrl, setAudioUrl] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setErrorState] = useState<string>('');
  const pollingStopperRef = useRef<(() => void) | null>(null);
  const [audioInfo, setAudioInfo] = useState<{
    duration?: number;
    format?: string;
    contentType?: string;
    isSilent?: boolean;
    clientSilent?: boolean;
    clientRMS?: number;
  } | null>(null);
  const [script, setScript] = useState<PodcastScript | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [documentUrl, setDocumentUrl] = useState<string>('');
  const [documentVisible, setDocumentVisible] = useState<boolean>(false);
  const [documentTitle, setDocumentTitle] = useState<string>('');
  const [documentContent, setDocumentContent] = useState<string>('');
  const [documentLoading, setDocumentLoading] = useState<boolean>(false);
  const [documentError, setDocumentError] = useState<string>('');
  const [currentAudioTime, setCurrentAudioTime] = useState<number>(0);
  const scriptContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null);
  const lastProgressUpdateRef = useRef<number>(0);

  // 将后端返回的脚本归一化为 PodcastScript
  const normalizeScript = (
    raw: any,
    taskId: string,
    duration?: number
  ): PodcastScript => {
    // 调试：记录原始脚本结构
    try {
      console.debug('[PlayerPage] 原始脚本响应:', raw);
    } catch {}
    // 后端返回可能是 {success, data} 包裹或直接数组或对象
    let payload: any = [];
    if (Array.isArray(raw)) {
      payload = raw;
    } else if (Array.isArray(raw?.data)) {
      payload = raw.data;
    } else if (raw?.data && typeof raw.data === 'object') {
      // 某些情况下可能返回对象键为 turns/script 等
      const obj = raw.data as any;
      if (Array.isArray(obj.turns)) payload = obj.turns;
      else if (Array.isArray(obj.script)) payload = obj.script;
      else if (Array.isArray(obj.segments)) payload = obj.segments;
      else payload = [];
    }

    const turns: Array<{ speaker?: string; text?: string; start?: number; end?: number; startTime?: number; endTime?: number; timeStart?: number; timeEnd?: number }> = payload as any[];
    const total = turns.length || 0;

    // 优先使用后端提供的时间戳字段
    const pickTime = (turn: any, keyCandidates: string[]): number | undefined => {
      for (const k of keyCandidates) {
        const v = turn?.[k];
        if (typeof v === 'number' && isFinite(v)) return v;
        if (typeof v === 'string') {
          const num = Number(v);
          if (!Number.isNaN(num) && isFinite(num)) return num;
        }
      }
      return undefined;
    };

    let segments: ScriptSegment[] = turns.map((turn, index) => {
      const start = pickTime(turn, ['startTime', 'start', 'timeStart', 'begin']);
      const end = pickTime(turn, ['endTime', 'end', 'timeEnd', 'finish']);
      return {
        id: `${taskId}-${index}`,
        index,
        text: String(turn?.text ?? ''),
        type: 'content',
        speaker: (turn?.speaker === 'host' || turn?.speaker === '主持人') ? 'host' : 'guest',
        startTime: typeof start === 'number' ? start : undefined,
        endTime: typeof end === 'number' ? end : undefined,
      } as ScriptSegment;
    });

    const hasAnyTimestamps = segments.some(s => typeof s.startTime === 'number' || typeof s.endTime === 'number');

    if (!hasAnyTimestamps) {
      // 无时间戳：按阅读速率估算每段时长，并整体贴合音频总时长
      const readingRateCharsPerSecond = 3; // 放慢阅读速率估算，避免滚动过快
      const minSegmentSeconds = 5; // 提高最短段落时长
      const lengths = segments.map(s => (s.text || '').length || 0);
      const baseTotalTime = lengths.reduce((sum, len) => sum + (len / readingRateCharsPerSecond), 0);
      const targetTotal = typeof duration === 'number' && duration > 0 ? duration : baseTotalTime;
      const scale = baseTotalTime > 0 ? (targetTotal / baseTotalTime) : 1;

      let cursor = 0;
      segments = segments.map((seg, i) => {
        const len = lengths[i];
        let segDur = (len / readingRateCharsPerSecond) * scale;
        segDur = Math.max(minSegmentSeconds, segDur);
        const start = cursor;
        const end = start + segDur;
        cursor = end;
        return {
          ...seg,
          startTime: Math.floor(start),
          endTime: Math.ceil(end)
        };
      });

      // 若有总时长，最后一段贴齐总时长
      if (typeof duration === 'number' && duration > 0 && segments.length > 0) {
        segments[segments.length - 1].endTime = Math.floor(duration);
      }
    } else {
      // 有时间戳：清理不合理时间并排序
      segments = segments.map((seg, i) => {
        let s = typeof seg.startTime === 'number' ? seg.startTime! : undefined;
        let e = typeof seg.endTime === 'number' ? seg.endTime! : undefined;
        if (typeof s === 'number' && typeof e === 'number' && e < s) {
          // 交换或修正
          const tmp = s; s = e; e = tmp;
        }
        // 若缺失某一端，用索引填充近似时间
        if (s === undefined) s = i * (typeof duration === 'number' && duration > 0 ? (duration / Math.max(1, total)) : i);
        if (e === undefined) e = (s || 0) + Math.max(1, (typeof duration === 'number' && duration > 0 ? (duration / Math.max(1, total)) : 1));
        return { ...seg, startTime: Math.floor(s!), endTime: Math.ceil(e!) };
      }).sort((a, b) => (a.startTime! - b.startTime!));
      // 贴齐总时长
      if (typeof duration === 'number' && duration > 0 && segments.length > 0) {
        segments[segments.length - 1].endTime = Math.max(segments[segments.length - 1].endTime || 0, Math.floor(duration));
      }
    }

    const content = segments.map(s => s.text).join('\n\n');
    const wordCount = content.length;
    const estimatedDuration = Math.max(0, Math.floor(duration || total * 10));

    return {
      id: taskId,
      taskId,
      content,
      segments,
      metadata: {
        wordCount,
        estimatedDuration,
        language: 'zh-CN'
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  };

  const setupWebSocketListeners = () => {
    // 连接 WebSocket 服务
    websocketService.connect();

    // 连接事件
    websocketService.onConnect(() => {
      // 订阅任务进度
      if (taskId) {
        websocketService.subscribeToTask(taskId, (data) => {
          // 统一处理进度/完成/错误消息
          updateTask(taskId, {
            progress: data.progress,
            status: data.status as any,
            message: data.message,
          });

          // 如果任务完成且有音频URL，更新播放器并获取音频信息
          if (data.status === TaskStatus.COMPLETED) {
            const url = `${API_BASE_URL}/api/tasks/${taskId}/audio`;
            setAudioUrl(url);
            setErrorState('');
            // 获取后端结果并进行前端静音检测
            taskService.getTaskResult(taskId)
              .then((res) => {
                setAudioInfo(res);
                analyzeAudioSilence(url);
              })
              .catch((e) => {
                console.warn('获取任务结果失败:', e);
                analyzeAudioSilence(url);
              });
          }
        });
      }
    });

    websocketService.onError((error) => {
      console.error('WebSocket error:', error);
      setErrorState('实时连接不可用，将使用轮询方式更新');
      // 轮询降级逻辑
      if (taskId && !pollingStopperRef.current) {
        pollingStopperRef.current = taskService.pollTaskProgress(
          taskId,
          (data) => {
            updateTask(taskId, {
              progress: data.progress,
              status: data.status as any,
              message: data.message,
            });

            if (data.status === TaskStatus.COMPLETED) {
              const url = `${API_BASE_URL}/api/tasks/${taskId}/audio`;
              setAudioUrl(url);
              taskService.getTaskResult(taskId)
                .then((res) => {
                  setAudioInfo(res);
                  analyzeAudioSilence(url);
                })
                .catch((e) => {
                  console.warn('获取任务结果失败:', e);
                  analyzeAudioSilence(url);
                });
            }
          },
          (result) => {
            const url = `${API_BASE_URL}/api/tasks/${taskId}/audio`;
            setAudioUrl(url);
            setAudioInfo(result as any);
            analyzeAudioSilence(url);
          },
          (errMsg) => {
            setErrorState(`轮询失败: ${errMsg}`);
          },
          2000
        );
      }
    });

    websocketService.onDisconnect(() => {
      console.log('WebSocket disconnected');
      // 断开时也尝试轮询降级
      if (taskId && !pollingStopperRef.current) {
        pollingStopperRef.current = taskService.pollTaskProgress(
          taskId,
          (data) => {
            updateTask(taskId, {
              progress: data.progress,
              status: data.status as any,
              message: data.message,
            });

            if (data.status === TaskStatus.COMPLETED) {
              const url = `${API_BASE_URL}/api/tasks/${taskId}/audio`;
              setAudioUrl(url);
              taskService.getTaskResult(taskId)
                .then((res) => {
                  setAudioInfo(res);
                  analyzeAudioSilence(url);
                })
                .catch((e) => {
                  console.warn('获取任务结果失败:', e);
                  analyzeAudioSilence(url);
                });
            }
          },
          (result) => {
            const url = `${API_BASE_URL}/api/tasks/${taskId}/audio`;
            setAudioUrl(url);
            setAudioInfo(result as any);
            analyzeAudioSilence(url);
          },
          (errMsg) => {
            setErrorState(`轮询失败: ${errMsg}`);
          },
          2000
        );
      }
    });
  };

  const ensureAudioUrlAvailable = async (id: string) => {
    try {
      const testUrl = `${API_BASE_URL}/api/tasks/${id}/audio`;
      // 优先使用范围请求探测音频存在，兼容不支持HEAD的服务端
      let resp: Response | null = null;
      try {
        resp = await fetch(testUrl, { method: 'GET', headers: { Range: 'bytes=0-1' } });
      } catch (e) {
        console.warn('范围请求探测失败，尝试普通GET:', e);
      }

      if (!resp || (!resp.ok && resp.status !== 206)) {
        // 回退为普通GET探测（不读取主体），部分服务返回200或206即可
        try {
          resp = await fetch(testUrl, { method: 'GET' });
        } catch (e) {
          console.warn('普通GET探测失败:', e);
        }
      }

      if (resp && (resp.ok || resp.status === 206)) {
        const url = testUrl;
        setAudioUrl(url);
        analyzeAudioSilence(url);
        setErrorState('');
      } else {
        setErrorState('音频暂不可用或任务尚未完成');
      }
    } catch (e) {
      console.error('HEAD 音频检查失败:', e);
      setErrorState('无法访问音频接口');
    }
  };

  useEffect(() => {
    if (!taskId) {
      setErrorState('无效的任务ID');
      setIsLoading(false);
      return;
    }

    loadTaskDetails();

    if (taskId) {
      setupWebSocketListeners();
    }

    return () => {
      setCurrentTask(null);
      setAudioUrl('');
      // 取消订阅但不强制断开连接，保持全局连接状态
      if (taskId) {
        websocketService.unsubscribeFromTask(taskId);
      }
      // 停止轮询
      if (pollingStopperRef.current) {
        pollingStopperRef.current();
        pollingStopperRef.current = null;
      }
  };
  }, [taskId]);

  const loadTaskDetails = async () => {
    if (!taskId) return;

    try {
      setIsLoading(true);
      setErrorState('');

      // 先从本地存储获取任务
      const localTask = getTaskById(taskId);
      if (localTask) {
        setTask(localTask);
      }

      // 从服务器获取最新任务详情
      const response = await taskService.getTask(taskId);
      if (response.success && response.data) {
        const taskData = response.data;
        setTask(taskData);
        setCurrentTask(taskData);
        updateTask(taskId, taskData as any);

        // 无论任务状态，先设置原始文档URL与标题，方便预览/下载
        try {
          const originalDocUrl = `${API_BASE_URL}/api/tasks/${taskId}/document`;
          setDocumentUrl(originalDocUrl);
          setDocumentTitle(taskData.filename || '原始文档');
        } catch (err) {
          console.warn('初始化文档URL失败:', err);
        }
        
        // 如果任务已完成，获取音频URL
        if (taskData.status === TaskStatus.COMPLETED) {
          const url = `${API_BASE_URL}/api/tasks/${taskId}/audio`;
          setAudioUrl(url);
          let resultInfo: { audioUrl: string; duration: number; format?: string; contentType?: string; isSilent?: boolean } | null = null;
          try {
            resultInfo = await taskService.getTaskResult(taskId);
            setAudioInfo(resultInfo);
            analyzeAudioSilence(url);
          } catch (e) {
            console.warn('获取任务结果失败:', e);
            analyzeAudioSilence(url);
          }
          // 加载脚本内容，使用准确的音频时长进行归一化
          try {
            const rawScript = await taskService.getTaskScript(taskId);
            console.debug('[PlayerPage] 获取到脚本响应:', rawScript);
            const normalized = normalizeScript(rawScript, taskId, (resultInfo?.duration || 0));
            if (normalized.segments.length > 0) {
              setScript(normalized);
            } else {
              console.warn('脚本为空或未按预期返回');
            }
          } catch (err) {
            console.warn('获取脚本失败:', err);
          }

          // 文档URL在上方已初始化，此处不再依赖OnlyOffice
        } else if (taskData.status === TaskStatus.FAILED) {
          setErrorState('任务处理失败，无法播放音频');
        } else if (taskData.status === TaskStatus.PROCESSING) {
          // 如果任务还在处理中，继续监听进度
          setupWebSocketListeners();
          setErrorState('任务正在处理中，请稍候...');
          // 降级尝试：即使未完成也尝试拉取脚本，便于预览
          try {
            const rawScript = await taskService.getTaskScript(taskId);
            console.debug('[PlayerPage] 处理中状态，尝试获取脚本响应:', rawScript);
            const normalized = normalizeScript(rawScript, taskId, (audioInfo?.duration || 0));
            if (normalized.segments.length > 0) {
              setScript(normalized);
            }
          } catch (err) {
            console.debug('处理中状态暂未获取到脚本:', err);
          }
        } else {
          setErrorState('任务还未完成，请等待处理完成');
          // 降级尝试：即使未完成也尝试拉取脚本，便于预览
          try {
            const rawScript = await taskService.getTaskScript(taskId);
            console.debug('[PlayerPage] 非完成状态，尝试获取脚本响应:', rawScript);
            const normalized = normalizeScript(rawScript, taskId, (audioInfo?.duration || 0));
            if (normalized.segments.length > 0) {
              setScript(normalized);
            }
          } catch (err) {
            console.debug('未完成状态暂未获取到脚本:', err);
          }
        }
      } else {
        const errorMsg = response.message || '获取任务详情失败';
        // 如果任务详情不可用（可能后端重启导致内存丢失），尝试直接播放音频
        await ensureAudioUrlAvailable(taskId);
        // 降级尝试：任务详情不可用时，直接拉取脚本
        try {
          const rawScript = await taskService.getTaskScript(taskId);
          console.debug('[PlayerPage] 任务详情不可用，尝试获取脚本响应:', rawScript);
          const normalized = normalizeScript(rawScript, taskId, (audioInfo?.duration || 0));
          if (normalized.segments.length > 0) {
            setScript(normalized);
          }
        } catch (err) {
          console.warn('任务详情不可用时获取脚本失败:', err);
        }
        throw new Error(errorMsg);
      }
    } catch (error) {
      console.error('Load task error:', error);
      const errorMessage = error instanceof Error ? error.message : '获取任务详情失败';
      setErrorState(errorMessage);
      setError(errorMessage);
      // 任务详情失败时的降级：尝试直接播放音频接口
      if (taskId) {
        await ensureAudioUrlAvailable(taskId);
        // 继续降级：尝试直接拉取脚本
        try {
          const rawScript = await taskService.getTaskScript(taskId);
          console.debug('[PlayerPage] 任务详情失败，尝试直接获取脚本响应:', rawScript);
          const normalized = normalizeScript(rawScript, taskId, (audioInfo?.duration || 0));
          if (normalized.segments.length > 0) {
            setScript(normalized);
          } else {
            console.warn('脚本为空或未按预期返回');
          }
        } catch (err) {
          console.warn('任务详情失败时获取脚本也失败:', err);
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleBackToHistory = () => {
    navigate(ROUTES.HISTORY);
  };

  const handleViewDocument = () => {
    if (documentUrl) {
      setDocumentError('');
      setDocumentVisible(true);
    }
  };

  const handleCloseDocument = () => {
    setDocumentVisible(false);
  };

  // 文档可见时加载文档内容（文本类）
  useEffect(() => {
    const fetchDoc = async () => {
      if (!documentVisible || !documentUrl) return;
      try {
        setDocumentLoading(true);
        setDocumentError('');
        setDocumentContent('');
        const resp = await fetch(documentUrl, { method: 'GET' });
        if (!resp.ok) {
          throw new Error(`文档获取失败 (${resp.status})`);
        }
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        // 仅当是文本类型时展示内容
        if (ct.includes('text') || ct.includes('json') || ct.includes('markdown') || ct.includes('csv')) {
          const text = await resp.text();
          setDocumentContent(text);
        } else {
          // 非文本类型，提示下载查看
          setDocumentError('该文件为非文本类型，无法在此直接预览，请下载后查看。');
        }
      } catch (e: any) {
        setDocumentError(e?.message || '文档加载失败');
      } finally {
        setDocumentLoading(false);
      }
    };
    fetchDoc();
  }, [documentVisible, documentUrl]);

  const handleAudioProgress = (progress: { played: number; playedSeconds: number }) => {
    // 节流更新播放时间，避免脚本高亮与滚动过于频繁
    const now = Date.now();
    if (now - (lastProgressUpdateRef.current || 0) >= 1000) { // 每1000ms更新一次，降低滚动频率
      setCurrentAudioTime(progress.playedSeconds);
      lastProgressUpdateRef.current = now;
    }
  };

  // 根据当前播放时间计算活跃段落
  useEffect(() => {
    if (!script || !script.segments || !script.segments.length) return;
    const t = currentAudioTime;
    const candidate = script.segments.find(seg => t >= seg.startTime && t < seg.endTime);
    if (!candidate) return;

    // 若当前已存在活跃段，增加切换阈值，避免滚动过快
    if (activeSegmentId && candidate.id !== activeSegmentId) {
      const current = script.segments.find(seg => seg.id === activeSegmentId);
      if (current) {
        const segLen = Math.max(0, (current.endTime || 0) - (current.startTime || 0));
        const minDelay = 1.5; // 最少延迟1.5秒后再切换，避免频繁滚动
        const thresholdPoint = Math.max(
          (current.endTime || 0) - minDelay,
          (current.startTime || 0) + segLen * 0.75 // 至少走过75%再切换
        );
        if (t < thresholdPoint) {
          return; // 尚未到达切换阈值，保持当前活跃段
        }
      }
    }

    if (candidate && candidate.id !== activeSegmentId) {
      setActiveSegmentId(candidate.id);
    }
  }, [currentAudioTime, script, activeSegmentId]);

  // 当活跃段落变化时，自动滚动到可视区域中心，尽量平滑且避免无意义滚动
  useEffect(() => {
    if (!activeSegmentId) return;
    const container = scriptContainerRef.current;
    const target = document.getElementById(`segment-${activeSegmentId}`);
    if (!container || !target) return;

    const cRect = container.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const isVisible = tRect.top >= cRect.top && tRect.bottom <= cRect.bottom;

    if (!isVisible) {
      // 使用 scrollIntoView 保持在容器中间，减少跳动感
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeSegmentId]);

  const handleBackToProcessing = () => {
    if (taskId) {
      navigate(`/processing/${taskId}`);
    } else {
      navigate(ROUTES.HISTORY);
    }
  };

  const analyzeAudioSilence = async (url: string) => {
    try {
      setIsAnalyzing(true);
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();
      const AudioCtx: any = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) {
        setIsAnalyzing(false);
        return;
      }
      const audioCtx = new AudioCtx();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      const channelData = audioBuffer.getChannelData(0);
      let sumSquares = 0;
      for (let i = 0; i < channelData.length; i += 1024) {
        const sample = channelData[i];
        sumSquares += sample * sample;
      }
      const rms = Math.sqrt(sumSquares / (channelData.length / 1024));
      const isSilentClient = rms < 0.001; // 简易阈值
      setAudioInfo(prev => ({ ...(prev || {}), clientRMS: rms, clientSilent: isSilentClient }));
      audioCtx.close();
    } catch (e) {
      console.warn('前端静音检测失败:', e);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const renderContent = () => {
    if (!task) {
      return (
        <Empty description="未找到任务信息" />
      );
    }

    if (task.status === TaskStatus.PROCESSING) {
      return (
        <div className="text-center">
          <div className="mb-4">
            <Text className="text-lg">任务状态: 处理中</Text>
          </div>
          <div className="mb-4">
            <Progress 
              percent={task.progress || 0} 
              status="active"
              strokeColor={{ '0%': '#108ee9', '100%': '#87d068' }}
            />
          </div>
          <div className="mb-6">
            <Text type="secondary">{task.message || '正在处理文档...'}</Text>
          </div>
          <div className="space-x-2">
            <Button type="primary" onClick={() => navigate(ROUTES.HOME)}>
              返回首页
            </Button>
            <Button onClick={() => navigate(ROUTES.HISTORY)}>
              查看历史记录
            </Button>
          </div>
        </div>
      );
    }

    if (task.status === TaskStatus.FAILED) {
      return (
        <div className="text-center">
          <div className="mb-4">
            <Text className="text-lg" style={{ color: '#ff4d4f' }}>任务处理失败</Text>
          </div>
          <div className="mb-6">
            <Text type="secondary">{task.message || '处理过程中出现错误'}</Text>
          </div>
          <div className="space-x-2">
            <Button type="primary" onClick={() => navigate(ROUTES.HOME)}>
              重新上传
            </Button>
            <Button onClick={() => navigate(ROUTES.HISTORY)}>
              查看历史记录
            </Button>
          </div>
        </div>
      );
    }

    if (task.status === TaskStatus.PENDING) {
      return (
        <div className="text-center">
          <div className="mb-4">
            <Text className="text-lg">任务状态: 等待处理</Text>
          </div>
          <div className="mb-6">
            <Text type="secondary">{task.message || '任务正在排队等待处理...'}</Text>
          </div>
          <div className="space-x-2">
            <Button type="primary" onClick={() => navigate(ROUTES.HOME)}>
              返回首页
            </Button>
            <Button onClick={() => navigate(ROUTES.HISTORY)}>
              查看历史记录
            </Button>
          </div>
        </div>
      );
    }

    if (!audioUrl) {
      return (
        <div className="text-center">
          <div className="mb-4">
            <Text className="text-lg" style={{ color: '#faad14' }}>音频文件未就绪</Text>
          </div>
          <div className="mb-6">
            <Text type="secondary">音频文件可能还在生成中，请稍后再试</Text>
          </div>
          <div className="space-x-2">
            <Button type="primary" onClick={loadTaskDetails}>
              重新加载
            </Button>
            <Button onClick={() => navigate(ROUTES.HISTORY)}>
              查看历史记录
            </Button>
            <Button onClick={handleBackToProcessing}>
              查看进度
            </Button>
          </div>
        </div>
      );
    }

    return (
      <EnhancedAudioPlayer
        audioUrl={audioUrl}
        title={task.filename}
        autoPlay={false}
        onProgress={handleAudioProgress}
        showDocumentButton={true}
        onViewDocument={handleViewDocument}
        currentTime={currentAudioTime}
        className="mb-4"
      />
    );
  };

  const handleDownload = async () => {
    if (!audioUrl) return;

    try {
      const response = await fetch(audioUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const ct = response.headers.get('content-type') || audioInfo?.contentType || '';
      let ext = 'mp3';
      if (ct.includes('wav') || (audioInfo?.format === 'wav')) ext = 'wav';
      else if (ct.includes('ogg') || (audioInfo?.format === 'ogg')) ext = 'ogg';
      a.download = `${task.filename}.${ext}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Download error:', error);
      setError('下载失败，请重试');
    }
  };

  const getStatusColor = (status: TaskStatus) => {
    switch (status) {
      case TaskStatus.COMPLETED:
        return 'success';
      case TaskStatus.FAILED:
        return 'error';
      case TaskStatus.PROCESSING:
        return 'processing';
      case TaskStatus.PENDING:
        return 'warning';
      default:
        return 'default';
    }
  };

  const getStatusText = (status: TaskStatus) => {
    switch (status) {
      case TaskStatus.COMPLETED:
        return '已完成';
      case TaskStatus.FAILED:
        return '失败';
      case TaskStatus.PROCESSING:
        return '处理中';
      case TaskStatus.PENDING:
        return '等待中';
      default:
        return '未知';
    }
  };

  if (isLoading) {
    return (
      <div style={{ padding: '24px', textAlign: 'center' }}>
        <Spin size="large" tip="加载中..." />
      </div>
    );
  }

  if (error && !task) {
    return (
      <div style={{ padding: '24px', maxWidth: '800px', margin: '0 auto' }}>
        <Card>
          <Alert
            message="加载失败"
            description={error}
            type="error"
            showIcon
            action={
              <Space>
                <Button onClick={loadTaskDetails}>重新加载</Button>
                <Button onClick={handleBackToHistory}>返回历史记录</Button>
              </Space>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 头部导航 */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-2 sm:px-4 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16">
            <div className="flex items-center space-x-2 sm:space-x-4">
              <Button
                type="text"
                icon={<ArrowLeftOutlined />}
                onClick={handleBackToHistory}
                size="small"
                className="flex-shrink-0"
              >
                <span className="hidden sm:inline">返回历史记录</span>
              </Button>
              <Title level={4} className="m-0 text-sm sm:text-base">
                播客播放器
              </Title>
            </div>
            <div className="flex items-center space-x-1 sm:space-x-3">
              {task && task.status !== TaskStatus.COMPLETED && (
                <Button
                  type="primary"
                  icon={<HistoryOutlined />}
                  onClick={handleBackToProcessing}
                  size="small"
                  className="flex-shrink-0"
                >
                  <span className="hidden sm:inline">进度</span>
                </Button>
              )}
              {audioUrl && (
                <Button
                  type="text"
                  icon={<DownloadOutlined />}
                  onClick={handleDownload}
                  size="small"
                  className="flex-shrink-0"
                >
                  <span className="hidden sm:inline">下载</span>
                </Button>
              )}
              {documentUrl && (
                <Button
                  type="text"
                  icon={<FileTextOutlined />}
                  onClick={handleViewDocument}
                  size="small"
                  className="flex-shrink-0"
                >
                  <span className="hidden sm:inline">文档</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-2 sm:px-4 lg:px-8 py-6">
        {/* 页面标题 */}
        <Title level={2} className="mb-6">
          音频播放器
        </Title>
      </div>

      {/* 任务信息 */}
      {task && (
        <Card className="mb-4 sm:mb-6" title="任务信息" size="small">
          <Descriptions 
            column={{ xs: 1, sm: 2, lg: 2 }}
            size="small"
          >
            <Descriptions.Item label="任务ID" className="text-xs sm:text-sm">{task.id}</Descriptions.Item>
            <Descriptions.Item label="文件名" className="text-xs sm:text-sm">{task.filename}</Descriptions.Item>
            <Descriptions.Item label="状态" className="text-xs sm:text-sm">
              <Tag color={getStatusColor(task.status)} className="text-xs sm:text-sm">{getStatusText(task.status)}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="创建时间" className="text-xs sm:text-sm">{new Date(task.createdAt).toLocaleString('zh-CN')}</Descriptions.Item>
            {task.updatedAt && (
              <Descriptions.Item label="完成时间" className="text-xs sm:text-sm">{new Date(task.updatedAt).toLocaleString('zh-CN')}</Descriptions.Item>
            )}
            {task.status === TaskStatus.COMPLETED && (
              <>
                <Descriptions.Item label="处理时长" className="text-xs sm:text-sm">{task.duration ? `${task.duration}秒` : '-'}</Descriptions.Item>
                <Descriptions.Item label="音频大小" className="text-xs sm:text-sm">{task.duration ? `${(task.duration / 60).toFixed(1)}分钟` : '-'}</Descriptions.Item>
              </>
            )}
          </Descriptions>
        </Card>
      )}

      {/* 播放提示与静音检测 */}
      {(error || audioInfo?.clientSilent || audioInfo?.isSilent) && (
        <Alert
          message="播放提示"
          description={
            error || (audioInfo?.isSilent || audioInfo?.clientSilent
              ? '检测到音频可能为空或静音。如果是占位音频，请稍后重试或查看处理详情。'
              : '')
          }
          type={error ? 'warning' : 'info'}
          showIcon
          className="mb-4 sm:mb-6"
        />
      )}

      {/* 顶部：音频播放器 */}
      <div className="mb-4 sm:mb-6">
          <Card className="shadow-sm">
            <Title level={4} className="text-base sm:text-lg">
              <AudioOutlined /> 音频播放器
            </Title>
            <EnhancedAudioPlayer
              audioUrl={audioUrl}
              title={task?.filename || 'AI生成播客'}
              onPlay={() => console.log('开始播放')}
              onPause={() => console.log('暂停播放')}
              onEnded={() => console.log('播放结束')}
              onProgress={handleAudioProgress}
              showWaveform={true}
              showControls={true}
              showDocumentButton={true}
              onViewDocument={handleViewDocument}
              currentTime={currentAudioTime}
              className="mb-4"
            />
            {isAnalyzing && (
              <div style={{ marginTop: 8 }}>
                <Text type="secondary">正在分析音频波形以检测静音...</Text>
              </div>
            )}
          </Card>
      </div>

      {/* 全局播放器抽屉已移除，避免无法关闭和播放的问题 */}

      {/* 音频信息 */}
      {audioUrl && (
        <Card title="音频信息" size="small" className="mb-4 sm:mb-6">
          <Descriptions column={1} size="small">
            <Descriptions.Item label="音频URL" className="text-xs sm:text-sm">
              <a href={audioUrl} target="_blank" rel="noopener noreferrer" className="break-all">
                {audioUrl}
              </a>
            </Descriptions.Item>
            {audioInfo?.duration && (
              <Descriptions.Item label="音频时长" className="text-xs sm:text-sm">
                {Math.floor((audioInfo.duration || 0) / 60)}分{Math.round((audioInfo.duration || 0) % 60)}秒
              </Descriptions.Item>
            )}
            {audioInfo?.format && (
              <Descriptions.Item label="格式" className="text-xs sm:text-sm">
                {audioInfo.format}
              </Descriptions.Item>
            )}
            {audioInfo?.contentType && (
              <Descriptions.Item label="Content-Type" className="text-xs sm:text-sm">
                {audioInfo.contentType}
              </Descriptions.Item>
            )}
            {(audioInfo?.isSilent !== undefined || audioInfo?.clientSilent !== undefined) && (
              <Descriptions.Item label="静音检测" className="text-xs sm:text-sm">
                后端: {audioInfo?.isSilent ? '是' : '否'}；前端: {audioInfo?.clientSilent ? `是 (RMS=${(audioInfo?.clientRMS || 0).toFixed(5)})` : `否 (RMS=${(audioInfo?.clientRMS || 0).toFixed(5)})`}
              </Descriptions.Item>
            )}
          </Descriptions>
        </Card>
      )}

      {/* 脚本内容展示 - 边听边看体验（移到音频播放器下面） */}
      {script && (
        <Card 
          title="播客脚本 - 边听边看" 
          className="mt-4 sm:mt-6"
          size="small"
        >
          <Collapse defaultActiveKey={["segments"]} size="small">
            <Collapse.Panel header="脚本段落" key="segments">
              <div ref={scriptContainerRef} className="max-h-64 sm:max-h-96 overflow-y-auto">
                {script.segments && script.segments.map((segment, index) => {
                  const isActive = currentAudioTime >= segment.startTime && currentAudioTime < segment.endTime;
                  
                  return (
                    <div
                      id={`segment-${segment.id || index}`}
                      key={segment.id || index}
                      className={`p-2 sm:p-3 mb-2 rounded-lg cursor-pointer transition-all duration-300 ${
                        isActive 
                          ? 'bg-blue-50 border-l-4 border-blue-500 shadow-sm script-segment-active' 
                          : 'bg-gray-50 border-l-4 border-gray-300 hover:bg-gray-100 hover:border-gray-400'
                      }`}
                      onClick={() => {
                        if (audioUrl && segment.startTime >= 0) {
                          const audioPlayer = document.querySelector('audio');
                          if (audioPlayer) {
                            audioPlayer.currentTime = segment.startTime;
                          }
                        }
                      }}
                    >
                      <div className="flex items-center justify-between mb-1 sm:mb-2">
                        <Tag color={segment.speaker === 'host' ? 'blue' : 'green'} className="text-xs sm:text-sm">
                          {segment.speaker === 'host' ? '主持人' : '嘉宾'}
                        </Tag>
                        <Text type="secondary" className="text-xs">
                          {Math.floor(segment.startTime / 60)}:{(Math.floor(segment.startTime % 60)).toString().padStart(2, '0')} - 
                          {Math.floor(segment.endTime / 60)}:{(Math.floor(segment.endTime % 60)).toString().padStart(2, '0')}
                        </Text>
                      </div>
                      <Text className={`text-xs sm:text-sm leading-relaxed ${isActive ? 'font-semibold' : ''}`}>
                        {segment.text}
                      </Text>
                    </div>
                  );
                })}
              </div>
            </Collapse.Panel>
            <Collapse.Panel header="脚本文本" key="plain_text">
              <div className="max-h-64 sm:max-h-96 overflow-y-auto">
                <pre className="whitespace-pre-wrap break-words text-xs sm:text-sm bg-gray-50 p-2 sm:p-3 rounded">
                  {script.content}
                </pre>
              </div>
            </Collapse.Panel>
            <Collapse.Panel header="脚本JSON数据" key="json">
              <pre className="whitespace-pre-wrap break-words text-xs sm:text-sm bg-gray-50 p-2 sm:p-3 rounded">
                {JSON.stringify(script, null, 2)}
              </pre>
            </Collapse.Panel>
          </Collapse>
        </Card>
      )}

      {/* 文档查看器（移动到页面最底部） */}
      <Card className="shadow-sm mb-4 sm:mb-6 mt-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-2">
          <Title level={4} className="text-base sm:text-lg m-0">
            <FileTextOutlined /> 文档查看器
          </Title>
          <Button
            type="primary"
            icon={<EyeOutlined />}
            onClick={() => setDocumentVisible(true)}
            size="small"
            className="w-full sm:w-auto"
          >
            打开文档
          </Button>
        </div>
        <div className="document-preview">
          <div className="text-center p-6 sm:p-8 border-2 border-dashed border-gray-300 rounded-lg">
            <FileTextOutlined className="text-3xl sm:text-4xl text-gray-400 mb-2" />
            <p className="text-gray-500 text-sm sm:text-base">点击上方按钮查看文档</p>
          </div>
        </div>
      </Card>

      {/* 文档预览 Modal（文本类） */}
      <Modal
        open={documentVisible}
        title={documentTitle || '文档预览'}
        onCancel={handleCloseDocument}
        footer={[
          <Button key="download" type="primary" icon={<DownloadOutlined />} href={documentUrl} target="_blank">
            下载原文件
          </Button>,
          <Button key="close" onClick={handleCloseDocument}>关闭</Button>,
        ]}
        width={800}
      >
        {documentLoading && (
          <div className="py-8 text-center">
            <Spin />
            <div className="mt-2"><Text type="secondary">正在加载文档内容...</Text></div>
          </div>
        )}
        {!documentLoading && documentError && (
          <Alert type="warning" message={documentError} showIcon className="mb-3" />
        )}
        {!documentLoading && !documentError && (
          <Input.TextArea
            value={documentContent}
            readOnly
            autoSize={{ minRows: 16, maxRows: 32 }}
            className="font-mono"
          />
        )}
      </Modal>
    </div>
  );
};

export default PlayerPage;
