# AI-FTV (AI File To Voice) 🎙️

一个智能的文档转语音播客系统，能够将PDF、Word、TXT、Markdown等文档转换为高质量的音频播客。

## 🌟 功能特性

### 核心功能
- 📄 **多格式文档支持**：支持PDF、Word(.docx)、TXT、Markdown等格式
- 🎯 **智能内容提取**：自动识别文档结构，提取关键内容
- 🗣️ **高质量语音合成**：支持多种语音模型和音色选择
- 🎧 **播客格式输出**：生成专业的播客音频文件
- ⚡ **实时处理进度**：WebSocket实时推送处理进度

### 高级功能
- 🔧 **配置中心**：灵活的模型配置和参数调整
- 📊 **任务管理**：完整的任务生命周期管理
- 🎵 **音频播放器**：内置音频播放和下载功能
- 🏃‍♂️ **双向TTS**：支持双向语音合成技术
- 🔄 **批处理**：支持批量文档处理

## 🏗️ 技术架构

### 前端技术栈
- **框架**: React 18 + TypeScript
- **构建工具**: Vite
- **UI组件库**: Ant Design 5.x
- **状态管理**: Zustand
- **样式**: Tailwind CSS
- **路由**: React Router v6
- **HTTP客户端**: Axios
- **WebSocket**: Socket.IO Client

### 后端技术栈
- **框架**: Flask + Python 3.13
- **数据库**: SQLite (开发) / PostgreSQL (生产)
- **对象存储**: MinIO (可选)
- **文档处理**: python-docx, PyPDF2
- **语音合成**: 支持多种TTS引擎
- **实时通信**: Flask-SocketIO

### 部署架构
- **容器化**: Docker + Docker Compose
- **反向代理**: Nginx (可选)
- **进程管理**: Gunicorn (生产环境)

## 🚀 快速开始

### 环境要求
- Node.js ≥ 18.0.0
- Python ≥ 3.10
- pip ≥ 21.0

### 1. 克隆项目
```bash
git clone https://github.com/your-username/AI-FTV.git
cd AI-FTV
```

### 2. 安装依赖

#### 前端依赖
```bash
# 安装前端依赖
npm install

# 或者使用 pnpm (推荐)
pnpm install
```

#### 后端依赖
```bash
# 创建虚拟环境
python -m venv venv

# 激活虚拟环境
# Windows
venv\\Scripts\\activate
# macOS/Linux
source venv/bin/activate

# 安装后端依赖
pip install -r requirements.txt
```

### 3. 环境配置

#### 基础配置
复制环境变量模板并配置：
```bash
cp .env.example .env
```

编辑 `.env` 文件，配置必要的参数：
```env
# 基础配置
FLASK_ENV=development
FLASK_DEBUG=true
SECRET_KEY=your-secret-key-here

# 文件上传
UPLOAD_FOLDER=uploads
OUTPUT_FOLDER=output
MAX_CONTENT_LENGTH=52428800

# 数据库配置 (可选)
DATABASE_URL=sqlite:///aiftv.db
# PostgreSQL示例
# DATABASE_URL=postgresql://user:password@localhost:5432/aiftv

# MinIO配置 (可选)
MINIO_ENDPOINT=localhost:9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=aiftv
MINIO_SECURE=false

# 语音合成配置
TTS_MODEL=default
TTS_VOICE=zh-CN-XiaoxiaoNeural
TTS_SPEED=1.0
TTS_PITCH=1.0
```

### 4. 启动服务

#### 开发模式
```bash
# 启动前端开发服务器
npm run dev

# 启动后端API服务器
python backend/api/server.py
```

#### 生产模式
```bash
# 构建前端
npm run build

# 启动后端生产服务器
gunicorn backend.api.server:app -w 4 -b 0.0.0.0:5000
```

### 5. 访问应用
- 前端地址: http://localhost:3010
- 后端API: http://localhost:5000
- API文档: http://localhost:5000/api/docs

## 📁 项目结构

```
AI-FTV/
├── frontend/                 # 前端代码
│   ├── src/
│   │   ├── components/      # React组件
│   │   ├── pages/          # 页面组件
│   │   ├── stores/         # 状态管理
│   │   ├── services/       # API服务
│   │   ├── hooks/          # 自定义Hooks
│   │   ├── types/          # TypeScript类型定义
│   │   └── utils/          # 工具函数
│   ├── public/             # 静态资源
│   └── package.json        # 前端依赖
├── backend/                  # 后端代码
│   ├── api/                 # API接口
│   │   ├── server.py        # Flask主应用
│   │   ├── models.py        # 数据模型
│   │   └── storage.py       # 存储服务
│   └── core/                # 核心业务逻辑
│       ├── main.py          # 主处理逻辑
│       ├── document_processor.py  # 文档处理
│       ├── voice_synthesizer.py   # 语音合成
│       └── model_handler.py       # 模型管理
├── uploads/                 # 上传文件目录
├── output/                  # 输出文件目录
├── tests/                   # 测试文件
├── scripts/                 # 脚本文件
├── docker/                  # Docker配置
├── requirements.txt         # Python依赖
├── package.json            # Node.js依赖
└── docker-compose.yml      # Docker Compose配置
```

## 🔧 配置说明

### 语音模型配置
系统支持多种语音合成模型，可以在配置中心进行设置：

- **Azure TTS**: Microsoft Azure语音服务
- **Edge TTS**: Microsoft Edge TTS
- **系统TTS**: 操作系统内置TTS
- **自定义模型**: 支持接入自定义TTS模型

### 文档处理配置
- **PDF处理**: 支持扫描版PDF的OCR识别
- **Word处理**: 支持.docx格式的完整解析
- **Markdown处理**: 支持MD格式的语法解析
- **文本处理**: 支持TXT格式的智能分段

## 🧪 测试

### 运行测试
```bash
# 运行后端测试
python -m pytest tests/

# 运行特定测试
python -m pytest tests/test_document_processor.py
python -m pytest tests/test_voice_synthesizer.py
```

### API测试
```bash
# 健康检查
curl http://localhost:5000/api/health

# 文件上传测试
curl -X POST -F "file=@test.pdf" http://localhost:5000/api/upload
```

## 🐳 Docker部署

### 快速部署
```bash
# 使用Docker Compose一键部署
docker-compose up -d
```

### 自定义部署
```bash
# 构建镜像
docker build -t ai-ftv .

# 运行容器
docker run -d -p 5000:5000 -p 3010:3010 ai-ftv
```

## 🔒 安全说明

### 敏感信息处理
- 所有API密钥和敏感配置都通过环境变量传递
- 生产环境请使用强密码和密钥
- 定期更新和轮换敏感信息
- 使用HTTPS协议保护数据传输

### 文件安全
- 上传文件会进行类型和大小检查
- 支持病毒扫描接口（可扩展）
- 文件存储路径隔离
- 定期清理临时文件

## 🤝 贡献指南

### 开发流程
1. Fork项目到您的仓库
2. 创建功能分支 (`git checkout -b feature/amazing-feature`)
3. 提交更改 (`git commit -m 'Add some amazing feature'`)
4. 推送到分支 (`git push origin feature/amazing-feature`)
5. 创建Pull Request

### 代码规范
- 前端代码遵循ESLint规则
- 后端代码遵循PEP 8规范
- 提交前请运行代码检查
- 添加必要的测试用例

## 📝 许可证

本项目采用 [MIT License](LICENSE) 开源协议。

## 🆘 问题反馈

如果您在使用过程中遇到问题，请通过以下方式反馈：

- 提交 [GitHub Issue](https://github.com/your-username/AI-FTV/issues)
- 发送邮件至: your-email@example.com
- 加入讨论群组

## 🙏 致谢

感谢所有为这个项目做出贡献的开发者和用户。

---

⭐ 如果这个项目对您有帮助，请给我们一个Star！

Made with ❤️ by AI-FTV Team
