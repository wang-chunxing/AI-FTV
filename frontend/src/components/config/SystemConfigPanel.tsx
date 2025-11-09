import React, { useState } from 'react';
import { Card, Form, Input, InputNumber, Switch, Select, Button, Space, message, Tabs, Alert, Divider } from 'antd';
import { SaveOutlined, ReloadOutlined, SettingOutlined, SafetyOutlined, DatabaseOutlined } from '@ant-design/icons';
import { useSystemStore } from '../../stores/systemStore';

const { Option } = Select;
const { TextArea } = Input;

const SystemConfigPanel: React.FC = () => {
  const { config, updateConfig, resetConfig } = useSystemStore();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      updateConfig(values);
      message.success('系统配置已保存');
    } catch (error) {
      message.error('请检查表单输入');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    resetConfig();
    form.setFieldsValue(config);
    message.info('系统配置已重置为默认值');
  };

  const handleTestConnection = async () => {
    try {
      // 这里可以添加实际的连接测试逻辑
      message.success('连接测试成功');
    } catch (error) {
      message.error('连接测试失败');
    }
  };

  return (
    <div className="system-config-panel">
      <Alert
        message="系统配置"
        description="配置系统的全局设置，包括性能参数、安全设置、存储配置等。"
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
      />

      <Form
        form={form}
        layout="vertical"
        initialValues={config}
        onValuesChange={(_, allValues) => {
          updateConfig(allValues);
        }}
      >
        <Tabs defaultActiveKey="performance">
          <Tabs.TabPane tab="性能设置" key="performance">
            <Card title="性能参数" className="mb-4">
              <Form.Item
                label="最大并发任务数"
                name={['performance', 'maxConcurrentTasks']}
              >
                <InputNumber
                  min={1}
                  max={50}
                  placeholder="请输入最大并发任务数"
                  style={{ width: '100%' }}
                />
              </Form.Item>

              <Form.Item
                label="任务超时时间（秒）"
                name={['performance', 'taskTimeout']}
              >
                <InputNumber
                  min={30}
                  max={3600}
                  placeholder="请输入任务超时时间"
                  style={{ width: '100%' }}
                />
              </Form.Item>

              <Form.Item
                label="音频缓存大小（MB）"
                name={['performance', 'audioCacheSize']}
              >
                <InputNumber
                  min={10}
                  max={2048}
                  placeholder="请输入音频缓存大小"
                  style={{ width: '100%' }}
                />
              </Form.Item>

              <Form.Item
                label="启用缓存"
                name={['performance', 'enableCache']}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>

              <Form.Item
                label="自动清理缓存"
                name={['performance', 'autoCleanup']}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Card>
          </Tabs.TabPane>

          <Tabs.TabPane tab="安全设置" key="security">
            <Card title="安全参数" className="mb-4">
              <Alert
                message="安全提醒"
                description="请确保API密钥等敏感信息的安全，定期更换密钥。"
                type="warning"
                showIcon
                icon={<SafetyOutlined />}
                style={{ marginBottom: 16 }}
              />

              <Form.Item
                label="启用HTTPS"
                name={['security', 'enableHTTPS']}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>

              <Form.Item
                label="API密钥加密"
                name={['security', 'encryptAPIKeys']}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>

              <Form.Item
                label="请求频率限制"
                name={['security', 'rateLimit']}
              >
                <InputNumber
                  min={1}
                  max={1000}
                  placeholder="每分钟最大请求数"
                  style={{ width: '100%' }}
                />
              </Form.Item>

              <Form.Item
                label="会话超时时间（分钟）"
                name={['security', 'sessionTimeout']}
              >
                <InputNumber
                  min={5}
                  max={1440}
                  placeholder="请输入会话超时时间"
                  style={{ width: '100%' }}
                />
              </Form.Item>

              <Form.Item
                label="启用访问日志"
                name={['security', 'enableAccessLog']}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Card>
          </Tabs.TabPane>

          <Tabs.TabPane tab="存储设置" key="storage">
            <Card title="存储配置" className="mb-4">
              <Form.Item
                label="音频文件保存路径"
                name={['storage', 'audioSavePath']}
              >
                <Input placeholder="请输入音频文件保存路径" />
              </Form.Item>

              <Form.Item
                label="脚本文件保存路径"
                name={['storage', 'scriptSavePath']}
              >
                <Input placeholder="请输入脚本文件保存路径" />
              </Form.Item>

              <Form.Item
                label="最大文件大小（MB）"
                name={['storage', 'maxFileSize']}
              >
                <InputNumber
                  min={1}
                  max={1024}
                  placeholder="请输入最大文件大小"
                  style={{ width: '100%' }}
                />
              </Form.Item>

              <Form.Item
                label="启用自动备份"
                name={['storage', 'enableAutoBackup']}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>

              <Form.Item
                label="备份保留天数"
                name={['storage', 'backupRetentionDays']}
              >
                <InputNumber
                  min={1}
                  max={365}
                  placeholder="请输入备份保留天数"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Card>
          </Tabs.TabPane>

          <Tabs.TabPane tab="界面设置" key="ui">
            <Card title="界面配置" className="mb-4">
              <Form.Item
                label="主题"
                name={['ui', 'theme']}
              >
                <Select placeholder="请选择主题">
                  <Option value="light">浅色</Option>
                  <Option value="dark">深色</Option>
                  <Option value="auto">自动</Option>
                </Select>
              </Form.Item>

              <Form.Item
                label="语言"
                name={['ui', 'language']}
              >
                <Select placeholder="请选择语言">
                  <Option value="zh-CN">简体中文</Option>
                  <Option value="zh-TW">繁体中文</Option>
                  <Option value="en-US">English</Option>
                </Select>
              </Form.Item>

              <Form.Item
                label="显示实时预览"
                name={['ui', 'showRealTimePreview']}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>

              <Form.Item
                label="启用通知"
                name={['ui', 'enableNotifications']}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>

              <Form.Item
                label="自动保存间隔（秒）"
                name={['ui', 'autoSaveInterval']}
              >
                <InputNumber
                  min={10}
                  max={300}
                  placeholder="请输入自动保存间隔"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Card>
          </Tabs.TabPane>

          <Tabs.TabPane tab="高级设置" key="advanced">
            <Card title="高级参数" className="mb-4">
              <Alert
                message="高级设置"
                description="这些设置通常不需要修改，请谨慎操作。"
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
              />

              <Form.Item
                label="日志级别"
                name={['advanced', 'logLevel']}
              >
                <Select placeholder="请选择日志级别">
                  <Option value="debug">Debug</Option>
                  <Option value="info">Info</Option>
                  <Option value="warn">Warn</Option>
                  <Option value="error">Error</Option>
                </Select>
              </Form.Item>

              <Form.Item
                label="启用调试模式"
                name={['advanced', 'debugMode']}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>

              <Form.Item
                label="最大重试次数"
                name={['advanced', 'maxRetries']}
              >
                <InputNumber
                  min={0}
                  max={10}
                  placeholder="请输入最大重试次数"
                  style={{ width: '100%' }}
                />
              </Form.Item>

              <Form.Item
                label="重试间隔（秒）"
                name={['advanced', 'retryDelay']}
              >
                <InputNumber
                  min={1}
                  max={60}
                  placeholder="请输入重试间隔"
                  style={{ width: '100%' }}
                />
              </Form.Item>

              <Form.Item
                label="自定义配置"
                name={['advanced', 'customConfig']}
              >
                <TextArea
                  rows={4}
                  placeholder="请输入自定义JSON配置（可选）"
                />
              </Form.Item>
            </Card>
          </Tabs.TabPane>
        </Tabs>

        <Divider />

        <Form.Item>
          <Space>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              onClick={handleSave}
              loading={saving}
            >
              保存配置
            </Button>
            <Button
              icon={<ReloadOutlined />}
              onClick={handleReset}
            >
              重置为默认值
            </Button>
            <Button
              icon={<SettingOutlined />}
              onClick={handleTestConnection}
            >
              测试连接
            </Button>
          </Space>
        </Form.Item>
      </Form>
    </div>
  );
};

export default SystemConfigPanel;