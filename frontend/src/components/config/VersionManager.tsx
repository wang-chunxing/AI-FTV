import React, { useState, useEffect } from 'react';
import { Card, Button, Table, Tag, Space, Modal, message, Typography, Input, Descriptions, Tooltip } from 'antd';
import { ClockCircleOutlined, RollbackOutlined, DeleteOutlined, EyeOutlined, PlusOutlined, SyncOutlined } from '@ant-design/icons';
import { useConfigVersionStore, useVoiceStore, usePromptStore, useModelStore, useSystemStore } from '../../stores';
import { ConfigVersion } from '../../types';

const { Text } = Typography;
const { TextArea } = Input;

interface VersionManagerProps {
  onVersionRestore?: (version: ConfigVersion) => void;
}

const VersionManager: React.FC<VersionManagerProps> = ({ onVersionRestore }) => {
  const { 
    versions, 
    currentVersion, 
    isLoading, 
    error, 
    createVersion, 
    restoreVersion, 
    deleteVersion, 
    getVersionById,
    compareVersions 
  } = useConfigVersionStore();

  const { voices } = useVoiceStore();
  const { templates } = usePromptStore();
  const { configs: models } = useModelStore();
  const { config: systemConfig } = useSystemStore();

  const [createModal, setCreateModal] = useState<{
    visible: boolean;
    name: string;
    description: string;
  }>({ visible: false, name: '', description: '' });
  
  const [compareModal, setCompareModal] = useState<{
    visible: boolean;
    version1: ConfigVersion | null;
    version2: ConfigVersion | null;
    comparison: any;
  }>({ visible: false, version1: null, version2: null, comparison: null });

  const handleCreateVersion = () => {
    if (!createModal.name.trim()) {
      message.error('请输入版本名称');
      return;
    }

    try {
      createVersion(
        createModal.name.trim(),
        createModal.description.trim(),
        {
          voices,
          prompts: templates,
          models,
          system: systemConfig
        }
      );
      
      message.success('版本创建成功');
      setCreateModal({ visible: false, name: '', description: '' });
    } catch (error) {
      message.error('版本创建失败：' + (error as Error).message);
    }
  };

  const handleRestoreVersion = (version: ConfigVersion) => {
    Modal.confirm({
      title: '确认恢复版本',
      content: `确定要恢复到版本 "${version.name}" 吗？当前配置将被替换。`,
      onOk: () => {
        try {
          const restoredConfigs = restoreVersion(version.id);
          if (restoredConfigs) {
            // 这里可以触发外部回调来更新各个store
            onVersionRestore?.(version);
            message.success('版本恢复成功');
          }
        } catch (error) {
          message.error('版本恢复失败：' + (error as Error).message);
        }
      }
    });
  };

  const handleDeleteVersion = (version: ConfigVersion) => {
    Modal.confirm({
      title: '确认删除版本',
      content: `确定要删除版本 "${version.name}" 吗？`,
      onOk: () => {
        deleteVersion(version.id);
        message.success('版本已删除');
      }
    });
  };

  const handleCompareVersions = (version1: ConfigVersion, version2: ConfigVersion) => {
    const comparison = compareVersions(version1.id, version2.id);
    if (comparison) {
      setCompareModal({
        visible: true,
        version1,
        version2,
        comparison
      });
    }
  };

  const columns = [
    {
      title: '版本名称',
      dataIndex: 'name',
      key: 'name',
      render: (text: string, record: ConfigVersion) => (
        <div>
          <div style={{ fontWeight: 500 }}>
            {text}
            {record.id === currentVersion && (
              <Tag color="blue" style={{ marginLeft: 8 }}>当前</Tag>
            )}
          </div>
          <Text type="secondary" style={{ fontSize: '12px' }}>
            {record.description}
          </Text>
        </div>
      )
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (createdAt: string) => 
        new Date(createdAt).toLocaleString('zh-CN')
    },
    {
      title: '配置统计',
      key: 'stats',
      width: 200,
      render: (_: any, record: ConfigVersion) => (
        <Space size="small">
          <Tag color="blue">{record.configs.voices.length} 音色</Tag>
          <Tag color="green">{record.configs.prompts.length} 模板</Tag>
          <Tag color="orange">{record.configs.models.length} 模型</Tag>
        </Space>
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 200,
      render: (_: any, record: ConfigVersion) => (
        <Space size="small">
          <Tooltip title="恢复此版本">
            <Button
              size="small"
              icon={<RollbackOutlined />}
              onClick={() => handleRestoreVersion(record)}
              disabled={record.id === currentVersion}
            >
              恢复
            </Button>
          </Tooltip>
          <Tooltip title="删除版本">
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={() => handleDeleteVersion(record)}
              disabled={record.id === currentVersion}
            />
          </Tooltip>
        </Space>
      )
    }
  ];

  return (
    <div style={{ padding: '20px' }}>
      <Card 
        title={
          <Space>
            <ClockCircleOutlined />
            <span>配置版本管理</span>
            {currentVersion && (
              <Tag color="blue">当前版本: {getVersionById(currentVersion)?.name}</Tag>
            )}
          </Space>
        }
        extra={
          <Button 
            type="primary" 
            icon={<PlusOutlined />}
            onClick={() => setCreateModal({ visible: true, name: '', description: '' })}
          >
            创建版本
          </Button>
        }
      >
        <Table
          columns={columns}
          dataSource={versions}
          rowKey="id"
          loading={isLoading}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 个版本`
          }}
        />

        {error && (
          <div style={{ marginTop: 16, color: 'red' }}>
            错误：{error}
          </div>
        )}
      </Card>

      {/* 创建版本模态框 */}
      <Modal
        title="创建新版本"
        open={createModal.visible}
        onCancel={() => setCreateModal({ visible: false, name: '', description: '' })}
        onOk={handleCreateVersion}
        okText="创建"
        cancelText="取消"
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <div>
            <Text>版本名称：</Text>
            <Input
              placeholder="请输入版本名称"
              value={createModal.name}
              onChange={(e) => setCreateModal(prev => ({ ...prev, name: e.target.value }))}
            />
          </div>
          <div>
            <Text>版本描述：</Text>
            <TextArea
              placeholder="请输入版本描述（可选）"
              value={createModal.description}
              onChange={(e) => setCreateModal(prev => ({ ...prev, description: e.target.value }))}
              rows={3}
            />
          </div>
          <div>
            <Text type="secondary">
              当前配置：{voices.length} 个音色，{templates.length} 个模板，{models.length} 个模型
            </Text>
          </div>
        </Space>
      </Modal>

      {/* 版本对比模态框 */}
      <Modal
        title="版本对比"
        open={compareModal.visible}
        onCancel={() => setCompareModal({ visible: false, version1: null, version2: null, comparison: null })}
        width={800}
        footer={[
          <Button key="close" onClick={() => setCompareModal({ visible: false, version1: null, version2: null, comparison: null })}>
            关闭
          </Button>
        ]}
      >
        {compareModal.comparison && (
          <div>
            <Descriptions title="对比结果" bordered>
              <Descriptions.Item label="音色变化">
                新增: {compareModal.comparison.voices.added.length} |
                删除: {compareModal.comparison.voices.removed.length} |
                修改: {compareModal.comparison.voices.modified.length}
              </Descriptions.Item>
              <Descriptions.Item label="模板变化">
                新增: {compareModal.comparison.prompts.added.length} |
                删除: {compareModal.comparison.prompts.removed.length} |
                修改: {compareModal.comparison.prompts.modified.length}
              </Descriptions.Item>
              <Descriptions.Item label="模型变化">
                新增: {compareModal.comparison.models.added.length} |
                删除: {compareModal.comparison.models.removed.length} |
                修改: {compareModal.comparison.models.modified.length}
              </Descriptions.Item>
            </Descriptions>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default VersionManager;