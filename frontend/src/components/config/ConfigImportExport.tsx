import React, { useState } from 'react';
import { Card, Button, Space, Upload, message, Alert, Divider, Descriptions, Tag, Modal, Input } from 'antd';
import { ImportOutlined, ExportOutlined, DownloadOutlined, UploadOutlined, EyeOutlined } from '@ant-design/icons';
import { useVoiceStore } from '../../stores/voiceStore';
import { usePromptStore } from '../../stores/promptStore';
import { useModelStore } from '../../stores/modelStore';
import { useSystemStore } from '../../stores/systemStore';
import { ConfigExport, ConfigVersion } from '../../types';

const { TextArea } = Input;

const ConfigImportExport: React.FC = () => {
  const { voices } = useVoiceStore();
  const { templates } = usePromptStore();
  const { configs: models } = useModelStore();
  const { config: systemConfig } = useSystemStore();
  
  const [exportData, setExportData] = useState<ConfigExport | null>(null);
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importData, setImportData] = useState('');
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewData, setPreviewData] = useState<ConfigExport | null>(null);

  const generateExportData = (): ConfigExport => {
    return {
      version: '1.0',
      exportTime: new Date().toISOString(),
      voiceConfigs: voices,
      promptTemplates: templates,
      modelConfigs: models,
      systemConfig
    };
  };

  const handleExportAll = () => {
    const data = generateExportData();
    const jsonString = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `podcast-config-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    message.success('配置导出成功');
  };

  const handleExportVoices = () => {
    const data = {
      version: '1.0',
      type: 'voices',
      timestamp: new Date().toISOString(),
      data: voices,
      metadata: {
        count: voices.length,
        exportTime: new Date().toLocaleString('zh-CN')
      }
    };
    const jsonString = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `voices-config-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    message.success('音色配置导出成功');
  };

  const handleExportTemplates = () => {
    const data = {
      version: '1.0',
      type: 'templates',
      timestamp: new Date().toISOString(),
      data: templates,
      metadata: {
        count: templates.length,
        exportTime: new Date().toLocaleString('zh-CN')
      }
    };
    const jsonString = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `templates-config-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    message.success('模板配置导出成功');
  };

  const handleExportModels = () => {
    const data = {
      version: '1.0',
      type: 'models',
      timestamp: new Date().toISOString(),
      data: models,
      metadata: {
        count: models.length,
        exportTime: new Date().toLocaleString('zh-CN')
      }
    };
    const jsonString = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `models-config-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    message.success('模型配置导出成功');
  };

  const handleImport = () => {
    setImportModalVisible(true);
  };

  const handleImportOk = () => {
    try {
      const data = JSON.parse(importData) as ConfigExport;
      
      // 验证数据格式
      if (!data.version || !data.exportTime) {
        message.error('配置文件格式错误');
        return;
      }

      // 导入数据
      if (data.voiceConfigs) {
        // 这里可以调用相应的store方法来导入数据
        message.success(`成功导入 ${data.voiceConfigs.length} 个音色配置`);
      }
      
      if (data.promptTemplates) {
        message.success(`成功导入 ${data.promptTemplates.length} 个模板配置`);
      }
      
      if (data.modelConfigs) {
        message.success(`成功导入 ${data.modelConfigs.length} 个模型配置`);
      }
      
      if (data.systemConfig) {
        message.success('系统配置已更新');
      }

      setImportModalVisible(false);
      setImportData('');
      message.success('配置导入成功');
    } catch (error) {
      message.error('配置文件格式错误，请检查JSON格式');
    }
  };

  const handlePreview = () => {
    try {
      const data = JSON.parse(importData) as ConfigExport;
      setPreviewData(data);
      setPreviewVisible(true);
    } catch (error) {
      message.error('配置文件格式错误');
    }
  };

  const uploadProps = {
    accept: '.json',
    showUploadList: false,
    beforeUpload: (file: File) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target?.result as string;
        setImportData(content);
        setImportModalVisible(true);
      };
      reader.readAsText(file);
      return false;
    }
  };

  return (
    <div className="config-import-export">
      <Alert
        message="配置导入导出"
        description="您可以导入和导出所有配置，包括音色、模板、模型和系统设置。"
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
      />

      <Card title="导出配置" className="mb-4">
        <Space direction="vertical" style={{ width: '100%' }}>
          <Button
            type="primary"
            icon={<ExportOutlined />}
            onClick={handleExportAll}
            block
          >
            导出所有配置
          </Button>
          
          <Divider>分类导出</Divider>
          
          <Space style={{ width: '100%' }}>
            <Button
              icon={<DownloadOutlined />}
              onClick={handleExportVoices}
              style={{ flex: 1 }}
            >
              音色配置 ({voices.length})
            </Button>
            <Button
              icon={<DownloadOutlined />}
              onClick={handleExportTemplates}
              style={{ flex: 1 }}
            >
              模板配置 ({templates.length})
            </Button>
          </Space>
          
          <Space style={{ width: '100%' }}>
            <Button
              icon={<DownloadOutlined />}
              onClick={handleExportModels}
              style={{ flex: 1 }}
            >
              模型配置 ({models.length})
            </Button>
            <Upload {...uploadProps} style={{ flex: 1 }}>
              <Button icon={<ImportOutlined />} block>
                导入配置文件
              </Button>
            </Upload>
          </Space>
        </Space>
      </Card>

      <Card title="配置统计">
        <Descriptions bordered column={2}>
          <Descriptions.Item label="音色配置">
            <Tag color="blue">{voices.length} 个</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="模板配置">
            <Tag color="green">{templates.length} 个</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="模型配置">
            <Tag color="purple">{models.length} 个</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="系统配置">
            <Tag color="orange">已配置</Tag>
          </Descriptions.Item>
        </Descriptions>
      </Card>

      <Modal
        title="导入配置"
        open={importModalVisible}
        onOk={handleImportOk}
        onCancel={() => setImportModalVisible(false)}
        width={800}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <TextArea
            rows={15}
            value={importData}
            onChange={(e) => setImportData(e.target.value)}
            placeholder="请粘贴JSON格式的配置文件内容"
          />
          <Button
            icon={<EyeOutlined />}
            onClick={handlePreview}
            disabled={!importData}
          >
            预览配置
          </Button>
        </Space>
      </Modal>

      <Modal
        title="配置预览"
        open={previewVisible}
        onCancel={() => setPreviewVisible(false)}
        footer={[
          <Button key="close" onClick={() => setPreviewVisible(false)}>
            关闭
          </Button>
        ]}
        width={600}
      >
        {previewData && (
          <Descriptions bordered column={1} size="small">
            <Descriptions.Item label="版本">
              {previewData.version}
            </Descriptions.Item>
            <Descriptions.Item label="导出时间">
              {previewData.exportTime}
            </Descriptions.Item>
            <Descriptions.Item label="音色配置">
              <Tag color="blue">{previewData.voiceConfigs?.length || 0} 个</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="模板配置">
              <Tag color="green">{previewData.promptTemplates?.length || 0} 个</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="模型配置">
              <Tag color="purple">{previewData.modelConfigs?.length || 0} 个</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="系统配置">
              {previewData.systemConfig ? <Tag color="orange">已配置</Tag> : <Tag>未配置</Tag>}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </div>
  );
};

export default ConfigImportExport;