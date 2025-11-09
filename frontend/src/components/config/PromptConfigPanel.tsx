import React, { useState } from 'react';
import { Card, Table, Button, Space, Modal, Form, Input, Select, Tag, message, Popconfirm, Row, Col, Switch, Typography } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, CopyOutlined, EyeOutlined } from '@ant-design/icons';
import { usePromptStore } from '../../stores/promptStore';
import { PromptTemplate } from '../../types';

const { Option } = Select;
const { TextArea } = Input;
const { Text } = Typography;

const PromptConfigPanel: React.FC = () => {
  const { templates, addTemplate, updateTemplate, deleteTemplate, duplicateTemplate, setDefaultTemplate, renderTemplate } = usePromptStore();
  const [modalVisible, setModalVisible] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewContent, setPreviewContent] = useState('');
  const [editingTemplate, setEditingTemplate] = useState<PromptTemplate | null>(null);
  const [form] = Form.useForm();

  const categoryOptions = [
    { value: 'general', label: '通用' },
    { value: 'education', label: '教育' },
    { value: 'business', label: '商业' },
    { value: 'entertainment', label: '娱乐' },
    { value: 'news', label: '新闻' },
    { value: 'technology', label: '科技' }
  ];

  const handleAdd = () => {
    setEditingTemplate(null);
    form.resetFields();
    setModalVisible(true);
  };

  const handleEdit = (template: PromptTemplate) => {
    setEditingTemplate(template);
    form.setFieldsValue(template);
    setModalVisible(true);
  };

  const handleDelete = (templateId: string) => {
    deleteTemplate(templateId);
    message.success('提示词模板已删除');
  };

  const handleDuplicate = (template: PromptTemplate) => {
    const newName = `${template.name} (副本)`;
    duplicateTemplate(template.id, newName);
    message.success('模板已复制');
  };

  const handleSetDefault = (templateId: string) => {
    setDefaultTemplate(templateId);
    message.success('已设置为默认模板');
  };

  const handlePreview = async (template: PromptTemplate) => {
    try {
      const rendered = await renderTemplate(template.id, {
        title: '示例标题',
        content: '这是示例内容，用于预览模板效果。',
        style: 'conversational'
      });
      setPreviewContent(rendered);
      setPreviewVisible(true);
    } catch (error) {
      message.error('模板预览失败');
    }
  };

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields();
      if (editingTemplate) {
        updateTemplate(editingTemplate.id, values);
        message.success('提示词模板已更新');
      } else {
        addTemplate(values);
        message.success('提示词模板已添加');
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
      title: '模板名称',
      dataIndex: 'name',
      key: 'name',
      render: (text: string, record: PromptTemplate) => (
        <Space>
          {record.isDefault && <Tag color="blue">默认</Tag>}
          <span>{text}</span>
        </Space>
      )
    },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      render: (category: string) => {
        const categoryMap = {
          general: '通用',
          education: '教育',
          business: '商业',
          entertainment: '娱乐',
          news: '新闻',
          technology: '科技'
        };
        return (
          <Tag color="green">
            {categoryMap[category as keyof typeof categoryMap] || category}
          </Tag>
        );
      }
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true
    },
    {
      title: '变量',
      key: 'variables',
      render: (_: any, record: PromptTemplate) => {
        const variables = record.content.match(/\{\{(\w+)\}\}/g) || [];
        return variables.length > 0 ? (
          <Space size="small" wrap>
            {variables.map((v, i) => (
              <Tag key={i} color="orange">
                {v.replace(/\{\{(\w+)\}\}/, '$1')}
              </Tag>
            ))}
          </Space>
        ) : (
          <Text type="secondary">无变量</Text>
        );
      }
    },
    {
      title: '状态',
      key: 'status',
      render: (_: any, record: PromptTemplate) => (
        <Tag color={record.isActive ? 'green' : 'red'}>
          {record.isActive ? '启用' : '禁用'}
        </Tag>
      )
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: PromptTemplate) => (
        <Space size="small">
          <Button
            type="text"
            icon={<EyeOutlined />}
            onClick={() => handlePreview(record)}
            title="预览"
          />
          <Button
            type="text"
            icon={<CopyOutlined />}
            onClick={() => handleDuplicate(record)}
            title="复制"
          />
          <Button
            type="text"
            onClick={() => handleSetDefault(record.id)}
            disabled={record.isDefault}
            title="设为默认"
          >
            默认
          </Button>
          <Button
            type="text"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
            title="编辑"
          />
          <Popconfirm
            title="确定要删除这个提示词模板吗？"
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

  return (
    <div className="prompt-config-panel">
      <Card
        title="提示词模板管理"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleAdd}
          >
            添加模板
          </Button>
        }
      >
        <Table
          columns={columns}
          dataSource={templates}
          rowKey="id"
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 条记录`
          }}
        />
      </Card>

      <Modal
        title={editingTemplate ? '编辑提示词模板' : '添加提示词模板'}
        open={modalVisible}
        onOk={handleModalOk}
        onCancel={handleModalCancel}
        width={800}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{
            category: 'general',
            isActive: true
          }}
        >
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="name"
                label="模板名称"
                rules={[{ required: true, message: '请输入模板名称' }]}
              >
                <Input placeholder="请输入模板名称" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="category"
                label="模板分类"
                rules={[{ required: true }]}
              >
                <Select placeholder="请选择模板分类">
                  {categoryOptions.map(option => (
                    <Option key={option.value} value={option.value}>
                      {option.label}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="description"
            label="模板描述"
            rules={[{ required: true, message: '请输入模板描述' }]}
          >
            <Input.TextArea
              rows={2}
              placeholder="请输入模板描述，说明模板的用途和特点"
            />
          </Form.Item>

          <Form.Item
            name="content"
            label="模板内容"
            rules={[{ required: true, message: '请输入模板内容' }]}
          >
            <TextArea
              rows={8}
              placeholder={`请输入提示词模板内容，支持以下变量：
{{title}} - 播客标题
{{content}} - 播客内容
{{style}} - 播客风格
{{tone}} - 播客语调
{{length}} - 播客长度

示例：
请根据以下要求制作播客：
标题：{{title}}
内容：{{content}}
风格：{{style}}
语调：{{tone}}
长度：{{length}}`}
            />
          </Form.Item>

          <Form.Item
            name="variables"
            label="模板变量说明"
          >
            <Input.TextArea
              rows={2}
              placeholder="可选：说明模板中使用的变量，如 {{title}} 表示播客标题"
            />
          </Form.Item>

          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="isActive"
                label="启用状态"
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="isDefault"
                label="设为默认"
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title="模板预览"
        open={previewVisible}
        onCancel={() => setPreviewVisible(false)}
        footer={[
          <Button key="close" onClick={() => setPreviewVisible(false)}>
            关闭
          </Button>
        ]}
        width={600}
      >
        <div className="preview-content">
          <pre style={{ 
            background: '#f5f5f5', 
            padding: '16px', 
            borderRadius: '4px',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word'
          }}>
            {previewContent}
          </pre>
        </div>
      </Modal>
    </div>
  );
};

export default PromptConfigPanel;