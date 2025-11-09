import React, { useState } from 'react';
import { Layout, Menu, Card, Typography, Space, Button, Tabs, Drawer } from 'antd';
import { 
  SoundOutlined, 
  FileTextOutlined, 
  SettingOutlined, 
  DatabaseOutlined,
  ImportOutlined,
  ExportOutlined,
  HomeOutlined,
  SafetyOutlined,
  MenuOutlined
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../constants';
import VoiceConfigPanel from '../components/config/VoiceConfigPanel';
import PromptConfigPanel from '../components/config/PromptConfigPanel';
import ModelConfigPanel from '../components/config/ModelConfigPanel';
import SystemConfigPanel from '../components/config/SystemConfigPanel';
import ConfigImportExport from '../components/config/ConfigImportExport';
import ScriptViewer from '../components/ScriptViewer';
import VersionManager from '../components/config/VersionManager';
import PermissionManagementPanel from '../components/config/PermissionManagementPanel';

const { Title, Text } = Typography;
const { Sider, Content } = Layout;

const ConfigCenter: React.FC = () => {
  const navigate = useNavigate();
  const [mobileMenuVisible, setMobileMenuVisible] = useState(false);
  const [activeTab, setActiveTab] = useState('voices');

  const menuItems = [
    {
      key: 'voices',
      icon: <SoundOutlined />,
      label: '音色管理'
    },
    {
      key: 'prompts',
      icon: <FileTextOutlined />,
      label: '提示词模板'
    },
    {
      key: 'models',
      icon: <DatabaseOutlined />,
      label: '模型配置'
    },
    {
      key: 'system',
      icon: <SettingOutlined />,
      label: '系统设置'
    },
    {
      key: 'permissions',
      icon: <SafetyOutlined />,
      label: '权限管理'
    },
    {
      key: 'import-export',
      icon: <ImportOutlined />,
      label: '导入导出'
    }
  ];

  const tabItems = [
    {
      key: 'voices',
      label: '音色管理',
      children: <VoiceConfigPanel />
    },
    {
      key: 'prompts',
      label: '提示词模板',
      children: <PromptConfigPanel />
    },
    {
      key: 'models',
      label: '模型配置',
      children: <ModelConfigPanel />
    },
    {
      key: 'system',
      label: '系统设置',
      children: <SystemConfigPanel />
    },
    {
      key: 'permissions',
      label: '权限管理',
      children: <PermissionManagementPanel />
    },
    {
      key: 'import-export',
      label: '导入导出',
      children: <ConfigImportExport />
    },
    {
       key: 'scripts',
       label: '脚本管理',
       children: <ScriptViewer />
      },
      {
       key: 'versions',
       label: '版本管理',
       children: <VersionManager />
      }
  ];

  const handleMenuClick = (key: string) => {
    setActiveTab(key);
  };

  const handleBackToHome = () => {
    navigate(ROUTES.HOME);
  };

  return (
    <Layout className="min-h-screen bg-gray-50">
      <Sider 
        width={280} 
        className="bg-white shadow-sm hidden lg:block"
        breakpoint="lg"
        collapsedWidth={0}
      >
        <div className="p-6 border-b">
          <Space direction="vertical" size="small" className="w-full">
            <Title level={4} className="m-0 text-gray-800">
              配置中心
            </Title>
            <Text type="secondary" className="text-sm">
              管理音色、提示词和模型配置
            </Text>
          </Space>
        </div>
        
        <Menu
          mode="inline"
          selectedKeys={[activeTab]}
          items={menuItems}
          onClick={({ key }) => handleMenuClick(key)}
          className="border-r-0"
        />
        
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t bg-white">
          <Button
            type="text"
            icon={<HomeOutlined />}
            onClick={handleBackToHome}
            className="w-full"
          >
            返回首页
          </Button>
        </div>
      </Sider>
      
      <Layout className="bg-gray-50">
        {/* 移动端头部导航 */}
        <div className="lg:hidden bg-white shadow-sm p-4 flex items-center justify-between">
          <Title level={4} className="m-0 text-gray-800 text-lg">
            配置中心
          </Title>
          <Button
            type="text"
            icon={<MenuOutlined />}
            onClick={() => setMobileMenuVisible(true)}
            className="text-gray-600 hover:text-gray-800"
          />
        </div>
        
        <Content className="p-2 sm:p-4 lg:p-8">
          <Card className="shadow-sm border-0 lg:border">
            <Tabs
              activeKey={activeTab}
              onChange={setActiveTab}
              items={tabItems}
              className="config-tabs"
              tabPosition="top"
              size="small"
              type="card"
            />
          </Card>
        </Content>
      </Layout>
      
      {/* 移动端菜单抽屉 */}
      <Drawer
        title="配置菜单"
        placement="left"
        onClose={() => setMobileMenuVisible(false)}
        open={mobileMenuVisible}
        styles={{ body: { padding: 0 } }}
        className="lg:hidden"
      >
        <Menu
          mode="inline"
          selectedKeys={[activeTab]}
          items={menuItems}
          onClick={({ key }) => {
            handleMenuClick(key);
            setMobileMenuVisible(false);
          }}
          style={{ border: 'none' }}
        />
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t bg-white">
          <Button
            type="text"
            icon={<HomeOutlined />}
            onClick={handleBackToHome}
            className="w-full"
          >
            返回首页
          </Button>
        </div>
      </Drawer>
    </Layout>
  );
};

export default ConfigCenter;