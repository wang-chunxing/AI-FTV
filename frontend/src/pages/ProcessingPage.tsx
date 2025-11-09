import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, Typography, Button, Space, Alert, Spin, message } from 'antd';
import { ArrowLeftOutlined, ReloadOutlined } from '@ant-design/icons';
import ProgressDisplay from '../components/ProgressDisplay';
import websocketService from '../services/websocketService';
import { useTaskStore, useUIStore } from '../stores';
import { taskService } from '../services';
import { PodcastTask, ProgressResponse, TaskStatus } from '../types';
import { ROUTES } from '../constants';

const { Title } = Typography;

const ProcessingPage: React.FC = () => {
  const { taskId } = useParams<{ taskId: string }>();
  const navigate = useNavigate();
  const { getTaskById, updateTask } = useTaskStore();
  const { setLoading, setError } = useUIStore();
  
  const [task, setTask] = useState<PodcastTask | null>(null);
  const [progress, setProgress] = useState<ProgressResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setErrorState] = useState<string>('');

  useEffect(() => {
    if (!taskId) {
      setErrorState('无效的任务ID');
      setIsLoading(false);
      return;
    }

    // 获取任务详情
    loadTaskDetails();

    // 设置WebSocket监听
    setupWebSocket();

    return () => {
      // 清理WebSocket监听
      if (taskId) {
        websocketService.unsubscribeFromTask(taskId);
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
        setTask(response.data);
        updateTask(response.data.id, response.data);
        
        // 获取当前进度
        const progressData = await taskService.getTaskProgress(taskId);
        setProgress(progressData);
      } else {
        throw new Error(response.message || '获取任务详情失败');
      }
    } catch (error) {
      console.error('Load task error:', error);
      const errorMessage = error instanceof Error ? error.message : '获取任务详情失败';
      setErrorState(errorMessage);
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const setupWebSocket = () => {
    if (!taskId) return;

    // 标记是否使用轮询
    let usePolling = false;
    let pollingStopper: (() => void) | null = null;

    // 订阅任务进度更新
    websocketService.subscribeToTask(taskId, (data: ProgressResponse) => {
      setProgress(data);
      
      // 更新任务状态
      if (task) {
        const updates = {
          status: data.status,
          progress: data.progress,
          updatedAt: new Date().toISOString()
        };
        setTask({ ...task, ...updates });
        updateTask(task.id, updates);
      }
    });

    // 监听WebSocket连接状态
    websocketService.onConnect(() => {
      console.log('WebSocket connected, subscribing to task:', taskId);
      setErrorState(''); // 清除错误状态
      
      // 停止轮询，如果正在轮询
      if (pollingStopper) {
        pollingStopper();
        pollingStopper = null;
      }
    });

    websocketService.onDisconnect(() => {
      console.log('WebSocket disconnected');
      setErrorState('WebSocket连接断开，将使用轮询方式获取进度');
      
      // 开始轮询
      if (!usePolling) {
        usePolling = true;
        pollingStopper = startPolling();
      }
    });

    websocketService.onError((error) => {
      console.error('WebSocket error:', error);
      setErrorState('WebSocket连接失败，将使用轮询方式获取进度');
      
      // 开始轮询
      if (!usePolling) {
        usePolling = true;
        pollingStopper = startPolling();
      }
    });

    // 连接WebSocket
    websocketService.connect();
    
    // 如果WebSocket连接失败，5秒后开始轮询
    setTimeout(() => {
      if (!websocketService.getConnectionStatus().connected && !usePolling) {
        usePolling = true;
        pollingStopper = startPolling();
      }
    }, 5000);
    
    return () => {
      if (pollingStopper) {
        pollingStopper();
      }
    };
  };

  // 轮询任务进度
  const startPolling = () => {
    if (!taskId) return () => {};
    
    console.log('Starting polling for task:', taskId);
    
    return taskService.pollTaskProgress(
      taskId,
      (data: ProgressResponse) => {
        setProgress(data);
        
        // 更新任务状态
        if (task) {
          const updates = {
            status: data.status,
            progress: data.progress,
            updatedAt: new Date().toISOString()
          };
          setTask({ ...task, ...updates });
          updateTask(task.id, updates);
        }
      },
      (result) => {
        console.log('Task completed via polling:', result);
      },
      (error) => {
        console.error('Polling error:', error);
        setErrorState(`轮询失败: ${error}`);
      },
      2000 // 2秒轮询间隔
    );
  };

  const handleBackToUpload = () => {
    // 改为返回历史记录
    navigate(ROUTES.HISTORY);
  };

  const handleRefresh = () => {
    loadTaskDetails();
  };

  const handleRetry = async () => {
    if (!taskId) return;

    try {
      setLoading(true);
      const response = await taskService.retryTask(taskId);
      if (response.success) {
        loadTaskDetails();
      } else {
        throw new Error(response.message || '重试失败');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '重试失败';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async () => {
    if (!taskId) return;
    
    try {
      setLoading(true);
      await taskService.cancelTask(taskId);
      message.success('任务已取消');
      loadTaskDetails();
    } catch (error) {
      console.error('取消任务失败:', error);
      const errorMessage = error instanceof Error ? error.message : '取消任务失败';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  if (isLoading && !task) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Spin size="large" tip="加载任务详情..." />
      </div>
    );
  }

  if (error && !task) {
    return (
      <div className="max-w-2xl mx-auto p-4 sm:p-6">
        <Card>
          <Alert
            message="加载失败"
            description={error}
            type="error"
            showIcon
            action={
              <Space className="mt-2">
                <Button size="small" onClick={handleRefresh} icon={<ReloadOutlined />}>
                  重试
                </Button>
                <Button size="small" onClick={handleBackToUpload}>
                  返回历史记录
                </Button>
              </Space>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div style={{ padding: '24px', maxWidth: '1000px', margin: '0 auto' }}>
      {/* 页面头部 */}
      <div style={{ marginBottom: '24px' }}>
        <Space>
          <Button 
            icon={<ArrowLeftOutlined />} 
            onClick={handleBackToUpload}
          >
            返回历史记录
          </Button>
          <Button 
            icon={<ReloadOutlined />} 
            onClick={handleRefresh}
            loading={isLoading}
          >
            刷新
          </Button>
        </Space>
      </div>

      {/* 页面标题 */}
      <Title level={2} style={{ marginBottom: '24px' }}>
        处理进度
      </Title>

      {/* 错误提示 */}
      {error && (
        <Alert
          message="连接提示"
          description={error}
          type="warning"
          showIcon
          closable
          onClose={() => setErrorState('')}
          style={{ marginBottom: '24px' }}
        />
      )}

      {/* 进度显示 */}
      {task && (
        <ProgressDisplay
          task={task}
          progress={progress}
          onRetry={handleRetry}
          onCancel={handleCancel}
        />
      )}

      {/* 任务信息 */}
      {task && (
        <Card style={{ marginTop: '24px' }} title="任务详情" size="small">
          <Space direction="vertical" style={{ width: '100%' }}>
            <div>
              <strong>任务ID：</strong> {task.id}
            </div>
            <div>
              <strong>文件名：</strong> {task.filename}
            </div>
            <div>
              <strong>状态：</strong> {task.status}
            </div>
            <div>
              <strong>创建时间：</strong> {new Date(task.createdAt).toLocaleString()}
            </div>
            {task.updatedAt && (
              <div>
                <strong>更新时间：</strong> {new Date(task.updatedAt).toLocaleString()}
              </div>
            )}
          </Space>
        </Card>
      )}
    </div>
  );
};

export default ProcessingPage;