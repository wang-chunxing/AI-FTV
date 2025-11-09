import React, { useState, useEffect } from 'react';
import { Card, Button, Table, Tag, Space, Modal, message, Typography, Input, Select, Tooltip } from 'antd';
import { DownloadOutlined, EyeOutlined, DeleteOutlined, EditOutlined, CopyOutlined } from '@ant-design/icons';
import { useScriptStore } from '../stores';
import { PodcastScript } from '../types';

const { Text } = Typography;
const { Search } = Input;
const { Option } = Select;

interface ScriptViewerProps {
  taskId?: string;
  onScriptSelect?: (script: PodcastScript) => void;
}

const ScriptViewer: React.FC<ScriptViewerProps> = ({ taskId, onScriptSelect }) => {
  const { 
    scripts, 
    currentScript, 
    isLoading, 
    error, 
    deleteScript, 
    setCurrentScript, 
    getScriptsByTaskId,
    exportScript 
  } = useScriptStore();

  const [filteredScripts, setFilteredScripts] = useState<PodcastScript[]>([]);
  const [searchText, setSearchText] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [previewModal, setPreviewModal] = useState<{
    visible: boolean;
    script: PodcastScript | null;
  }>({ visible: false, script: null });

  const displayScripts = taskId ? getScriptsByTaskId(taskId) : scripts;

  useEffect(() => {
    let filtered = displayScripts;

    if (searchText) {
      filtered = filtered.filter(script =>
        script.id.toLowerCase().includes(searchText.toLowerCase()) ||
        script.segments.some(segment => 
          segment.text.toLowerCase().includes(searchText.toLowerCase())
        )
      );
    }

    if (filterStatus === 'recent') {
      filtered = filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 10);
    } else if (filterStatus === 'long') {
      filtered = filtered.filter(script => script.metadata?.estimatedDuration > 600);
    }

    setFilteredScripts(filtered);
  }, [displayScripts, searchText, filterStatus]);

  const handleExport = async (script: PodcastScript, format: 'txt' | 'json' | 'docx') => {
    try {
      const content = exportScript(script.id, format);
      const blob = new Blob([content], { 
        type: format === 'json' ? 'application/json' : 
              format === 'docx' ? 'application/msword' : 'text/plain'
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `script_${script.id}.${format === 'docx' ? 'html' : format}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      message.success(`脚本已导出为 ${format.toUpperCase()} 格式`);
    } catch (error) {
      message.error('导出失败：' + (error as Error).message);
    }
  };

  const handleDelete = (script: PodcastScript) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定要删除这个脚本吗？`,
      onOk: () => {
        deleteScript(script.id);
        message.success('脚本已删除');
      }
    });
  };

  const handlePreview = (script: PodcastScript) => {
    setPreviewModal({ visible: true, script });
  };

  const handleSelectScript = (script: PodcastScript) => {
    setCurrentScript(script);
    onScriptSelect?.(script);
  };

  const columns = [
    {
      title: '脚本ID',
      dataIndex: 'id',
      key: 'id',
      render: (text: string, record: PodcastScript) => (
        <div>
          <div style={{ fontWeight: 500 }}>{text.substring(0, 8)}...</div>
          <Text type="secondary" style={{ fontSize: '12px' }}>
            创建于 {new Date(record.createdAt).toLocaleString('zh-CN')}
          </Text>
        </div>
      )
    },
    {
      title: '预计时长',
      dataIndex: 'metadata',
      key: 'duration',
      width: 100,
      render: (metadata: any) => {
        const duration = metadata?.estimatedDuration || 0;
        return `${Math.floor(duration / 60)}:${(duration % 60).toString().padStart(2, '0')}`;
      }
    },
    {
      title: '段落数',
      dataIndex: 'segments',
      key: 'segments',
      width: 100,
      render: (segments: any[]) => `${segments.length}段`
    },
    {
      title: '操作',
      key: 'action',
      width: 200,
      render: (_: any, record: PodcastScript) => (
        <Space size="small">
          <Tooltip title="预览">
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => handlePreview(record)}
            />
          </Tooltip>
          <Tooltip title="导出">
            <Button
              size="small"
              icon={<DownloadOutlined />}
              onClick={() => handleExport(record, 'txt')}
            />
          </Tooltip>
          <Tooltip title="选择">
            <Button
              size="small"
              type={currentScript?.id === record.id ? "primary" : "default"}
              onClick={() => handleSelectScript(record)}
            >
              {currentScript?.id === record.id ? "已选" : "选择"}
            </Button>
          </Tooltip>
          <Tooltip title="删除">
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={() => handleDelete(record)}
            />
          </Tooltip>
        </Space>
      )
    }
  ];

  return (
    <div style={{ padding: '20px' }}>
      <Card title="播客脚本管理">
        <div style={{ marginBottom: 16 }}>
          <Space style={{ width: '100%' }}>
            <Search
              placeholder="搜索脚本标题或内容"
              allowClear
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 300 }}
            />
            <Select
              placeholder="筛选类型"
              value={filterStatus}
              onChange={setFilterStatus}
              style={{ width: 120 }}
            >
              <Option value="all">全部</Option>
              <Option value="recent">最近创建</Option>
              <Option value="long">长音频</Option>
            </Select>
          </Space>
        </div>

        <Table
          columns={columns}
          dataSource={filteredScripts}
          rowKey="id"
          loading={isLoading}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 条记录`
          }}
        />

        {error && (
          <div style={{ marginTop: 16, color: 'red' }}>
            错误：{error}
          </div>
        )}
      </Card>

      {/* 预览模态框 */}
      <Modal
        title="脚本预览"
        open={previewModal.visible}
        onCancel={() => setPreviewModal({ visible: false, script: null })}
        width={800}
        footer={[
          <Button key="close" onClick={() => setPreviewModal({ visible: false, script: null })}>
            关闭
          </Button>,
          <Button 
            key="export-txt" 
            icon={<DownloadOutlined />}
            onClick={() => previewModal.script && handleExport(previewModal.script, 'txt')}
          >
            导出TXT
          </Button>,
          <Button 
            key="export-json" 
            icon={<DownloadOutlined />}
            onClick={() => previewModal.script && handleExport(previewModal.script, 'json')}
          >
            导出JSON
          </Button>
        ]}
      >
        {previewModal.script && (
          <div>
            <h3>脚本详情</h3>
            <p><strong>脚本ID：</strong> {previewModal.script.id}</p>
            <p><strong>创建时间：</strong> {new Date(previewModal.script.createdAt).toLocaleString('zh-CN')}</p>
            <p><strong>预计时长：</strong> {Math.floor(previewModal.script.metadata?.estimatedDuration / 60)}:{(previewModal.script.metadata?.estimatedDuration % 60).toString().padStart(2, '0')}</p>
            <p><strong>段落数：</strong> {previewModal.script.segments.length}段</p>
            
            <h4>脚本内容：</h4>
            <div style={{ maxHeight: 400, overflowY: 'auto', border: '1px solid #f0f0f0', padding: 16, borderRadius: 6 }}>
              {previewModal.script.segments.map((segment, index) => (
                <div key={index} style={{ marginBottom: 16 }}>
                  <div style={{ fontWeight: 'bold', color: '#1890ff' }}>
                    {segment.speaker === 'host' ? '主持人' : '嘉宾'}：
                  </div>
                  <div style={{ marginLeft: 16, marginTop: 4 }}>{segment.text}</div>
                  <div style={{ marginLeft: 16, marginTop: 2, fontSize: '12px', color: '#999' }}>
                    时间：{segment.startTime}s - {segment.endTime}s
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ScriptViewer;