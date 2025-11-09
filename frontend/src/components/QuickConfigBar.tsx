import React, { useState, useEffect } from 'react';
import { Card, Select, Button, Input, Space, Row, Col, Typography, Tag, Tooltip, Modal, Form, Input as AntdInput } from 'antd';
import { SoundOutlined, EditOutlined, PlayCircleOutlined, SettingOutlined } from '@ant-design/icons';
import { useVoiceStore } from '../stores/voiceStore';
import { usePromptStore } from '../stores/promptStore';
import { VoiceConfig, PromptTemplate } from '../types';

const { Text } = Typography;

interface QuickConfigBarProps {
  className?: string;
  onConfigChange?: (voiceId: string, promptTemplateId: string, customPrompt: string) => void;
}

const QuickConfigBar: React.FC<QuickConfigBarProps> = ({ 
  className = '', 
  onConfigChange 
}) => {
  const [isPromptModalVisible, setIsPromptModalVisible] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState('');
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [customPrompt, setCustomPrompt] = useState<string>('');

  // Store hooks
  const { 
    voices, 
    defaultVoiceId, 
    getVoiceById,
    previewVoice 
  } = useVoiceStore();

  const { 
    templates, 
    defaultTemplateId, 
    getTemplateById,
    renderTemplate 
  } = usePromptStore();

  // 初始化选中值
  useEffect(() => {
    if (defaultVoiceId && !selectedVoiceId) {
      setSelectedVoiceId(defaultVoiceId);
    }
    if (defaultTemplateId && !selectedTemplateId) {
      setSelectedTemplateId(defaultTemplateId);
      const template = getTemplateById(defaultTemplateId);
      if (template) {
        setCustomPrompt(template.content);
      }
    }
  }, [defaultVoiceId, defaultTemplateId, selectedVoiceId, selectedTemplateId]);

  // 处理音色选择
  const handleVoiceChange = (voiceId: string) => {
    setSelectedVoiceId(voiceId);
    if (onConfigChange) {
      onConfigChange(voiceId, selectedTemplateId, customPrompt);
    }
  };

  // 处理模板选择
  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const template = getTemplateById(templateId);
    if (template) {
      setCustomPrompt(template.content);
      if (onConfigChange) {
        onConfigChange(selectedVoiceId, templateId, template.content);
      }
    }
  };

  // 处理自定义提示词编辑
  const handlePromptEdit = () => {
    setEditingPrompt(customPrompt);
    setIsPromptModalVisible(true);
  };

  // 保存自定义提示词
  const handleSavePrompt = () => {
    setCustomPrompt(editingPrompt);
    setIsPromptModalVisible(false);
    if (onConfigChange) {
      onConfigChange(selectedVoiceId, selectedTemplateId, editingPrompt);
    }
  };

  // 预览音色
  const handleVoicePreview = async (voiceId: string) => {
    try {
      await previewVoice(voiceId);
      // 这里可以添加播放预览音频的逻辑
      console.log('播放音色预览:', voiceId);
    } catch (error) {
      console.error('音色预览失败:', error);
    }
  };

  // 跳转到配置中心
  const handleGoToConfig = () => {
    // 使用window.location或react-router的useNavigate
    window.location.href = '/config';
  };

  const selectedVoice = getVoiceById(selectedVoiceId);
  const selectedTemplate = getTemplateById(selectedTemplateId);

  return (
    <div className={`quick-config-bar ${className}`}>
      <Card 
        title={
          <Space>
            <SoundOutlined />
            <span>快速配置</span>
            <Tooltip title="进入配置中心进行详细设置">
              <Button 
                type="link" 
                icon={<SettingOutlined />}
                onClick={handleGoToConfig}
                size="small"
              >
                详细配置
              </Button>
            </Tooltip>
          </Space>
        }
        size="small"
        className="shadow-sm"
      >
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} md={8}>
            <div className="config-item">
              <Text strong className="block mb-2">音色选择</Text>
              <Select
                value={selectedVoiceId}
                onChange={handleVoiceChange}
                className="w-full"
                placeholder="选择音色"
                popupRender={(menu) => (
                  <div>
                    {menu}
                    <div className="p-2 border-t">
                      <Text type="secondary" className="text-xs">
                        💡 点击预览按钮可以试听音色
                      </Text>
                    </div>
                  </div>
                )}
              >
                {voices.map((voice) => (
                  <Select.Option key={voice.id} value={voice.id}>
                    <Space className="w-full justify-between">
                      <Space>
                        <span>{voice.name}</span>
                        {voice.isDefault && <Tag color="blue">默认</Tag>}
                        {voice.isSystem && <Tag color="green">系统</Tag>}
                      </Space>
                      <Button
                        type="text"
                        icon={<PlayCircleOutlined />}
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleVoicePreview(voice.id);
                        }}
                      />
                    </Space>
                  </Select.Option>
                ))}
              </Select>
              {selectedVoice && (
                <Text type="secondary" className="text-xs mt-1 block">
                  {selectedVoice.description}
                </Text>
              )}
            </div>
          </Col>

          <Col xs={24} sm={12} md={8}>
            <div className="config-item">
              <Text strong className="block mb-2">提示词模板</Text>
              <Select
                value={selectedTemplateId}
                onChange={handleTemplateChange}
                className="w-full"
                placeholder="选择模板"
              >
                {templates.map((template) => (
                  <Select.Option key={template.id} value={template.id}>
                    <Space>
                      <span>{template.name}</span>
                      {template.isDefault && <Tag color="blue">默认</Tag>}
                      {template.isSystem && <Tag color="green">系统</Tag>}
                      <Tag className="ml-auto">{template.category}</Tag>
                    </Space>
                  </Select.Option>
                ))}
              </Select>
              {selectedTemplate && (
                <Text type="secondary" className="text-xs mt-1 block">
                  {selectedTemplate.description}
                </Text>
              )}
            </div>
          </Col>

          <Col xs={24} sm={24} md={8}>
            <div className="config-item">
              <Space className="mb-2 w-full justify-between">
                <Text strong>自定义提示词</Text>
                <Button
                  type="text"
                  icon={<EditOutlined />}
                  size="small"
                  onClick={handlePromptEdit}
                >
                  编辑
                </Button>
              </Space>
              <div className="prompt-preview bg-gray-50 p-2 rounded border max-h-20 overflow-y-auto">
                <Text className="text-sm" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {customPrompt || '暂无自定义提示词'}
                </Text>
              </div>
            </div>
          </Col>
        </Row>
      </Card>

      {/* 提示词编辑模态框 */}
      <Modal
        title="编辑自定义提示词"
        open={isPromptModalVisible}
        onOk={handleSavePrompt}
        onCancel={() => setIsPromptModalVisible(false)}
        width={600}
        okText="保存"
        cancelText="取消"
      >
        <Form layout="vertical">
          <Form.Item label="提示词内容">
            <AntdInput.TextArea
              value={editingPrompt}
              onChange={(e) => setEditingPrompt(e.target.value)}
              rows={8}
              placeholder="请输入自定义提示词内容..."
            />
          </Form.Item>
          <Text type="secondary" className="text-xs">
            💡 提示词中可以使用变量，如 &#123;title&#125;、&#123;content&#125; 等，系统会自动替换为实际内容
          </Text>
        </Form>
      </Modal>
    </div>
  );
};

export default QuickConfigBar;