import React from 'react';
import { Card, Progress, Steps, Typography, Space, Tag, Button, Row, Col } from 'antd';
import { 
  ClockCircleOutlined, 
  CheckCircleOutlined, 
  CloseCircleOutlined,
  LoadingOutlined,
  FileTextOutlined,
  PlayCircleOutlined
} from '@ant-design/icons';
import { TaskStatus, PodcastTask, ProgressResponse } from '../types';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../constants';

const { Title, Text } = Typography;
const { Step } = Steps;

interface ProgressDisplayProps {
  task: PodcastTask;
  progress?: ProgressResponse | null;
  onCancel?: () => void;
  onRetry?: () => void;
}

const ProgressDisplay: React.FC<ProgressDisplayProps> = ({
  task,
  progress,
  onCancel,
  onRetry
}) => {
  const navigate = useNavigate();

  const status = progress?.status || task.status;
  const percent = progress?.progress ?? task.progress ?? 0;
  const currentStep = progress?.currentStep || task.message || '';
  const message = progress?.message || task.message || '';
  const audioUrl = task.audioUrl;

  const getStatusIcon = () => {
    switch (status) {
      case TaskStatus.PENDING:
        return <ClockCircleOutlined className="text-blue-500" />;
      case TaskStatus.PROCESSING:
        return <LoadingOutlined className="text-blue-500 animate-spin" />;
      case TaskStatus.COMPLETED:
        return <CheckCircleOutlined className="text-green-500" />;
      case TaskStatus.FAILED:
        return <CloseCircleOutlined className="text-red-500" />;
      default:
        return <ClockCircleOutlined className="text-gray-500" />;
    }
  };

  const getStatusColor = () => {
    switch (status) {
      case TaskStatus.PENDING:
        return 'blue';
      case TaskStatus.PROCESSING:
        return 'processing';
      case TaskStatus.COMPLETED:
        return 'success';
      case TaskStatus.FAILED:
        return 'error';
      default:
        return 'default';
    }
  };

  const getStatusText = () => {
    switch (status) {
      case TaskStatus.PENDING:
        return '等待处理';
      case TaskStatus.PROCESSING:
        return '处理中';
      case TaskStatus.COMPLETED:
        return '处理完成';
      case TaskStatus.FAILED:
        return '处理失败';
      default:
        return '未知状态';
    }
  };

  const formatEstimatedTime = (seconds?: number): string => {
    if (!seconds || seconds <= 0) return '';
    
    if (seconds < 60) {
      return `预计剩余时间: ${Math.ceil(seconds)}秒`;
    } else {
      const minutes = Math.ceil(seconds / 60);
      return `预计剩余时间: ${minutes}分钟`;
    }
  };

  const processingSteps = [
    {
      title: '文档上传',
      description: '文件已成功上传'
    },
    {
      title: '文档解析',
      description: '正在解析文档内容'
    },
    {
      title: '内容分析',
      description: '正在分析文档结构'
    },
    {
      title: '语音合成',
      description: '正在生成播客音频'
    },
    {
      title: '处理完成',
      description: '播客生成完成'
    }
  ];

  const getCurrentStepIndex = () => {
    if (status === TaskStatus.COMPLETED) return 4;
    if (status === TaskStatus.FAILED) return -1;
    
    // 根据进度估算当前步骤
    if (percent < 20) return 0;
    if (percent < 40) return 1;
    if (percent < 60) return 2;
    if (percent < 90) return 3;
    return 4;
  };

  const handlePlayAudio = () => {
    // 无论audioUrl是外链还是接口路径，都统一跳到播放器页
    if (task?.id) {
      navigate(ROUTES.PLAYER.replace(':taskId', task.id));
    }
  };

  return (
    <Card className="shadow-lg">
      <div className="text-center mb-4 sm:mb-6">
        <Title level={3} className="text-gray-800 mb-2 text-lg sm:text-xl">
          文档处理进度
        </Title>
        <Text type="secondary" className="text-sm sm:text-base">
          正在将您的文档转换为播客格式
        </Text>
      </div>

      {/* 文件信息 */}
      <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-gray-50 rounded-lg">
        <Space className="flex items-center" size="small" wrap>
          <FileTextOutlined className="text-blue-500 text-base sm:text-lg" />
          <div className="flex-1 min-w-0">
            <Text strong className="block text-sm sm:text-base truncate">{task.filename}</Text>
            <Space size="small" wrap>
              <Tag icon={getStatusIcon()} color={getStatusColor()} className="text-xs sm:text-sm">
                {getStatusText()}
              </Tag>
              {status === TaskStatus.PROCESSING && (
                <Text type="secondary" className="text-xs sm:text-sm">
                  {formatEstimatedTime()}
                </Text>
              )}
            </Space>
          </div>
        </Space>
      </div>

      {/* 进度条 */}
      <div className="mb-4 sm:mb-6">
        <div className="flex justify-between items-center mb-2">
          <Text className="font-medium text-sm sm:text-base">处理进度</Text>
          <Text type="secondary" className="text-xs sm:text-sm">
            {Math.round(percent)}%
          </Text>
        </div>
        <Progress
          percent={percent}
          status={status === TaskStatus.FAILED ? 'exception' : 'active'}
          strokeColor={{
            '0%': '#108ee9',
            '100%': status === TaskStatus.FAILED ? '#ff4d4f' : '#87d068',
          }}
          showInfo={false}
          strokeWidth={6}
        />
      </div>

      {/* 处理步骤 */}
      <div className="mb-4 sm:mb-6">
        <Steps 
          current={getCurrentStepIndex()} 
          size="small"
          direction="horizontal"
          responsive={false}
          className="text-xs sm:text-sm"
        >
          {processingSteps.map((step, index) => (
            <Step 
              key={index}
              title={step.title}
              description={step.description}
            />
          ))}
        </Steps>
      </div>

      {/* 当前状态消息 */}
      <div className="mb-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
        <Text className="text-blue-800">
          <strong>当前状态：</strong>{message}
        </Text>
        {task.error && (
          <div className="mt-2 p-3 bg-red-50 rounded border border-red-200">
            <Text type="danger" className="text-sm">
              <strong>错误信息：</strong>{task.error}
            </Text>
          </div>
        )}
      </div>

      {/* 操作按钮 */}
      <div className="flex justify-center space-x-4">
        {status === TaskStatus.PROCESSING && onCancel && (
          <Button danger onClick={onCancel}>
            取消任务
          </Button>
        )}
        
        {status === TaskStatus.FAILED && onRetry && (
          <Button type="primary" onClick={onRetry}>
            重试
          </Button>
        )}
        
        {status === TaskStatus.COMPLETED && audioUrl && (
          <Button 
            type="primary" 
            icon={<PlayCircleOutlined />}
            onClick={handlePlayAudio}
            size="large"
          >
            播放播客
          </Button>
        )}
      </div>
    </Card>
  );
};

export default ProgressDisplay;