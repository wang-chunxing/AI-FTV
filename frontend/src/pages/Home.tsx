import React from 'react';
import { Card, Button, Typography, Space, Row, Col, Steps, Divider } from 'antd';
import { FileTextOutlined, SoundOutlined, TranslationOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../constants';
import QuickConfigBar from '../components/QuickConfigBar';

const { Title, Paragraph, Text } = Typography;
const { Step } = Steps;

const Home: React.FC = () => {
  const navigate = useNavigate();

  const features = [
    {
      icon: <FileTextOutlined style={{ fontSize: '48px', color: '#1890ff' }} />,
      title: '文档上传',
      description: '支持PDF、Word、TXT、Markdown等多种文档格式'
    },
    {
      icon: <TranslationOutlined style={{ fontSize: '48px', color: '#52c41a' }} />,
      title: '智能转换',
      description: 'AI驱动的文档内容分析和语音合成'
    },
    {
      icon: <SoundOutlined style={{ fontSize: '48px', color: '#fa8c16' }} />,
      title: '高质量音频',
      description: '自然流畅的语音输出，支持多种音色选择'
    },
    {
      icon: <PlayCircleOutlined style={{ fontSize: '48px', color: '#722ed1' }} />,
      title: '在线播放',
      description: '内置音频播放器，支持进度控制和下载'
    }
  ];

  const steps = [
    {
      title: '上传文档',
      description: '选择并上传您的文档文件'
    },
    {
      title: 'AI处理',
      description: '系统自动分析文档内容并生成语音'
    },
    {
      title: '收听音频',
      description: '在线播放或下载生成的音频文件'
    }
  ];

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-8 max-w-6xl mx-auto">
      {/* 快速配置栏迁移至上传页，首页不再全局生效 */}
      
      {/* 头部介绍 */}
      <div className="text-center mb-12 sm:mb-16">
        <Title level={1} className="mb-4 text-3xl sm:text-4xl lg:text-5xl">
          AI文档转播客
        </Title>
        <Paragraph className="text-base sm:text-lg text-gray-600 mb-8 max-w-2xl mx-auto">
          将您的文档智能转换为高质量音频，让阅读变得便捷和高效
        </Paragraph>
        <Space 
          size="large" 
          direction="horizontal"
          className="flex justify-center"
        >
          <Button 
            type="primary" 
            size="large" 
            icon={<FileTextOutlined />}
            onClick={() => navigate(ROUTES.UPLOAD)}
            className="w-full sm:w-auto"
          >
            开始转换
          </Button>
          <Button 
            size="large" 
            onClick={() => navigate(ROUTES.HISTORY)}
            className="w-full sm:w-auto"
          >
            查看历史记录
          </Button>
        </Space>
      </div>

      {/* 功能特色 */}
      <div className="mb-12 sm:mb-16">
        <Title level={2} className="text-center mb-8 sm:mb-12 text-2xl sm:text-3xl">
          功能特色
        </Title>
        <Row gutter={[24, 24]}>
          {features.map((feature, index) => (
            <Col xs={24} sm={12} lg={6} key={index}>
              <Card 
                hoverable
                className="h-full text-center transition-all duration-300 hover:shadow-lg"
              >
                <div className="mb-4">
                  {feature.icon}
                </div>
                <Title level={4} className="text-lg sm:text-xl mb-2">
                  {feature.title}
                </Title>
                <Text type="secondary" className="text-sm sm:text-base">
                  {feature.description}
                </Text>
              </Card>
            </Col>
          ))}
        </Row>
      </div>

      <Divider />

      {/* 使用步骤 */}
      <div className="mb-12 sm:mb-16">
        <Title level={2} className="text-center mb-8 sm:mb-12 text-2xl sm:text-3xl">
          使用步骤
        </Title>
        <Row justify="center">
          <Col xs={24} md={18} lg={12}>
            <Steps current={-1} direction="horizontal" className="text-sm sm:text-base">
              {steps.map((step, index) => (
                <Step key={index} title={step.title} description={step.description} />
              ))}
            </Steps>
          </Col>
        </Row>
      </div>

      <Divider />

      {/* 底部信息 */}
      <div className="text-center p-4 sm:p-6 bg-gray-50 rounded-lg">
        <Text type="secondary" className="text-sm sm:text-base">
          支持格式：PDF、DOCX、TXT、Markdown | 文件大小：最大50MB
        </Text>
      </div>
    </div>
  );
};

export default Home;