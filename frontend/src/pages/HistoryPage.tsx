import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Card, 
  Table, 
  Button, 
  Space, 
  Tag, 
  Typography, 
  Popconfirm, 
  message, 
  Empty,
  Spin,
  Tooltip,
  Input
} from 'antd';
import { 
  PlayCircleOutlined, 
  DeleteOutlined, 
  ReloadOutlined,
  SearchOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  SyncOutlined
} from '@ant-design/icons';
import { useTaskStore, useUIStore } from '../stores';
import { taskService } from '../services';
import { PodcastTask, TaskStatus } from '../types';
import { ROUTES } from '../constants';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const { Search } = Input;

const HistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { tasks, removeTask, updateTask } = useTaskStore();
  const { setLoading, setError } = useUIStore();
  
  const [filteredTasks, setFilteredTasks] = useState<PodcastTask[]>([]);
  const [searchText, setSearchText] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    // 初始过滤任务
    filterTasks();
  }, [tasks, searchText]);

  useEffect(() => {
    // 定期刷新任务状态
    const interval = setInterval(() => {
      refreshTaskStatuses();
    }, 30000); // 30秒刷新一次

    return () => clearInterval(interval);
  }, []);

  const filterTasks = () => {
    let filtered = [...tasks];
    
    if (searchText) {
      filtered = filtered.filter(task => 
        task.filename.toLowerCase().includes(searchText.toLowerCase()) ||
        task.id.toLowerCase().includes(searchText.toLowerCase())
      );
    }

    // 按创建时间倒序排列
    filtered.sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    setFilteredTasks(filtered);
  };

  const refreshTaskStatuses = async () => {
    if (tasks.length === 0) return;

    try {
      setIsRefreshing(true);
      
      // 只刷新处理中的任务
      const processingTasks = tasks.filter(task => 
        task.status === TaskStatus.PROCESSING || task.status === TaskStatus.PENDING
      );

      if (processingTasks.length === 0) {
        setIsRefreshing(false);
        return;
      }

      // 逐个获取任务状态
      for (const task of processingTasks) {
        try {
          const response = await taskService.getTask(task.id);
          if (response.success && response.data) {
            const serverTask = response.data;
            if (task.status !== serverTask.status || task.progress !== serverTask.progress) {
              updateTask(task.id, {
                status: serverTask.status,
                progress: serverTask.progress,
                message: serverTask.message ?? task.message,
                audioUrl: serverTask.audioUrl ?? task.audioUrl,
                updatedAt: new Date().toISOString(),
              });
            }
          }
        } catch (error) {
          console.error(`获取任务状态失败: ${task.id}`, error);
        }
      }
    } catch (error) {
      console.error('刷新任务状态失败:', error);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSearch = (value: string) => {
    setSearchText(value);
  };

  const handlePlay = (taskId: string) => {
    // 修复路由参数使用，避免拼接导致的404或重定向
    navigate(ROUTES.PLAYER.replace(':taskId', taskId));
  };

  const handleViewProgress = (taskId: string) => {
    // 跳转到当前任务的进度页面
    navigate(`/processing/${taskId}`);
  };

  const handleDelete = async (taskId: string) => {
    try {
      setLoading(true);
      const response = await taskService.deleteTask(taskId);
      if (response.success) {
        removeTask(taskId);
        message.success('任务删除成功');
      } else {
        const errorMessage = response.message || '删除失败';
        setError(errorMessage);
        message.error(`删除失败: ${errorMessage}`);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '删除失败';
      setError(errorMessage);
      message.error(`删除失败: ${errorMessage}`);
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (status: TaskStatus) => {
    switch (status) {
      case TaskStatus.COMPLETED:
        return <CheckCircleOutlined style={{ color: '#52c41a' }} />;
      case TaskStatus.FAILED:
        return <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />;
      case TaskStatus.PROCESSING:
        return <SyncOutlined spin style={{ color: '#1890ff' }} />;
      case TaskStatus.PENDING:
        return <ClockCircleOutlined style={{ color: '#faad14' }} />;
      default:
        return null;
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

  const columns = [
    {
      title: '文件名',
      dataIndex: 'filename',
      key: 'filename',
      width: '25%',
      render: (text: string) => (
        <Tooltip title={text}>
          <Text ellipsis className="max-w-xs">
            {text}
          </Text>
        </Tooltip>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: '15%',
      render: (status: TaskStatus) => (
        <Space>
          {getStatusIcon(status)}
          <Tag color={getStatusColor(status)}>
            {getStatusText(status)}
          </Tag>
        </Space>
      )
    },
    {
      title: '进度',
      dataIndex: 'progress',
      key: 'progress',
      width: '12%',
      render: (progress: number, record: PodcastTask) => {
        if (record.status === TaskStatus.COMPLETED) {
          return <Text type="success">100%</Text>;
        } else if (record.status === TaskStatus.FAILED) {
          return <Text type="danger">失败</Text>;
        } else {
          return <Text>{progress}%</Text>;
        }
      }
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: '20%',
      render: (date: string) => (
        <Text className="text-sm">
          {dayjs(date).format('YYYY-MM-DD HH:mm:ss')}
        </Text>
      )
    },
    {
      title: '音频时长',
      dataIndex: 'duration',
      key: 'duration',
      width: '12%',
      render: (duration: number) => {
        if (!duration) return '-';
        const minutes = Math.floor(duration / 60);
        const seconds = duration % 60;
        return `${minutes}分${seconds}秒`;
      }
    },
    {
      title: '操作',
      key: 'action',
      width: '16%',
      render: (_: any, record: PodcastTask) => (
        <Space size="small" className="flex flex-wrap">
          <Button
            type="primary"
            size="small"
            icon={<PlayCircleOutlined />}
            onClick={(e) => { e.stopPropagation(); handlePlay(record.id); }}
            disabled={record.status !== TaskStatus.COMPLETED}
            className="flex-shrink-0"
          >
            播放
          </Button>
          {record.status !== TaskStatus.COMPLETED && (
            <Button
              size="small"
              icon={<ClockCircleOutlined />}
              onClick={(e) => { e.stopPropagation(); handleViewProgress(record.id); }}
              className="flex-shrink-0"
            >
              查看
            </Button>
          )}
          <Popconfirm
            title="确定要删除这个任务吗？"
            onConfirm={() => handleDelete(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button
              danger
              size="small"
              icon={<DeleteOutlined />}
              onClick={(e) => e.stopPropagation()}
              className="flex-shrink-0"
            >
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      {/* 页面头部 */}
      <div className="mb-6 sm:mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <Title level={2} className="text-xl sm:text-2xl lg:text-3xl m-0">
          历史记录
        </Title>
        <Space className="w-full sm:w-auto flex-wrap">
          <Search
            placeholder="搜索文件名或任务ID"
            allowClear
            onSearch={handleSearch}
            className="w-full sm:w-64 lg:w-80"
            prefix={<SearchOutlined />}
          />
          <Button
            icon={<ReloadOutlined />}
            onClick={refreshTaskStatuses}
            loading={isRefreshing}
          >
            刷新状态
          </Button>
        </Space>
      </div>

      {/* 统计信息 */}
      <Card className="mb-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
          <div>
            <Title level={4} className="m-0 mb-2 text-blue-500">
              {tasks.length}
            </Title>
            <Text type="secondary">总任务数</Text>
          </div>
          <div>
            <Title level={4} className="m-0 mb-2 text-green-500">
              {tasks.filter(t => t.status === TaskStatus.COMPLETED).length}
            </Title>
            <Text type="secondary">已完成</Text>
          </div>
          <div>
            <Title level={4} className="m-0 mb-2 text-yellow-500">
              {tasks.filter(t => t.status === TaskStatus.PROCESSING).length}
            </Title>
            <Text type="secondary">处理中</Text>
          </div>
          <div>
            <Title level={4} className="m-0 mb-2 text-red-500">
              {tasks.filter(t => t.status === TaskStatus.FAILED).length}
            </Title>
            <Text type="secondary">失败</Text>
          </div>
        </div>
      </Card>

      {/* 任务列表 */}
      <Card className="shadow-sm">
        {filteredTasks.length === 0 ? (
          <Empty
            description={
              searchText 
                ? "没有找到匹配的任务" 
                : "暂无历史记录，开始上传您的第一个文档吧"
            }
            style={{ padding: '48px 0' }}
          >
            {!searchText && (
              <Button 
                type="primary"
                onClick={() => navigate(ROUTES.UPLOAD)}
              >
                上传文档
              </Button>
            )}
          </Empty>
        ) : (
          <Table
            columns={columns}
            dataSource={filteredTasks}
            rowKey="id"
            loading={isRefreshing}
            scroll={{ x: 800 }}
            pagination={{
              total: filteredTasks.length,
              pageSize: 10,
              showSizeChanger: true,
              showQuickJumper: true,
              showTotal: (total, range) => 
                `${range[0]}-${range[1]} 共 ${total} 条`,
              responsive: true,
              size: 'small'
            }}
            className="overflow-x-auto"
            onRow={(record) => ({
              onClick: () => {
                if (record.status === TaskStatus.COMPLETED) {
                  handlePlay(record.id);
                } else {
                  handleViewProgress(record.id);
                }
              }
            })}
          />
        )}
      </Card>
    </div>
  );
};

export default HistoryPage;