import React, { useState } from 'react';
import { Layout, Menu, Button, Space, Drawer, Dropdown } from 'antd';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  HomeOutlined, 
  UploadOutlined, 
  HistoryOutlined,
  MenuOutlined,
  GithubOutlined,
  SettingOutlined,
  UserOutlined
} from '@ant-design/icons';
import { ROUTES } from '../constants';

const { Header, Content, Footer } = Layout;

interface AppLayoutProps {
  children: React.ReactNode;
}

const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuVisible, setMobileMenuVisible] = useState(false);

  const menuItems = [
    {
      key: ROUTES.HOME,
      icon: <HomeOutlined />,
      label: '首页',
      onClick: () => {
        navigate(ROUTES.HOME);
        setMobileMenuVisible(false);
      }
    },
    {
      key: ROUTES.UPLOAD,
      icon: <UploadOutlined />,
      label: '上传文档',
      onClick: () => {
        navigate(ROUTES.UPLOAD);
        setMobileMenuVisible(false);
      }
    },
    {
      key: ROUTES.HISTORY,
      icon: <HistoryOutlined />,
      label: '历史记录',
      onClick: () => {
        navigate(ROUTES.HISTORY);
        setMobileMenuVisible(false);
      }
    }
  ];

  const getSelectedKey = () => {
    const path = location.pathname;
    if (path === ROUTES.HOME) return ROUTES.HOME;
    if (path.includes('/upload')) return ROUTES.UPLOAD;
    if (path.includes('/history')) return ROUTES.HISTORY;
    // 处理任务进度页面时，不高亮不存在的“查看进度”菜单，保持历史记录选中
    if (path.includes('/processing')) return ROUTES.HISTORY;
    return ROUTES.HOME;
  };

  return (
    <Layout className="min-h-screen">
      <Header className="bg-white shadow-sm px-0 fixed top-0 w-full z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center">
              <div className="text-2xl font-bold text-blue-600 mr-8">
                AI-FTV
              </div>
              <div className="hidden sm:block">
                <Menu
                  mode="horizontal"
                  selectedKeys={[getSelectedKey()]}
                  items={menuItems}
                  className="border-b-0 flex-1"
                />
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <Button
                type="text"
                icon={<GithubOutlined />}
                href="https://github.com/your-repo/ai-ftv"
                target="_blank"
                rel="noopener noreferrer"
                className="hidden md:inline"
              >
                GitHub
              </Button>
              
              <Dropdown
                menu={{
                  items: [
                    {
                      key: 'config',
                      icon: <SettingOutlined />,
                      label: '配置中心',
                      onClick: () => navigate(ROUTES.CONFIG_CENTER)
                    },
                    {
                      key: 'profile',
                      icon: <UserOutlined />,
                      label: '个人设置',
                      disabled: true
                    }
                  ]
                }}
                placement="bottomRight"
              >
                <Button
                  type="text"
                  icon={<SettingOutlined />}
                  className="hidden sm:inline"
                >
                  设置
                </Button>
              </Dropdown>
              
              <Button
                type="text"
                icon={<MenuOutlined />}
                onClick={() => setMobileMenuVisible(true)}
                className="sm:hidden"
              />
            </div>
          </div>
        </div>
      </Header>

      <Drawer
        title="菜单"
        placement="right"
        onClose={() => setMobileMenuVisible(false)}
        open={mobileMenuVisible}
        styles={{ body: { padding: 0 } }}
      >
        <Menu
          mode="inline"
          selectedKeys={[getSelectedKey()]}
          items={menuItems}
          style={{ border: 'none' }}
        />
      </Drawer>
      
      <Content className="bg-gray-50 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </div>
      </Content>
      
      <Footer className="text-center bg-white border-t">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-gray-600">
            AI-FTV ©{new Date().getFullYear()} 文档转播客系统
          </p>
          <p className="text-xs text-gray-400 mt-2">
            支持PDF、Word、TXT、Markdown等多种文档格式转换为高质量音频
          </p>
        </div>
      </Footer>
    </Layout>
  );
};

export default AppLayout;