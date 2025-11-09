import os
import logging
from typing import Optional, Dict, Any
from backend.core.document_processor import DocumentProcessor
from backend.core.model_handler import ModelHandler

# 尝试导入语音合成器，如果失败则记录警告
VoiceSynthesizer = None
voice_synthesizer_available = False
try:
    from backend.core.voice_synthesizer import VoiceSynthesizer
    voice_synthesizer_available = True
except ImportError as e:
    logging.warning(f"无法导入语音合成器模块: {str(e)}，语音合成功能将不可用")

class AIFTVSystem:
    """
    AI-FTV系统主类，整合文档处理、内容分析和语音合成功能
    """
    
    def __init__(self):
        """
        初始化AI-FTV系统
        """
        # 配置日志
        self._setup_logging()
        self.logger = logging.getLogger(__name__)
        
        # 初始化各个组件
        self.document_processor = DocumentProcessor()
        self.model_handler = ModelHandler()
        # 初始化语音合成器（如果可用）
        self.voice_synthesizer = None
        if voice_synthesizer_available:
            self.voice_synthesizer = VoiceSynthesizer()
        else:
            self.logger.warning("语音合成器不可用，将只生成播客脚本")
        
        self.logger.info("AI-FTV系统初始化完成")
    
    def _setup_logging(self):
        """
        配置日志系统
        """
        logging.basicConfig(
            level=logging.INFO,
            format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
            handlers=[
                logging.StreamHandler(),
                logging.FileHandler("ai_ftv.log")
            ]
        )
    
    def process_document_to_podcast(self, input_file: str, output_folder: str) -> Dict[str, Any]:
        """
        完整处理流程：从文档到播客
        
        Args:
            input_file: 输入文档路径
            output_folder: 输出文件夹路径
            
        Returns:
            处理结果，包含各阶段的输出
        """
        result = {
            "status": "failed",
            "input_file": input_file,
            "document_text": None,
            "analysis_result": None,
            "podcast_script": None,
            "audio_file": None,
            "error": None
        }
        
        try:
            # 1. 确保输出文件夹存在
            os.makedirs(output_folder, exist_ok=True)
            
            # 2. 提取文档内容
            self.logger.info(f"开始处理文档: {input_file}")
            document_text = self.document_processor.process_document(input_file)
            
            if not document_text:
                raise ValueError("无法提取文档内容")
            
            result["document_text"] = document_text[:500] + "..." if len(document_text) > 500 else document_text
            self.logger.info(f"成功提取文档内容，长度: {len(document_text)} 字符")
            
            # 3. 分析文档内容
            self.logger.info("开始分析文档内容")
            analysis_result = self.model_handler.analyze_document(document_text)
            result["analysis_result"] = analysis_result
            self.logger.info("文档分析完成")
            
            # 4. 生成播客脚本
            self.logger.info("开始生成播客脚本")
            podcast_script = self.model_handler.generate_podcast_script(analysis_result)
            result["podcast_script"] = podcast_script
            try:
                turns_count = len(podcast_script) if hasattr(podcast_script, '__len__') else 0
            except Exception:
                turns_count = 0
            self.logger.info(f"成功生成播客脚本，包含 {turns_count} 个对话回合")
            
            # 保存播客脚本到文件
            script_path = os.path.join(output_folder, "podcast_script.json")
            self._save_script_to_file(podcast_script, script_path)
            self.logger.info(f"播客脚本已保存到: {script_path}")
            
            # 5. 合成语音（如果语音合成器可用）
            self.logger.info("开始合成播客语音")
            audio_file = None
            if self.voice_synthesizer and voice_synthesizer_available:
                audio_file = self.voice_synthesizer.synthesize_podcast(podcast_script, output_folder)
            elif not voice_synthesizer_available:
                self.logger.warning("语音合成功能不可用，跳过音频合成步骤")
            
            if voice_synthesizer_available:
                if audio_file:
                    result["audio_file"] = audio_file
                    result["status"] = "success"
                    self.logger.info(f"播客生成完成！音频文件: {audio_file}")
                else:
                    raise ValueError("语音合成失败")
            else:
                # 即使没有语音合成器，脚本生成也算成功
                result["status"] = "success"
                self.logger.info("播客脚本生成完成，由于语音合成器不可用，未生成音频文件")
                
        except Exception as e:
            error_msg = f"处理过程中出错: {str(e)}"
            self.logger.error(error_msg)
            result["error"] = str(e)
        
        return result
    
    def _save_script_to_file(self, script: list, file_path: str):
        """
        保存播客脚本到文件
        
        Args:
            script: 播客脚本数据
            file_path: 文件路径
        """
        try:
            import json
            with open(file_path, 'w', encoding='utf-8') as f:
                json.dump(script, f, ensure_ascii=False, indent=2)
        except Exception as e:
            self.logger.error(f"保存脚本文件失败: {str(e)}")
            raise
    
    def get_supported_formats(self) -> list:
        """
        获取支持的文件格式
        
        Returns:
            支持的文件格式列表
        """
        return [".pdf", ".txt", ".docx"]
    
    def validate_input_file(self, file_path: str) -> bool:
        """
        验证输入文件是否有效
        
        Args:
            file_path: 文件路径
            
        Returns:
            是否有效
        """
        if not os.path.exists(file_path):
            self.logger.error(f"文件不存在: {file_path}")
            return False
        
        file_extension = os.path.splitext(file_path)[1].lower()
        if file_extension not in self.get_supported_formats():
            self.logger.error(f"不支持的文件格式: {file_extension}")
            return False
        
        return True
    
    def set_voice_parameters(self, speaker: str, voice_id: str = None, speed: float = None, pitch: float = None):
        """
        设置语音参数
        
        Args:
            speaker: 说话者名称
            voice_id: 语音ID
            speed: 语速
            pitch: 音调
        """
        if voice_id or speed is not None or pitch is not None:
            config = {}
            if voice_id:
                config["voice_id"] = voice_id
            if speed is not None:
                config["speed"] = speed
            if pitch is not None:
                config["pitch"] = pitch
            
            # 获取当前配置
            current_config = self.voice_synthesizer.voice_configs.get(speaker, {})
            # 更新配置
            current_config.update(config)
            
            # 应用新配置
            self.voice_synthesizer.set_voice_config(
                speaker,
                current_config.get("voice_id"),
                current_config.get("speed", 1.0),
                current_config.get("pitch", 0.0)
            )
    
    def get_progress_info(self) -> Dict[str, Any]:
        """
        获取处理进度信息
        
        Returns:
            进度信息
        """
        # 这里可以扩展为实际的进度跟踪
        return {
            "stage": "idle",
            "progress": 0,
            "status": "ready"
        }

# 主程序入口
if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description='AI-FTV文档到播客转换系统')
    parser.add_argument('--input_file', type=str, required=True, help='输入文档路径')
    parser.add_argument('--output_folder', type=str, default='output', help='输出文件夹路径')
    
    args = parser.parse_args()
    
    # 创建系统实例并运行
    system = AIFTVSystem()
    result = system.process_document_to_podcast(args.input_file, args.output_folder)
    
    # 打印结果
    print(f"\n处理结果: {result['status']}")
    if result['status'] == 'success':
        print(f"音频文件: {result['audio_file']}")
    else:
        print(f"错误: {result['error']}")
