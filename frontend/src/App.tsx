import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { ROUTES } from './constants';

// 页面组件
import HomePage from './pages/Home';
import UploadPage from './pages/UploadPage';
import ProcessingPage from './pages/ProcessingPage';
import PlayerPage from './pages/PlayerPage';
import HistoryPage from './pages/HistoryPage';
import ConfigCenter from './pages/ConfigCenter';

// 布局组件
import AppLayout from './components/AppLayout';

// 样式
import './index.css';

const App: React.FC = () => {
  return (
    <ConfigProvider locale={zhCN}>
      <Router>
        <AppLayout>
          <Routes>
            <Route path={ROUTES.HOME} element={<HomePage />} />
            <Route path={ROUTES.UPLOAD} element={<UploadPage />} />
            <Route path={ROUTES.PROCESSING} element={<ProcessingPage />} />
            <Route path={ROUTES.PLAYER} element={<PlayerPage />} />
            <Route path={ROUTES.HISTORY} element={<HistoryPage />} />
            <Route path={ROUTES.CONFIG_CENTER} element={<ConfigCenter />} />
            <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
          </Routes>
        </AppLayout>
      </Router>
    </ConfigProvider>
  );
};

export default App;
