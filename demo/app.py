import os
import time
import json
import streamlit as st
from streamlit_option_menu import option_menu
from src.main import AIFTVSystem

# 设置页面配置
st.set_page_config(
    page_title="AI-FTV 文档到播客转换系统",
    page_icon="🎙️",
    layout="wide",
    initial_sidebar_state="expanded"
)

# 创建系统实例
@st.cache_resource
class SystemSingleton:
    _instance = None
    
    @classmethod
    def get_instance(cls):
        if cls._instance is None:
            cls._instance = AIFTVSystem()
        return cls._instance

def initialize_session_state():
    """
    初始化会话状态
    """
    if 'processing' not in st.session_state:
        st.session_state.processing = False
    
    if 'result' not in st.session_state:
        st.session_state.result = None
    
    if 'uploaded_file' not in st.session_state:
        st.session_state.uploaded_file = None
    
    if 'history' not in st.session_state:
        st.session_state.history = []

def display_header():
    """
    显示页面标题和介绍
    """
    st.title("🎙️ AI-FTV 文档到播客转换系统")
    st.markdown("""
    <div style="background-color: #f0f2f6; padding: 15px; border-radius: 10px; margin-bottom: 20px;">
        <p style="font-size: 16px; color: #333;">
        欢迎使用AI-FTV系统！本系统可以将PDF、TXT、DOCX格式的文档转换为自然流畅的播客内容。
        只需上传您的文档，系统将自动提取内容、生成对话脚本并合成语音播客。
        </p>
    </div>
    """, unsafe_allow_html=True)

def display_file_uploader():
    """
    显示文件上传组件
    """
    st.subheader("📁 上传文档")
    
    # 支持的文件类型
    supported_types = ['pdf', 'txt', 'docx']
    
    # 文件上传器
    uploaded_file = st.file_uploader(
        "选择要转换的文档",
        type=supported_types,
        label_visibility="collapsed"
    )
    
    if uploaded_file is not None:
        st.session_state.uploaded_file = uploaded_file
        
        # 显示文件信息
        col1, col2 = st.columns([3, 1])
        with col1:
            st.success(f"已上传: **{uploaded_file.name}**")
        with col2:
            file_size = len(uploaded_file.getbuffer()) / 1024
            st.info(f"文件大小: {file_size:.2f} KB")
        
        # 预览文档内容（如果是文本文件）
        if uploaded_file.name.endswith('.txt'):
            uploaded_file.seek(0)
            content = uploaded_file.read().decode('utf-8', errors='ignore')
            if len(content) > 500:
                content = content[:500] + "\n\n[内容过长，仅显示前500字符]"
            st.text_area("文档预览", content, height=200, disabled=True)
        
    return uploaded_file

def display_voice_settings():
    """
    显示语音设置组件
    """
    st.subheader("🔊 语音设置")
    
    col1, col2 = st.columns(2)
    
    with col1:
        st.markdown("**主持人设置**")
        host_voice = st.selectbox(
            "选择主持人声音",
            ["默认女声", "专业女声", "活泼女声", "沉稳女声"],
            key="host_voice"
        )
    
    with col2:
        st.markdown("**嘉宾设置**")
        guest_voice = st.selectbox(
            "选择嘉宾声音",
            ["默认男声", "专业男声", "活力男声", "成熟男声"],
            key="guest_voice"
        )
    
    # 语速设置
    voice_speed = st.slider(
        "语音速度",
        min_value=0.5,
        max_value=2.0,
        value=1.0,
        step=0.1,
        help="调整语音播放速度"
    )
    
    return host_voice, guest_voice, voice_speed

def process_document(uploaded_file, host_voice, guest_voice, voice_speed):
    """
    处理上传的文档
    """
    if not uploaded_file:
        st.warning("请先上传文档")
        return
    
    # 开始处理
    st.session_state.processing = True
    st.session_state.result = None
    
    # 创建临时文件夹
    temp_dir = os.path.join("temp", str(int(time.time())))
    os.makedirs(temp_dir, exist_ok=True)
    
    # 保存上传的文件
    file_path = os.path.join(temp_dir, uploaded_file.name)
    with open(file_path, "wb") as f:
        f.write(uploaded_file.getbuffer())
    
    # 准备输出文件夹
    output_folder = os.path.join(temp_dir, "output")
    os.makedirs(output_folder, exist_ok=True)
    
    try:
        # 获取系统实例
        system = SystemSingleton.get_instance()
        
        # 设置语音参数
        voice_mapping = {
            "默认女声": "BV700_v2_streaming",
            "专业女声": "BV701_v2_streaming",
            "活泼女声": "BV702_v2_streaming",
            "沉稳女声": "BV703_v2_streaming",
            "默认男声": "BV601_streaming",
            "专业男声": "BV602_streaming",
            "活力男声": "BV603_streaming",
            "成熟男声": "BV604_streaming"
        }
        
        if host_voice in voice_mapping:
            system.set_voice_parameters("主持人", voice_id=voice_mapping[host_voice])
        if guest_voice in voice_mapping:
            system.set_voice_parameters("嘉宾", voice_id=voice_mapping[guest_voice])
        system.set_voice_parameters("主持人", speed=voice_speed)
        system.set_voice_parameters("嘉宾", speed=voice_speed)
        
        # 显示进度条
        progress_bar = st.progress(0)
        status_text = st.empty()
        
        status_text.text("开始处理文档...")
        progress_bar.progress(10)
        
        # 执行处理
        result = system.process_document_to_podcast(file_path, output_folder)
        progress_bar.progress(100)
        
        if result['status'] == 'success':
            status_text.success("处理完成！")
            st.session_state.result = result
            st.session_state.history.append({
                'timestamp': time.time(),
                'filename': uploaded_file.name,
                'audio_file': result['audio_file']
            })
        else:
            status_text.error(f"处理失败: {result.get('error', '未知错误')}")
            st.error(f"处理失败: {result.get('error', '未知错误')}")
            
    except Exception as e:
        st.error(f"发生错误: {str(e)}")
    finally:
        st.session_state.processing = False

def display_results():
    """
    显示处理结果
    """
    if st.session_state.result and st.session_state.result['status'] == 'success':
        result = st.session_state.result
        
        st.success("✅ 播客生成成功！")
        
        # 使用选项卡显示不同的结果
        tab1, tab2, tab3 = st.tabs(["🎧 音频播放", "📝 播客脚本", "📊 分析结果"])
        
        with tab1:
            # 播放音频
            if os.path.exists(result['audio_file']):
                with open(result['audio_file'], 'rb') as audio_file:
                    audio_bytes = audio_file.read()
                    st.audio(audio_bytes, format='audio/mp3')
                
                # 提供下载链接
                st.download_button(
                    label="💾 下载音频文件",
                    data=audio_bytes,
                    file_name=os.path.basename(result['audio_file']),
                    mime='audio/mp3'
                )
            else:
                st.warning("音频文件不存在")
        
        with tab2:
            # 显示播客脚本
            if result['podcast_script']:
                st.markdown("### 播客对话脚本")
                
                # 格式化显示对话
                for i, turn in enumerate(result['podcast_script'], 1):
                    speaker_color = "#3b82f6" if turn['speaker'] == "主持人" else "#10b981"
                    st.markdown(f"""
                    <div style="display: flex; margin-bottom: 15px;">
                        <div style="min-width: 80px; font-weight: bold; color: {speaker_color};">
                            {turn['speaker']}:
                        </div>
                        <div style="flex: 1; padding: 8px 12px; background-color: #f3f4f6; border-radius: 8px;">
                            {turn['text']}
                        </div>
                    </div>
                    """, unsafe_allow_html=True)
            else:
                st.warning("播客脚本不可用")
        
        with tab3:
            # 显示分析结果
            if result['analysis_result']:
                analysis = result['analysis_result']
                
                st.markdown("### 文档分析结果")
                
                st.markdown("**摘要**")
                st.info(analysis.get('summary', '无摘要信息'))
                
                st.markdown("**关键要点**")
                for i, point in enumerate(analysis.get('key_points', []), 1):
                    st.markdown(f"{i}. {point}")
                
                st.markdown("**主要主题**")
                topics = analysis.get('main_topics', [])
                if topics:
                    for topic in topics:
                        st.markdown(f"- {topic}")
            else:
                st.warning("分析结果不可用")

def display_history():
    """
    显示历史记录
    """
    st.subheader("📋 历史记录")
    
    if not st.session_state.history:
        st.info("暂无历史记录")
        return
    
    # 按时间倒序显示
    for item in reversed(st.session_state.history):
        timestamp = time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(item['timestamp']))
        
        with st.expander(f"{item['filename']} - {timestamp}"):
            if os.path.exists(item['audio_file']):
                with open(item['audio_file'], 'rb') as audio_file:
                    audio_bytes = audio_file.read()
                    st.audio(audio_bytes, format='audio/mp3')
                
                st.download_button(
                    label="下载音频",
                    data=audio_bytes,
                    file_name=os.path.basename(item['audio_file']),
                    mime='audio/mp3'
                )
            else:
                st.warning("音频文件已不存在")

def display_about():
    """
    显示关于页面
    """
    st.title("关于 AI-FTV 系统")
    
    st.markdown("""
    ## 系统简介
    
    AI-FTV (AI File to Voice) 是一个功能强大的文档处理与播客生成系统，
    支持将各种格式的文档转换为自然流畅的播客内容。
    
    ## 核心功能
    
    - **多格式文档支持**：处理PDF、TXT、DOCX等常见文档格式
    - **智能内容分析**：提取关键信息，生成结构化摘要
    - **对话脚本生成**：创建自然的主持人与嘉宾对话
    - **高质量语音合成**：将文本转换为流畅的语音播客
    - **用户友好界面**：提供直观的Web界面和命令行工具
    
    ## 技术栈
    
    - **后端框架**：Python
    - **Web界面**：Streamlit
    - **AI模型**：火山引擎字节豆包模型
    - **语音合成**：火山引擎语音服务
    - **文档处理**：PyPDF2、python-docx
    
    ## 使用提示
    
    1. 上传文档时，请确保文件大小适中，过大的文件可能导致处理时间较长
    2. 对于复杂文档，建议先进行预处理，移除不必要的内容
    3. 语音合成需要网络连接访问火山引擎API
    4. 生成的播客内容可能需要根据实际需求进行编辑调整
    """
    )

def main():
    """
    主函数
    """
    # 初始化会话状态
    initialize_session_state()
    
    # 侧边栏菜单
    with st.sidebar:
        selected = option_menu(
            "AI-FTV 系统",
            ["主页", "历史记录", "关于"],
            icons=["house", "clock-history", "info-circle"],
            menu_icon="cast",
            default_index=0
        )
    
    # 根据选择显示不同页面
    if selected == "主页":
        display_header()
        
        # 创建两列布局
        col1, col2 = st.columns([2, 1])
        
        with col1:
            # 文件上传
            uploaded_file = display_file_uploader()
            
            # 处理按钮
            if st.button(
                "🚀 开始转换",
                type="primary",
                disabled=st.session_state.processing or not uploaded_file
            ):
                # 获取语音设置
                host_voice = st.session_state.get("host_voice", "默认女声")
                guest_voice = st.session_state.get("guest_voice", "默认男声")
                voice_speed = st.session_state.get("voice_speed", 1.0)
                
                # 处理文档
                process_document(uploaded_file, host_voice, guest_voice, voice_speed)
            
            # 显示结果
            if st.session_state.processing:
                st.info("正在处理中，请稍候...")
            elif st.session_state.result:
                display_results()
        
        with col2:
            # 语音设置
            display_voice_settings()
            
            # 快速帮助
            with st.expander("❓ 快速帮助"):
                st.markdown("""
                **如何使用：**
                1. 上传支持的文档（PDF、TXT、DOCX）
                2. 选择喜欢的语音设置
                3. 点击开始转换按钮
                4. 等待处理完成，收听或下载播客
                
                **注意事项：**
                - 首次使用可能需要一些时间初始化
                - 处理大型文档可能需要更长时间
                - 生成的播客质量取决于文档内容和结构
                """)
    
    elif selected == "历史记录":
        display_history()
    
    elif selected == "关于":
        display_about()

if __name__ == "__main__":
    main()