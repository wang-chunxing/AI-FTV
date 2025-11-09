import React, { useState } from 'react';
import { Card, Table, Button, Space, Modal, Form, Input, Select, Switch, Tag, message, Popconfirm, Tabs, Alert } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, CheckCircleOutlined, ApiOutlined, SafetyOutlined } from '@ant-design/icons';
import { useModelStore } from '../../stores/modelStore';
import { ModelConfig } from '../../types';

const { Option } = Select;
const { TabPane } = Tabs;

const ModelConfigPanel: React.FC = () => {
  const { configs: models, addConfig: addModel, updateConfig: updateModel, deleteConfig: deleteModel, setActiveConfig: setActiveModel, testConfig: testModel } = useModelStore();
  const [modalVisible, setModalVisible] = useState(false);
  const [editingModel, setEditingModel] = useState<ModelConfig | null>(null);
  const [testingModelId, setTestingModelId] = useState<string | null>(null);
  const [form] = Form.useForm();

  const providerOptions = [
    { value: 'doubao', label: '豆包大模型' },
    { value: 'openai', label: 'OpenAI' },
    { value: 'anthropic', label: 'Anthropic' },
    { value: 'google', label: 'Google Gemini' }
  ];

  const modelTypeOptions = [
    { value: 'llm', label: '大语言模型' },
    { value: 'embedding', label: '嵌入模型' },
    { value: 'tts', label: '语音合成' },
    { value: 'stt', label: '语音识别' }
  ];

  const handleAdd = () => {
    setEditingModel(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (model: ModelConfig) => {
    setEditingModel(model);
    form.setFieldsValue({
      ...model,
      openaiApiKey: model.openaiApiKey ? '••••••••' : '',
      doubaoAccessKey: model.doubaoAccessKey ? '••••••••' : ''
    });
    setModalVisible(true);
  };

  const handleDelete = (modelId: string) => {
    deleteModel(modelId);
    message.success('模型配置已删除');
  };

  const handleSetActive = (modelId: string) => {
    setActiveModel(modelId);
    message.success('已设置为活动模型');
  };

  const handleTest = async (model: ModelConfig) => {
    setTestingModelId(model.id);
    try {
      const success = await testModel(model.id);
      if (success) {
        message.success('模型连接测试成功');
      } else {
        message.error('模型测试失败');
      }
    } catch (error) {
      message.error('模型测试失败');
    } finally {
      setTestingModelId(null);
    }
  };

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields();
      
      // 处理API密钥
      if (values.openaiApiKey === '••••••••') {
        delete values.openaiApiKey;
      }
      if (values.doubaoAccessKey === '••••••••') {
        delete values.doubaoAccessKey;
      }
      
      if (editingModel) {
        updateModel(editingModel.id, values);
        message.success('模型配置已更新');
      } else {
        addModel(values);
        message.success('模型配置已添加');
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

  const renderProviderTag = (provider: string) => {
    const providerMap = {
      doubao: { color: 'blue', text: '豆包' },
      openai: { color: 'green', text: 'OpenAI' },
      anthropic: { color: 'purple', text: 'Anthropic' },
      google: { color: 'orange', text: 'Google' }
    };
    const info = providerMap[provider as keyof typeof providerMap] || { color: 'default', text: provider };
    return <Tag color={info.color}>{info.text}</Tag>;
  };

  const renderModelTypeTag = (type: string) => {
    const typeMap = {
      llm: { color: 'blue', text: '大语言模型' },
      embedding: { color: 'green', text: '嵌入模型' },
      tts: { color: 'purple', text: '语音合成' },
      stt: { color: 'orange', text: '语音识别' }
    };
    const info = typeMap[type as keyof typeof typeMap] || { color: 'default', text: type };
    return <Tag color={info.color}>{info.text}</Tag>;
  };

  const columns = [
    {
      title: '模型名称',
      dataIndex: 'name',
      key: 'name',
      render: (text: string, record: ModelConfig) => (
        <Space>
          {record.isActive && <Tag color="blue">活动</Tag>}
          <span>{text}</span>
        </Space>
      )
    },
    {
      title: '提供商',
      dataIndex: 'provider',
      key: 'provider',
      render: (provider: string) => renderProviderTag(provider)
    },
    {
      title: '模型类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => renderModelTypeTag(type)
    },
    {
      title: '模型ID',
      dataIndex: 'modelId',
      key: 'modelId',
      ellipsis: true
    },
    {
      title: '状态',
      key: 'status',
      render: (_: any, record: ModelConfig) => (
        <Tag color={record.isActive ? 'green' : 'red'}>
          {record.isActive ? '启用' : '禁用'}
        </Tag>
      )
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: ModelConfig) => (
        <Space size="small">
          <Button
            type="text"
            icon={<CheckCircleOutlined />}
            onClick={() => handleSetActive(record.id)}
            disabled={record.isActive}
            title={record.isActive ? '当前活动模型' : '设为活动模型'}
          />
          <Button
            type="text"
            icon={<ApiOutlined />}
            onClick={() => handleTest(record)}
            loading={testingModelId === record.id}
            title="测试连接"
          />
          <Button
            type="text"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
            title="编辑"
          />
          <Popconfirm
            title="确定要删除这个模型配置吗？"
            onConfirm={() => handleDelete(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              title="删除"
            />
          </Popconfirm>
        </Space>
      )
    }
  ];

  const renderConfigFields = () => {
    const provider = form.getFieldValue('provider');
    
    if (provider === 'doubao') {
      return (
        <>
          <Alert
            message="豆包大模型配置说明"
            description="请确保已开通豆包大模型服务，并获取相应的APP_ID、Access Key和Secret Key。"
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
          />
          <Form.Item
            name="appId"
            label="APP_ID"
            rules={[{ required: true, message: '请输入APP_ID' }]}
          >
            <Input placeholder="请输入豆包APP_ID" />
          </Form.Item>
          <Form.Item
            name="accessKey"
            label="Access Key (AK)"
            rules={[{ required: true, message: '请输入Access Key' }]}
          >
            <Input.Password placeholder="请输入Access Key" />
          </Form.Item>
          <Form.Item
            name="secretKey"
            label="Secret Key (SK)"
            rules={[{ required: true, message: '请输入Secret Key' }]}
          >
            <Input.Password placeholder="请输入Secret Key" />
          </Form.Item>
        </>
      );
    }
    
    return (
      <Form.Item
        name="apiKey"
        label="API密钥"
        rules={[{ required: true, message: '请输入API密钥' }]}
      >
        <Input.Password placeholder="请输入API密钥" />
      </Form.Item>
    );
  };

  return (
    <div className="model-config-panel">
      <Alert
        message="安全提醒"
        description="API密钥等敏感信息将被安全加密存储，请勿在代码中硬编码密钥。"
        type="warning"
        showIcon
        icon={<SafetyOutlined />}
        style={{ marginBottom: 16 }}
      />

      <Card
        title="模型配置管理"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleAdd}
          >
            添加模型
          </Button>
        }
      >
        <Table
          columns={columns}
          dataSource={models}
          rowKey="id"
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 条记录`
          }}
        />
      </Card>

      <Modal
        title={editingModel ? '编辑模型配置' : '添加模型配置'}
        open={modalVisible}
        onOk={handleModalOk}
        onCancel={handleModalCancel}
        width={600}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{
            type: 'llm',
            provider: 'doubao',
            isActive: true
          }}
        >
          <Form.Item
            name="name"
            label="模型名称"
            rules={[{ required: true, message: '请输入模型名称' }]}
          >
            <Input placeholder="请输入模型名称" />
          </Form.Item>

          <Form.Item
            name="provider"
            label="模型提供商"
            rules={[{ required: true }]}
          >
            <Select placeholder="请选择模型提供商">
              {providerOptions.map(option => (
                <Option key={option.value} value={option.value}>
                  {option.label}
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            name="type"
            label="模型类型"
            rules={[{ required: true }]}
          >
            <Select placeholder="请选择模型类型">
              {modelTypeOptions.map(option => (
                <Option key={option.value} value={option.value}>
                  {option.label}
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            name="modelId"
            label="模型ID"
            rules={[{ required: true, message: '请输入模型ID' }]}
          >
            <Input placeholder="请输入模型ID（如：doubao-pro-128k）" />
          </Form.Item>

          <Form.Item
            name="endpoint"
            label="API端点"
          >
            <Input placeholder="请输入API端点（可选）" />
          </Form.Item>

          {renderConfigFields()}

          <Form.Item
            name="description"
            label="模型描述"
          >
            <Input.TextArea
              rows={3}
              placeholder="请输入模型描述（可选）"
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

export default ModelConfigPanel;