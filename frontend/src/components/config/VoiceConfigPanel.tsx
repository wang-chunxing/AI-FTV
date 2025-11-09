import React, { useState } from 'react';
import { Card, Table, Button, Space, Modal, Form, Input, Select, Switch, Tag, message, Popconfirm, InputNumber, Tooltip } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, PlayCircleOutlined, SettingOutlined, SoundOutlined, LinkOutlined } from '@ant-design/icons';
import { useVoiceStore } from '../../stores/voiceStore';
import { VoiceConfig } from '../../types';

const { Option } = Select;

const VoiceConfigPanel: React.FC = () => {
  const { voices, addVoice, updateVoice, deleteVoice, setDefaultVoice, previewVoice } = useVoiceStore();
  const [modalVisible, setModalVisible] = useState(false);
  const [editingVoice, setEditingVoice] = useState<VoiceConfig | null>(null);
  const [form] = Form.useForm();

  const handleAdd = () => {
    setEditingVoice(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (voice: VoiceConfig) => {
    setEditingVoice(voice);
    form.setFieldsValue(voice);
    setModalVisible(true);
  };

  const handleDelete = (voiceId: string) => {
    deleteVoice(voiceId);
    message.success('音色配置已删除');
  };

  const handleSetDefault = (voiceId: string) => {
    setDefaultVoice(voiceId);
    message.success('已设置为默认音色');
  };

  const handlePreview = async (voice: VoiceConfig) => {
    try {
      // 如果有demo链接，优先播放demo
      const demoLink = voice.customParams?.demoLink;
      if (demoLink) {
        // 创建音频元素播放demo
        const audio = new Audio(demoLink);
        audio.play().then(() => {
          message.success('正在播放音色示例...');
        }).catch(() => {
          // 如果demo播放失败，使用系统预览
          previewVoice(voice.id);
          message.success('音色预览播放中...');
        });
      } else {
        // 使用系统预览
        await previewVoice(voice.id);
        message.success('音色预览播放中...');
      }
    } catch (error) {
      message.error('音色预览失败');
    }
  };

  const handleDemoLink = (voice: VoiceConfig) => {
    const demoLink = voice.customParams?.demoLink;
    if (demoLink) {
      window.open(demoLink, '_blank');
    } else {
      message.info('该音色暂无示例链接');
    }
  };

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields();
      if (editingVoice) {
        updateVoice(editingVoice.id, values);
        message.success('音色配置已更新');
      } else {
        addVoice(values);
        message.success('音色配置已添加');
      }
      setModalVisible(false);
      form.resetFields();
    } catch (error) {
      message.error('请检查表单输入');
    }
  };

  const handleModalCancel = () => {
    setModalVisible(false);
    form.resetFields();
  };

  const columns = [
    {
      title: '音色名称',
      dataIndex: 'name',
      key: 'name',
      render: (text: string, record: VoiceConfig) => (
        <Space>
          {record.isDefault && <Tag color="blue">默认</Tag>}
          <span>{text}</span>
          {record.customParams?.serviceType && (
            <Tag color={record.customParams.serviceType === 'BigTTS' ? 'green' : 'orange'}>
              {record.customParams.serviceType}
            </Tag>
          )}
        </Space>
      )
    },
    {
      title: '提供商',
      dataIndex: 'provider',
      key: 'provider',
      render: (provider: string) => {
        const providerMap = {
          doubao: '豆包',
          custom: '火山引擎'
        };
        return providerMap[provider as keyof typeof providerMap] || provider;
      }
    },
    {
      title: '音色类型',
      dataIndex: 'voiceType',
      key: 'voiceType',
      render: (voiceType: string) => {
        const typeMap = {
          male: '男声',
          female: '女声',
          neutral: '中性'
        };
        return typeMap[voiceType as keyof typeof typeMap] || voiceType;
      }
    },
    {
      title: '语速',
      dataIndex: 'speed',
      key: 'speed',
      render: (speed: number) => `${speed}x`
    },
    {
      title: '音调',
      dataIndex: 'pitch',
      key: 'pitch',
      render: (pitch: number) => `${pitch > 0 ? '+' : ''}${pitch}`
    },
    {
      title: '音量',
      dataIndex: 'volume',
      key: 'volume',
      render: (volume: number = 80) => `${volume}%`
    },
    {
      title: '状态',
      key: 'status',
      render: (_: any, record: VoiceConfig) => (
        <Switch
          checked={record.isActive}
          onChange={() => updateVoice(record.id, { isActive: !record.isActive })}
        />
      )
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: VoiceConfig) => (
        <Space size="small">
          <Tooltip title="播放预览">
            <Button
              type="text"
              icon={<PlayCircleOutlined />}
              onClick={() => handlePreview(record)}
            />
          </Tooltip>
          {record.customParams?.demoLink && (
            <Tooltip title="示例链接">
              <Button
                type="text"
                icon={<LinkOutlined />}
                onClick={() => handleDemoLink(record)}
              />
            </Tooltip>
          )}
          <Tooltip title="设为默认">
            <Button
              type="text"
              icon={<SettingOutlined />}
              onClick={() => handleSetDefault(record.id)}
              disabled={record.isDefault}
            />
          </Tooltip>
          <Tooltip title="编辑">
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => handleEdit(record)}
            />
          </Tooltip>
          <Popconfirm
            title="确定要删除这个音色配置吗？"
            onConfirm={() => handleDelete(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Tooltip title="删除">
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div className="voice-config-panel">
      <Card
        title="音色配置管理"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleAdd}
          >
            添加音色
          </Button>
        }
      >
        <Table
          columns={columns}
          dataSource={voices}
          rowKey="id"
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 条记录`
          }}
        />
      </Card>

      <Modal
        title={editingVoice ? '编辑音色配置' : '添加音色配置'}
        open={modalVisible}
        onOk={handleModalOk}
        onCancel={handleModalCancel}
        width={600}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{
            voiceType: 'neutral',
            speed: 1.0,
            pitch: 0,
            volume: 80,
            isActive: true
          }}
        >
          <Form.Item
            name="name"
            label="音色名称"
            rules={[{ required: true, message: '请输入音色名称' }]}
          >
            <Input placeholder="请输入音色名称" />
          </Form.Item>

          <Form.Item
            name="voiceType"
            label="音色类型"
            rules={[{ required: true }]}
          >
            <Select placeholder="请选择音色类型">
              <Option value="male">男声</Option>
              <Option value="female">女声</Option>
              <Option value="neutral">中性</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="voiceId"
            label="音色ID"
            rules={[{ required: true, message: '请输入音色ID' }]}
          >
            <Input placeholder="请输入音色ID（如：zh_male_1）" />
          </Form.Item>

          <Form.Item
            name="speed"
            label="语速"
            rules={[{ required: true }]}
          >
            <Select placeholder="请选择语速">
              <Option value={0.5}>0.5x</Option>
              <Option value={0.8}>0.8x</Option>
              <Option value={1.0}>1.0x</Option>
              <Option value={1.2}>1.2x</Option>
              <Option value={1.5}>1.5x</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="pitch"
            label="音调"
            rules={[{ required: true }]}
          >
            <Select placeholder="请选择音调">
              <Option value={-2}>-2</Option>
              <Option value={-1}>-1</Option>
              <Option value={0}>0</Option>
              <Option value={1}>+1</Option>
              <Option value={2}>+2</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="volume"
            label="音量 (0-100%)"
            rules={[{ required: true }]}
          >
            <InputNumber min={0} max={100} step={1} style={{ width: '100%' }} placeholder="请输入音量百分比" />
          </Form.Item>

          <Form.Item
            name="description"
            label="描述"
          >
            <Input.TextArea
              rows={3}
              placeholder="请输入音色描述（可选）"
            />
          </Form.Item>

          <Form.Item
            name="isActive"
            label="启用状态"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default VoiceConfigPanel;