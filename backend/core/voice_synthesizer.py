import os
import time
import logging
import requests
import json
import uuid
import struct
import websocket
import asyncio
try:
    import websockets  # 官方双向TTS推荐库
    WEBSOCKETS_AVAILABLE = True
except ImportError:
    WEBSOCKETS_AVAILABLE = False
import threading

# 安全导入dotenv
load_dotenv = None
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    # 如果没有安装python-dotenv，创建一个空函数
    def load_dotenv():
        pass

from typing import Optional, List, Dict, Any

# 导入配置系统
from config.config import Config

# 延迟导入 pydub，避免在 Python 3.13 下因 audioop 缺失导致模块加载阶段出现噪声告警
AudioSegment = None
Sine = None
pydub_available = None  # 使用 None 表示尚未尝试导入

def _try_import_pydub(logger: Optional[logging.Logger] = None) -> bool:
    """按需导入 pydub，兼容 Python 3.13（audioop 移除）导致的导入失败。

    - 仅在需要使用 pydub 功能时尝试导入，避免模块加载阶段的告警。
    - 在导入失败时记录一次性告警，并回退到简化的 WAV 合并逻辑。
    """
    global AudioSegment, Sine, pydub_available
    if pydub_available is not None:
        return bool(pydub_available)
    try:
        from pydub import AudioSegment as _AS
        try:
            from pydub.generators import Sine as _Sine
        except Exception:
            _Sine = None
        AudioSegment = _AS
        Sine = _Sine
        pydub_available = True
        return True
    except Exception as e:
        # 在 Python 3.13 上，pydub 会因为 audioop/pyaudioop 缺失而无法导入
        pydub_available = False
        if logger:
            logger.warning(
                f"pydub 导入失败，将使用简化的音频处理功能（原因: {e}）。"
            )
        return False

class VoiceSynthesizer:
    """
    语音合成器，负责将文本转换为语音
    """
    
    def __init__(self):
        """
        初始化语音合成器
        """
        self.logger = logging.getLogger(__name__)
        load_dotenv()
        
        # 获取配置实例
        self.config = Config.get_config()
        
        # 从配置系统获取TTS配置（明确区分HTTP与WebSocket端点；避免使用通用endpoint导致WSS被HTTP误用）
        tts_config = self.config.get_model_config('tts')
        if tts_config:
            self.api_key = tts_config.get('api_key')
            # HTTP 单向接口端点：仅使用专用环境变量或默认HTTPS端点
            self.tts_http_url = os.getenv('VOLC_TTS_HTTP_ENDPOINT', self.config.TTS_API_URL)
            if isinstance(self.tts_http_url, str) and self.tts_http_url.startswith('wss://'):
                self.logger.warning('检测到WSS端点被用于HTTP，回退到默认HTTPS单向端点')
                self.tts_http_url = self.config.TTS_API_URL
            # WebSocket 双向接口端点：专用环境变量或默认WSS端点
            self.tts_wss_url = os.getenv('VOLC_TTS_WSS_ENDPOINT', 'wss://openspeech.bytedance.com/api/v3/tts/bidirection')
            # 资源ID分离（HTTP与WS默认不同）：HTTP默认10029，WS通常为10048
            # 兼容旧变量 VOLC_TTS_API_RESOURCE_ID（用于HTTP），并提供新变量区分两端
            legacy_api_res = os.getenv('VOLC_TTS_API_RESOURCE_ID')
            self.http_resource_id = os.getenv('VOLC_TTS_HTTP_RESOURCE_ID', legacy_api_res or self.config.DEFAULT_TTS_API_RESOURCE_ID)
            # 默认统一为 10048（BigTTS），避免默认回退到 10029
            self.ws_resource_id = os.getenv('VOLC_TTS_WS_RESOURCE_ID', 'volc.service_type.10048')
            # 兼容旧字段，避免其它代码引用失败（指向HTTP资源ID）
            self.api_resource_id = self.http_resource_id
            # APP ID 优先使用 VOLC_TTS_APP_ID，再回退 VOLC_APP_ID
            self.appid = os.getenv('VOLC_TTS_APP_ID', tts_config.get('appid', os.getenv("VOLC_APP_ID", self.config.DEFAULT_APP_ID)))
        else:
            # 回退到环境变量
            self.api_key = os.getenv("VOLC_API_KEY")
            self.tts_http_url = os.getenv("VOLC_TTS_HTTP_ENDPOINT", self.config.TTS_API_URL)
            if isinstance(self.tts_http_url, str) and self.tts_http_url.startswith('wss://'):
                self.logger.warning('检测到WSS端点被用于HTTP，回退到默认HTTPS单向端点')
                self.tts_http_url = self.config.TTS_API_URL
            self.tts_wss_url = os.getenv("VOLC_TTS_WSS_ENDPOINT", "wss://openspeech.bytedance.com/api/v3/tts/bidirection")
            legacy_api_res = os.getenv("VOLC_TTS_API_RESOURCE_ID")
            self.http_resource_id = os.getenv("VOLC_TTS_HTTP_RESOURCE_ID", legacy_api_res or self.config.DEFAULT_TTS_API_RESOURCE_ID)
            self.ws_resource_id = os.getenv("VOLC_TTS_WS_RESOURCE_ID", "volc.service_type.10048")
            self.api_resource_id = self.http_resource_id
            self.appid = os.getenv("VOLC_TTS_APP_ID", os.getenv("VOLC_APP_ID", self.config.DEFAULT_APP_ID))
        
        # 从配置系统获取播客WebSocket配置
        podcast_config = self.config.get_model_config('podcast')
        if podcast_config:
            self.podcast_wss_url = podcast_config.get('wss_url')
            self.podcast_app_key = podcast_config.get('app_key')
            self.podcast_api_resource_id = podcast_config.get('api_resource_id')
            # 获取Token配置（从全局配置读取）
            self.tts_token_url = self.config.tts_token_url
            self.tts_access_token = self.config.tts_access_token
        else:
            # 回退到环境变量配置
            self.podcast_wss_url = os.getenv("VOLC_PODCAST_WSS_URL", self.config.DEFAULT_PODCAST_WSS_URL)
            self.podcast_app_key = os.getenv("VOLC_PODCAST_APP_KEY", self.config.DEFAULT_PODCAST_APP_KEY)
            self.podcast_api_resource_id = os.getenv("VOLC_PODCAST_API_RESOURCE_ID", self.config.DEFAULT_PODCAST_API_RESOURCE_ID)
            self.tts_token_url = os.getenv("VOLC_TTS_TOKEN_URL", self.config.DEFAULT_TTS_TOKEN_URL)
            # 若已有在配置中加载的 token 则复用，否则从环境读取（可能为空）
            self.tts_access_token = os.getenv("VOLC_TTS_ACCESS_TOKEN", self.tts_access_token or "")
        
        # 打印关键配置状态（隐藏敏感信息）
        self.logger.info(f"初始化完成 - TTS HTTP URL: {self.tts_http_url}")
        self.logger.info(f"初始化完成 - TTS WebSocket URL: {self.tts_wss_url}")
        self.logger.info(f"初始化完成 - TTS App ID: {self.appid}")
        self.logger.info(f"初始化完成 - Token可用: {'是' if self.tts_access_token else '否'}")
        self.logger.info(f"初始化完成 - HTTP资源ID: {self.http_resource_id}")
        self.logger.info(f"初始化完成 - WS资源ID: {self.ws_resource_id}")
        
        if not self.api_key:
            self.logger.warning("未配置火山引擎API密钥，播客功能可能无法正常使用")
        
        # 默认语音配置：优先使用环境变量提供的音色，否则使用官方已验证音色
        default_voice = (
            os.getenv("VOLC_VOICE_TYPE")
            or os.getenv("VOICE_TYPE_SHUANGKUAISISI")
            or "zh_female_shuangkuaisisi_moon_bigtts"
        )
        self.voice_configs = {
            "主持人": {
                "voice_type": default_voice,
                "speed": 1.0,
                "pitch": 0.0
            },
            "嘉宾": {
                "voice_type": default_voice,
                "speed": 1.0,
                "pitch": 0.0
            }
        }
        self.logger.info(f"初始化完成 - 默认voice_type: {default_voice}")

    def _get_resource_id(self, voice: str) -> str:
        """根据音色选择资源ID（来自官方示例）"""
        if voice and voice.startswith("S_"):
            return "volc.megatts.default"
        return "volc.service_type.10048"
    
    def synthesize_podcast(self, script: List[Dict[str, str]], output_folder: str) -> Optional[str]:
        """
        将播客脚本合成为完整的音频文件
        
        Args:
            script: 播客脚本，包含多个对话回合
            output_folder: 输出文件夹路径
            
        Returns:
            生成的音频文件路径，如果失败返回None
        """
        try:
            # 确保输出文件夹存在
            os.makedirs(output_folder, exist_ok=True)
            
            # 尝试获取token（如果需要）
            if not self.tts_access_token and hasattr(self, 'tts_token_url'):
                self.logger.info("尝试从服务器获取token...")
                token = self._get_token()
                if token:
                    self.logger.info("成功获取token")
                else:
                    self.logger.warning("无法获取token，将使用现有认证方式")
            
            # 先尝试HTTP单向接口；若失败（如55000000资源与说话人不匹配），回退到双向WebSocket
            result = self._synthesize_podcast_via_http(script, output_folder)
            
            # 验证结果
            if result and os.path.exists(result) and os.path.getsize(result) > 100:  # 确保文件大小合理
                self.logger.info(f"播客合成成功: {result}")
                return result
            else:
                self.logger.warning("HTTP播客合成失败，尝试使用双向WebSocket接口回退...")
                ws_result = self._synthesize_podcast_via_bidirection(script, output_folder)
                if ws_result and os.path.exists(ws_result) and os.path.getsize(ws_result) > 100:
                    self.logger.info(f"双向接口播客合成成功: {ws_result}")
                    return ws_result
                self.logger.error("播客合成失败，生成的文件无效或为空")
                raise ValueError("播客合成失败，生成的文件无效")
                
        except Exception as e:
            self.logger.error(f"合成播客时出错: {str(e)}")
            raise

    def _synthesize_podcast_via_bidirection(self, script: List[Dict[str, str]], output_folder: str) -> Optional[str]:
        """
        通过WebSocket双向接口合成播客音频（按回合合成并合并）。
        使用官方 bidirection 接口头部与基本流程。
        """
        if not WEBSOCKETS_AVAILABLE:
            self.logger.warning("未安装 websockets 库，无法使用双向接口")
            return None
        if not self.tts_access_token:
            self.logger.warning("缺少 VOLC_TTS_ACCESS_TOKEN，无法使用双向接口")
            return None

        try:
            segment_paths: List[str] = []
            timestamp = int(time.time())

            for idx, turn in enumerate(script):
                text = (turn.get("text") or "").strip()
                speaker = (turn.get("speaker") or "主持人").strip()
                if not text:
                    continue

                voice_type = self.voice_configs.get(speaker, {}).get("voice_type", "BV001_streaming")
                # 优先使用配置的WS资源ID；若未配置则按音色映射回退
                primary_resource_id = self.ws_resource_id or self._get_resource_id(voice_type)
                # 为避免服务端 55000000 资源与说话人不匹配错误，准备候选资源ID顺序：
                # 1) 当前推断/配置的资源ID
                # 2) 另一种资源ID（在 Megatts 与 BigTTS 间切换）
                alt_resource_id = "volc.megatts.default" if primary_resource_id != "volc.megatts.default" else "volc.service_type.10048"
                resource_candidates = [primary_resource_id, alt_resource_id]

                seg_name = f"podcast_seg_{timestamp}_{idx}"
                # 先以wav作为目标扩展名，若探测到非wav或裸PCM则动态调整
                seg_path = os.path.join(output_folder, f"{seg_name}.mp3")

                try:
                    audio_bytes = None
                    last_error: Optional[Exception] = None
                    # 先按当前 voice_type 与资源ID尝试；若失败且返回错误包含资源不匹配，则自动切换资源ID再试
                    for rid in resource_candidates:
                        try:
                            self.logger.info(f"双向TTS尝试: speaker={voice_type}, resource_id={rid}")
                            audio_bytes = asyncio.run(self._bidirectional_tts(text, voice_type, rid, encoding="mp3"))
                            if audio_bytes:
                                break
                        except Exception as e:
                            last_error = e
                            msg = str(e)
                            # 捕获资源不匹配特征，继续尝试备用资源
                            if "resource ID is mismatched" in msg or "55000000" in msg:
                                self.logger.warning(f"资源ID与音色不匹配，切换资源重试: {msg}")
                                continue
                            else:
                                # 其它错误直接退出循环
                                break

                    # 若资源切换仍失败，尝试将 voice_type 回退到默认 BigTTS 官方音色再试一次
                    if not audio_bytes:
                        fallback_voice = (
                            os.getenv("VOLC_VOICE_TYPE")
                            or os.getenv("VOICE_TYPE_SHUANGKUAISISI")
                            or "zh_female_shuangkuaisisi_moon_bigtts"
                        )
                        rid_for_fallback = self._get_resource_id(fallback_voice)
                        self.logger.warning(
                            f"双向TTS使用默认音色回退: speaker={fallback_voice}, resource_id={rid_for_fallback}"
                        )
                        try:
                            audio_bytes = asyncio.run(
                                self._bidirectional_tts(text, fallback_voice, rid_for_fallback, encoding="mp3")
                            )
                        except Exception as e:
                            last_error = e

                    if audio_bytes:
                        # 探测格式，若是mp3/ogg则修正扩展名；若为裸PCM则补WAV头
                        ext = self._detect_audio_format(audio_bytes)
                        target_path = seg_path
                        if ext == 'mp3':
                            base, _ = os.path.splitext(seg_path)
                            target_path = base + '.mp3'
                        elif ext == 'ogg':
                            base, _ = os.path.splitext(seg_path)
                            target_path = base + '.ogg'
                        elif ext == 'wav':
                            # 已包含WAV头，直接写出
                            pass
                        else:
                            # 视为PCM，补一段WAV容器头（统一采样率为44100）
                            try:
                                audio_bytes = self._wrap_pcm_as_wav(audio_bytes, sample_rate=44100, nchannels=1, sampwidth=2)
                            except Exception as wrap_err:
                                self.logger.warning(f"为PCM补WAV头失败，原始写出: {wrap_err}")
                        with open(target_path, "wb") as f:
                            f.write(audio_bytes)
                        if os.path.exists(target_path) and os.path.getsize(target_path) > 0:
                            segment_paths.append(target_path)
                    else:
                        self.logger.warning(
                            f"双向接口未返回音频数据，片段({idx})跳过，最后错误: {last_error}"
                        )
                except Exception as e:
                    self.logger.warning(f"双向片段合成失败({idx}): {e}")
                    continue

            if not segment_paths:
                raise RuntimeError("双向接口未生成任何有效音频片段")

            merged = self._merge_audio_segments(segment_paths, output_folder)
            # 清理片段文件，避免output残留
            try:
                for p in segment_paths:
                    if os.path.exists(p):
                        os.remove(p)
            except Exception as cleanup_err:
                self.logger.warning(f"清理片段文件失败: {cleanup_err}")
            return merged
        except Exception as e:
            self.logger.error(f"双向合成播客时出错: {e}")
            return None

    async def _bidirectional_tts(self, text: str, voice_type: str, resource_id: str, encoding: str = "wav") -> Optional[bytes]:
        """改为直接调用官方 bidirection.py 提供的函数，避免协议差异。"""
        try:
            # 固定导入到官方demo包路径或本地fallback
            try:
                from volcengine_bidirection_demo.protocols.bidirection import synthesize_bidirection  # 官方示例路径
            except Exception:
                from backend.core.bidirection import synthesize_bidirection  # 兼容本地实现路径
        except Exception as e:
            self.logger.error(f"无法导入官方双向函数: {e}")
            return None

        try:
            audio = await synthesize_bidirection(
                text=text,
                voice_type=voice_type,
                encoding=encoding,
                appid=os.getenv("VOLC_TTS_APP_ID") or os.getenv("VOLC_APP_ID", self.appid),
                access_token=os.getenv("VOLC_TTS_ACCESS_TOKEN", self.tts_access_token),
                resource_id=resource_id,
                endpoint=os.getenv("VOLC_TTS_ENDPOINT", self.tts_wss_url),
            )
            return audio if audio else None
        except Exception as e:
            self.logger.warning(f"调用官方双向合成失败: {e}")
            return None

    def _detect_audio_format(self, data: bytes) -> Optional[str]:
        """根据文件头简单探测音频格式，返回 'wav'/'mp3'/'ogg' 或 None。"""
        try:
            if not data or len(data) < 4:
                return None
            # WAV: 前4字节 'RIFF' 且偏移8-12为 'WAVE'
            if data[:4] == b'RIFF' and data[8:12] == b'WAVE':
                return 'wav'
            # OGG: 开头 'OggS'
            if data[:4] == b'OggS':
                return 'ogg'
            # MP3: 'ID3' 标签或帧同步 0xFFEx/0xFFFx
            if data[:3] == b'ID3' or (data[0] == 0xFF and (data[1] & 0xE0) == 0xE0):
                return 'mp3'
        except Exception:
            pass
        return None

    def _wrap_pcm_as_wav(self, pcm: bytes, sample_rate: int = 44100, nchannels: int = 1, sampwidth: int = 2) -> bytes:
        """将裸PCM字节包装为WAV容器并返回完整WAV字节。"""
        import io
        import wave
        buf = io.BytesIO()
        with wave.open(buf, 'wb') as wf:
            wf.setnchannels(nchannels)
            wf.setsampwidth(sampwidth)
            wf.setframerate(sample_rate)
            wf.writeframes(pcm)
        return buf.getvalue()
    
    def _synthesize_podcast_via_http(self, script: List[Dict[str, str]], output_folder: str) -> Optional[str]:
        """
        通过HTTP V3单向接口合成播客音频（按回合合成并合并）
        
        Args:
            script: 播客脚本，包含多个对话回合
            output_folder: 输出文件夹路径
            
        Returns:
            生成的音频文件路径
        """
        try:
            segment_paths: List[str] = []
            timestamp = int(time.time())
            for idx, turn in enumerate(script):
                text = (turn.get("text") or "").strip()
                speaker = (turn.get("speaker") or "主持人").strip()
                if not text:
                    continue
                # 每段合成到独立文件（统一为wav，便于后续拼接）
                seg_name = f"podcast_seg_{timestamp}_{idx}"
                seg_path = os.path.join(output_folder, f"{seg_name}.wav")
                try:
                    actual_path = self._call_tts_api(text, speaker, seg_path)
                    path_to_check = actual_path or seg_path
                    # 仅接受存在且非空的片段，避免占位与空文件
                    if os.path.exists(path_to_check) and os.path.getsize(path_to_check) > 1024:
                        segment_paths.append(path_to_check)
                    else:
                        self.logger.warning(f"片段无效或过小，已丢弃({idx}): {path_to_check}")
                except Exception as e:
                    self.logger.warning(f"片段合成失败({idx}): {e}")
                    continue
            if not segment_paths:
                raise RuntimeError("未生成任何有效音频片段")
            # 合并片段
            merged = self._merge_audio_segments(segment_paths, output_folder)
            # 清理片段文件，避免output残留
            try:
                for p in segment_paths:
                    if os.path.exists(p):
                        os.remove(p)
            except Exception as cleanup_err:
                self.logger.warning(f"清理片段文件失败: {cleanup_err}")
            return merged
        except Exception as e:
            self.logger.error(f"HTTP合成播客时出错: {e}")
            return None
    
    def _connect_websocket(self, request_data: Dict[str, Any], request_id: str) -> Optional[bytes]:
        """
        建立WebSocket连接并处理响应
        
        Args:
            request_data: 请求数据
            request_id: 请求ID
            
        Returns:
            合成的音频数据
        """
        audio_data = bytearray()
        connection_established = threading.Event()
        processing_complete = threading.Event()
        error_occurred = threading.Event()
        error_message = None
        
        def on_open(ws):
            nonlocal connection_established, error_message
            self.logger.info("WebSocket连接已建立")
            connection_established.set()
            
            try:
                # 发送请求数据 - 使用二进制协议
                json_data = json.dumps(request_data, ensure_ascii=False)
                self.logger.info(f"发送请求数据，长度: {len(json_data)} 字节")
                # 使用自定义的二进制帧格式发送JSON
                binary_frame = self._create_binary_frame(json_data, is_text=True)
                ws.send(binary_frame, websocket.ABNF.OPCODE_BINARY)
                self.logger.info("请求数据发送成功（使用二进制协议）")
            except Exception as e:
                self.logger.error(f"发送请求数据时出错: {str(e)}")
                error_occurred.set()
                error_message = str(e)
        
        def on_message(ws, message):
            nonlocal audio_data, error_message
            
            try:
                # 根据官方文档，所有消息都使用二进制协议
                if isinstance(message, bytes):
                    # 解析二进制帧
                    message_type, payload = self._parse_binary_frame(message)
                    
                    self.logger.debug(f"收到二进制帧 - 类型: {message_type}, 负载长度: {len(payload)}字节")
                    
                    if message_type == 0x03:  # 文本消息
                        try:
                            response_json = payload.decode('utf-8')
                            control_message = json.loads(response_json)
                            self.logger.info(f"收到控制消息: {control_message}")
                            if 'code' in control_message:
                                if control_message['code'] == 0:
                                    self.logger.info("收到成功响应")
                                    # 检查是否是结束响应
                                    if control_message.get('finish', False):
                                        processing_complete.set()
                                        self.logger.info("收到结束标记，处理完成")
                                else:
                                    self.logger.error(f"收到错误响应: {control_message}")
                                    error_occurred.set()
                                    error_message = str(control_message)
                                    ws.close()
                            elif 'status' in control_message:
                                self.logger.info(f"处理状态: {control_message['status']}")
                        except Exception as e:
                            self.logger.error(f"解析文本帧失败: {str(e)}")
                    elif message_type == 0x02:  # 音频消息
                        # 直接保存音频数据
                        audio_data.extend(payload)
                        self.logger.debug(f"接收到音频数据，累计长度: {len(audio_data)}字节")
                    else:
                        self.logger.warning(f"收到未知消息类型: {message_type}")
            except Exception as e:
                self.logger.error(f"处理消息时出错: {str(e)}")
                error_occurred.set()
                error_message = str(e)
                ws.close()
        
        def on_error(ws, error):
            error_str = str(error)
            self.logger.error(f"WebSocket错误: {error_str}")
            # 打印更详细的错误信息，帮助调试
            print(f"\n=== WebSocket错误详情 ===")
            print(f"错误类型: {type(error).__name__}")
            print(f"错误信息: {error_str}")
            print("请检查:")
            print("1. Token是否正确")
            print("2. App ID是否正确")
            print("3. WebSocket URL是否正确")
            print("4. 网络连接是否正常")
            print("5. 二进制协议实现是否正确")
            print("========================")
            
            error_occurred.set()
            nonlocal error_message
            error_message = error_str
        
        def on_close(ws, close_status_code, close_msg):
            self.logger.info(f"WebSocket连接已关闭: {close_status_code} - {close_msg}")
            processing_complete.set()
            
        # 将token添加到URL查询参数中，作为双重保险
        # 检查URL是否已经包含查询参数
        if '?' in self.podcast_wss_url:
            ws_url = f"{self.podcast_wss_url}&access_token={self.tts_access_token}"
        else:
            ws_url = f"{self.podcast_wss_url}?access_token={self.tts_access_token}"
        
        self.logger.info(f"WebSocket URL (包含token): {ws_url}")
        
        # 根据官方文档设置正确的认证头部
        headers = {
            'Content-Type': 'application/json',
            'X-Api-Request-Id': request_id,
            'X-Api-App-Id': self.appid,  # 控制台APP ID
            'X-Api-Access-Token': self.tts_access_token,  # STS Access Token
            'X-Api-Resource-Id': self.podcast_api_resource_id,  # 播客WebSocket资源ID
            'X-Api-App-Key': self.podcast_app_key,  # 控制台App Key
            'Authorization': f'Bearer {self.tts_access_token}',
        }
        
        # 打印详细的认证信息日志
        self.logger.info(f"认证头 - X-Api-App-Id: {self.appid}")
        # 打印访问密钥前缀以便调试（避免泄露完整密钥）
        masked = (self.tts_access_token or "")
        masked = (masked[:4] + "***") if masked else ""
        self.logger.info(f"认证头 - X-Api-Access-Token: {masked}")
        self.logger.info(f"认证头 - X-Api-Resource-Id: {self.podcast_api_resource_id}")
        self.logger.info(f"认证头 - X-Api-App-Key: {self.podcast_app_key}")
        self.logger.info(f"认证头 - X-Api-Request-Id: {request_id}")
        self.logger.info("根据官方文档设置的认证头已设置完成")
        
        # 打印等效的curl命令（WebSocket请求转换为HTTP请求示例）
        # 注意：WebSocket需要特殊工具，但这里提供HTTP等效命令作为参考
        http_equivalent_url = ws_url.replace('wss://', 'https://')
        escaped_json = json.dumps(request_data, ensure_ascii=False).replace('"', '\\"')
        curl_command = (
            'curl -v "' + http_equivalent_url + '" '
            '-H "Content-Type: application/json" '
            '-H "X-Api-Request-Id: ' + request_id + '" '
            '-H "X-Api-App-Id: ' + str(self.appid) + '" '
            '-H "X-Api-Access-Key: ' + masked + '" '
            f'-H "X-Api-Resource-Id: {self.podcast_api_resource_id}" '
            '-H "X-Api-App-Key: ' + str(self.podcast_app_key) + '" '
            '-d "' + escaped_json + '"'
            )
        
        print("\n等效的HTTP请求命令（用于调试）:")
        print(curl_command)
        
        # 同时提供WebSocket工具的使用示例
        ws_tool_example = f'# 使用websocat等WebSocket工具连接示例\nwebsocat "{ws_url}" -H="Content-Type: application/json" -H="X-Api-Request-Id: {request_id}" -H="X-Api-App-Id: {self.appid}" -H="X-Api-Access-Token: {self.tts_access_token}" -d "{json.dumps(request_data, ensure_ascii=False)}"'
        
        print("\nWebSocket连接命令示例（使用websocat工具）:")
        print(ws_tool_example)
        
        # 打印认证信息摘要供用户检查
        print("\n=== 认证信息检查 ===")
        print(f"App ID: {self.appid}")
        print(f"Token: {self.tts_access_token[:4]}...{self.tts_access_token[-4:]}")
        print(f"URL中是否包含token: {'是' if 'access_token=' in ws_url else '否'}")
        print(f"请求头中是否包含token: {'是' if 'X-Api-Access-Token' in headers else '否'}")
        
        # 创建WebSocket连接 - 使用构建的包含认证参数的URL
        ws = websocket.WebSocketApp(
            ws_url,
            header=headers,
            on_open=on_open,
            on_message=on_message,
            on_error=on_error,
            on_close=on_close
        )
        
        # 启动WebSocket连接
        ws_thread = threading.Thread(target=ws.run_forever)
        ws_thread.daemon = True
        ws_thread.start()
        
        # 等待连接建立或超时
        connection_success = connection_established.wait(timeout=10)
        if not connection_success:
            self.logger.error("无法建立WebSocket连接，连接超时")
            ws.close()
            raise ConnectionError("无法建立WebSocket连接")
        
        # 等待处理完成或超时（最多600秒）
        processing_complete.wait(timeout=600)
        
        # 如果出现错误
        if error_occurred.is_set():
            ws.close()
            raise RuntimeError(f"WebSocket处理错误: {error_message}")
        
        # 确保连接关闭
        ws.close()
        
        if len(audio_data) > 0:
            self.logger.info(f"成功接收音频数据，总长度: {len(audio_data)} 字节")
            return bytes(audio_data)
        else:
            self.logger.warning("未接收到音频数据")
            return None
    
    def _create_binary_frame(self, payload: str, is_text: bool = True) -> bytes:
        """
        创建火山引擎WebSocket V3协议二进制帧
        
        Args:
            payload: 负载数据
            is_text: 是否为文本数据
            
        Returns:
            二进制帧数据
        """
        # 协议常量定义
        VERSION = 1  # 协议版本v1
        HEADER_SIZE = 4  # 头部大小4字节
        
        # 消息类型定义
        TEXT_MESSAGE = 0x03  # 文本消息
        AUDIO_MESSAGE = 0x02  # 音频消息
        
        # 序列化方式
        JSON_SERIALIZE = 1  # JSON序列化
        RAW_SERIALIZE = 0   # 原始序列化
        
        # 头部字节配置
        # Byte 0: 协议版本(4位) + 头部大小(4位)
        byte0 = (VERSION << 4) | HEADER_SIZE
        
        # Byte 1: 消息类型(4位) + 标志(4位)
        message_type = TEXT_MESSAGE if is_text else AUDIO_MESSAGE
        byte1 = (message_type << 4) | 0x00  # 无标志
        
        # Byte 2: 序列化方式(4位) + 压缩方式(4位)
        serialize_type = JSON_SERIALIZE if is_text else RAW_SERIALIZE
        byte2 = (serialize_type << 4) | 0x00  # 无压缩
        
        # Byte 3: 保留位
        byte3 = 0x00
        
        # 头部
        header = bytes([byte0, byte1, byte2, byte3])
        
        # 负载大小（4字节大端）
        payload_bytes = payload.encode('utf-8') if is_text else payload
        payload_size = len(payload_bytes)
        payload_size_bytes = struct.pack('>I', payload_size)
        
        # 构建完整帧（header + payload_size + payload）
        full_frame = header + payload_size_bytes + payload_bytes
        
        self.logger.debug(f"创建二进制帧 - 类型: {message_type}, 大小: {len(full_frame)}字节, 负载大小: {payload_size}字节")
        
        return full_frame

    def _create_mock_audio(self, target_path: str) -> Optional[str]:
        """已弃用：不再生成占位音频，返回None。"""
        self.logger.debug("_create_mock_audio 已弃用，返回 None")
        return None
    
    def _parse_binary_frame(self, frame: bytes) -> tuple:
        """
        解析火山引擎WebSocket V3协议二进制帧
        
        Args:
            frame: 二进制帧数据
            
        Returns:
            (消息类型, 负载数据)
        """
        # 记录原始帧的十六进制表示，用于调试
        self.logger.debug(f"接收到原始二进制数据: {frame.hex()[:64]}...")
        
        # 检查帧长度
        if len(frame) < 4:
            self.logger.warning(f"收到无效帧，长度过短: {len(frame)}字节")
            return (0, frame)  # 返回整个帧作为负载
        
        try:
            # 尝试不同的解析策略
            # 策略1: 尝试直接提取消息类型（可能是WebSocket协议帧本身的类型）
            if len(frame) >= 2:
                # WebSocket协议帧的第一个字节包含FIN和操作码
                opcode = frame[0] & 0x0F
                self.logger.debug(f"检测到WebSocket操作码: {opcode}")
                
                # 如果是二进制帧或文本帧，尝试提取实际负载
                if opcode in [0x01, 0x02]:  # 文本或二进制数据
                    # 简化处理：跳过可能的掩码和头部，直接返回整个帧
                    return (opcode, frame)
            
            # 策略2: 尝试火山引擎V3协议格式
            if len(frame) >= 8:
                # 尝试解析消息类型（不同的位组合）
                message_type = frame[1] & 0x0F  # 尝试低4位
                if message_type == 0:
                    message_type = (frame[1] >> 4) & 0x0F  # 尝试高4位
                
                # 尝试解析负载大小（使用不同的字节序）
                try:
                    # 尝试大端
                    payload_size = struct.unpack('>I', frame[4:8])[0]
                    # 如果payload_size过大，可能是字节序问题
                    if payload_size > 1000000:  # 超过1MB的负载不太可能
                        # 尝试小端
                        payload_size = struct.unpack('<I', frame[4:8])[0]
                except:
                    payload_size = len(frame) - 8
                
                self.logger.debug(f"尝试解析 - 消息类型: {message_type}, 负载大小: {payload_size}")
                
                # 根据消息类型进行特殊处理
                if message_type == 0x0F:  # 错误消息类型15
                    # 尝试将整个帧解析为JSON（如果是文本数据）
                    try:
                        text_content = frame.decode('utf-8')
                        self.logger.debug(f"类型15消息内容: {text_content[:100]}...")
                        return (message_type, text_content.encode('utf-8'))
                    except:
                        pass
                
                # 提取负载
                if len(frame) > 8:
                    payload = frame[8:]
                    return (message_type, payload)
            
            # 默认策略：返回整个帧作为负载，类型为0
            return (0, frame)
            
        except Exception as e:
            self.logger.error(f"解析二进制帧时出错: {str(e)}")
            # 出错时返回整个帧，避免丢失数据
            return (0, frame)
    
    def _synthesize_text(self, text: str, speaker: str, output_folder: str, filename: str) -> Optional[str]:
        """
        合成单个文本片段
        
        Args:
            text: 要合成的文本
            speaker: 说话者
            output_folder: 输出文件夹路径
            filename: 输出文件名
            
        Returns:
            生成的音频文件路径
        """
        # 统一使用wav作为默认输出，便于无pydub情况下合并
        output_path = os.path.join(output_folder, f"{filename}.wav")
        
        try:
            # 始终尝试调用官方V3 HTTP接口（优先使用access_token）
            result = self._call_tts_api(text, speaker, output_path)
            if result and os.path.exists(result) and os.path.getsize(result) > 0:
                return result
            # API失败或返回空文件时，直接返回None，交由上层标记失败
            return None
        except Exception as e:
            self.logger.error(f"合成文本 '{text[:30]}...' 时出错: {str(e)}")
            # 返回None以便上层处理失败逻辑
            return None
    
    def _call_tts_api(self, text: str, speaker: str, output_path: str) -> str:
        """
        调用火山引擎语音合成API
        
        Args:
            text: 要合成的文本
            speaker: 说话者
            output_path: 输出文件路径
            
        Returns:
            输出文件路径，确保始终返回有效路径
        """
        try:
            # 获取说话者的语音配置（兼容旧字段speaker）
            voice_config = self.voice_configs.get(speaker, self.voice_configs.get("主持人", {}))
            voice_type = voice_config.get("voice_type") or voice_config.get("speaker") or "BV001_streaming"
            # HTTP单向接口适配：字符版 Seed-TTS 使用 10029；并发/双向使用 10048
            # BigTTS 或 ICL 声音通常不通过HTTP字符版提供，直接回退到双向WS
            if (voice_type and (voice_type.startswith("S_") or "bigtts" in voice_type.lower())):
                self.logger.warning(f"voice_type={voice_type} 不适用于HTTP字符版，回退到双向WS接口")
                return None
            resource_id = self.http_resource_id  # 默认 10029
            self.logger.info(f"HTTP TTS 使用资源ID: {resource_id}，voice_type: {voice_type}")

            # 官方V3 HTTP接口参数（改为优先请求wav，便于无pydub合并）
            # 官方推荐：浏览器兼容用 mp3，采样率 24000；资源ID需与模型版本匹配
            payload = {
                "appid": self.appid,
                "text": text,
                "voice_type": voice_type,
                "api_resource_id": resource_id,
                "audio_config": {
                    "format": "mp3",
                    "sample_rate": 24000
                }
            }

            # 构建请求头：使用 Bearer; {token}
            if not getattr(self, 'tts_access_token', None):
                # 若无token，尝试获取；失败则生成模拟音频
                try:
                    self._get_token()
                except Exception:
                    pass
            if not getattr(self, 'tts_access_token', None):
                self.logger.warning("未配置access_token，跳过合成")
                return None

            app_key = getattr(self, 'podcast_app_key', None) or ""
            # 对齐官方HTTP认证头：使用 App-Key/Access-Key
            headers = {
                "Authorization": f"Bearer {self.tts_access_token}",
                "Content-Type": "application/json",
                "Accept": "audio/wav, audio/mpeg, application/json",
                "X-Api-App-Key": str(self.appid),
                "X-Api-Access-Key": str(self.tts_access_token),
                "X-Api-Resource-Id": resource_id,
            }

            # 构造带资源ID的请求URL（部分服务要求在查询参数中提供）
            base_url = self.tts_http_url or ''
            # 构造查询参数：资源ID与appid
            query_parts = []
            if 'api_resource_id=' not in base_url:
                query_parts.append(f"api_resource_id={resource_id}")
            if 'appid=' not in base_url:
                query_parts.append(f"appid={self.appid}")
            if query_parts:
                sep = '&' if '?' in base_url else '?'
                url = f"{base_url}{sep}{'&'.join(query_parts)}"
            else:
                url = base_url

            # 发送请求到V3 HTTP单向接口，防止误用WSS端点
            if url.startswith('wss://'):
                self.logger.warning('检测到WSS URL用于HTTP请求，强制回退到HTTPS单向端点')
                url = self.config.TTS_API_URL
            response = requests.post(url, headers=headers, json=payload, timeout=60)
            
            if response.status_code == 200:
                content_type = response.headers.get('Content-Type', '')
                # 若返回 text/plain，一般表示错误或说明文本，不是音频
                if isinstance(content_type, str) and content_type.lower().startswith('text/plain'):
                    self.logger.warning(f"TTS返回text/plain，非音频内容: {response.text[:120]}")
                    return None
                if 'application/json' in content_type:
                    try:
                        resp_json = response.json()
                        # 兼容不同返回结构，尝试多个常见字段名
                        audio_b64 = (
                            resp_json.get('audio')
                            or resp_json.get('data')
                            or (resp_json.get('payload') or {}).get('audio')
                            or (resp_json.get('result') or {}).get('audio')
                        )
                        if audio_b64:
                            import base64
                            audio_bytes = base64.b64decode(audio_b64)
                            # 根据预期格式写出正确扩展名（默认为mp3）
                            base, _ = os.path.splitext(output_path)
                            target_path = base + '.mp3'
                            fmt = ((resp_json.get('audio_config') or {}).get('format')
                                   or (resp_json.get('format'))
                                   or 'mp3')
                            fmt = str(fmt).lower()
                            if fmt == 'wav':
                                target_path = base + '.wav'
                            elif fmt == 'ogg' or fmt == 'ogg_opus':
                                target_path = base + '.ogg'
                            with open(target_path, 'wb') as f:
                                f.write(audio_bytes)
                            self.logger.info(f"成功生成音频文件(JSON): {target_path}")
                            return target_path
                        else:
                            self.logger.warning(f"TTS返回JSON未包含音频字段")
                            return None
                    except Exception as je:
                        self.logger.warning(f"解析TTS返回JSON失败: {str(je)}")
                        return None
                else:
                    # 根据返回的 Content-Type 决定文件扩展名
                    ct = content_type.lower() if isinstance(content_type, str) else ''
                    base, _ = os.path.splitext(output_path)
                    target_path = output_path
                    if 'audio/mpeg' in ct or 'mpeg' in ct or 'mp3' in ct:
                        target_path = base + '.mp3'
                    elif 'audio/wav' in ct or 'wav' in ct:
                        target_path = base + '.wav'
                    elif 'audio/ogg' in ct or 'ogg' in ct:
                        target_path = base + '.ogg'
                    # 保存二进制音频内容
                    with open(target_path, 'wb') as f:
                        f.write(response.content)
                    self.logger.info(f"成功生成音频文件: {target_path} (Content-Type: {content_type})")
                    return target_path
            else:
                # 返回None以便上层标记任务失败（不再生成占位音频）
                self.logger.warning(f"TTS API调用失败: {response.status_code} {response.text}")
                return None
        except Exception as e:
            # 返回None，避免生成占位音频
            self.logger.warning(f"TTS API调用异常: {str(e)}")
            return None

    # 移除占位音频生成逻辑，失败时返回None并由上层处理
    
    def _merge_audio_segments(self, segment_paths: List[str], output_folder: str) -> str:
        """
        合并多个音频片段为一个文件
        
        Args:
            segment_paths: 音频片段路径列表
            output_folder: 输出文件夹
            
        Returns:
            合并后的音频文件路径
        """
        try:
            # 生成输出文件名，根据片段扩展选择格式
            timestamp = int(time.time())
            default_ext = '.mp3'
            if segment_paths:
                _, first_ext = os.path.splitext(segment_paths[0])
                if first_ext:
                    default_ext = first_ext
            output_path = os.path.join(output_folder, f"podcast_{timestamp}{default_ext}")
            
            # 按需尝试导入 pydub（避免模块加载阶段的告警）
            use_pydub = _try_import_pydub(self.logger)
            if use_pydub and AudioSegment is not None:
                # 创建一个空的音频对象
                combined = AudioSegment.empty()

                # 添加每个音频片段
                for path in segment_paths:
                    if os.path.exists(path):
                        try:
                            segment = AudioSegment.from_file(path)
                            combined += segment
                            # 片段之间添加短暂的停顿
                            combined += AudioSegment.silent(duration=300)  # 300ms停顿
                        except Exception as e:
                            self.logger.warning(f"读取音频片段 {path} 时出错: {str(e)}")

                # 统一采样参数，尽量提升可听度（强制到 24000Hz/mono/16bit）
                try:
                    # 目标：24000Hz, 16-bit, mono
                    combined = combined.set_frame_rate(24000).set_sample_width(2).set_channels(1)
                except Exception as pconf_err:
                    self.logger.warning(f"标准化采样参数失败（忽略继续导出）: {pconf_err}")

                # 标准化与增益提升（避免过低音量）
                try:
                    from pydub import effects
                    # 先做归一化（避免削波）
                    combined = effects.normalize(combined)
                    # 如果整体电平仍偏低，适度增加增益
                    try:
                        dbfs = combined.dBFS
                    except Exception:
                        dbfs = -30.0
                    target_dbfs = -16.0
                    gain = target_dbfs - (dbfs if dbfs is not None else -30.0)
                    if gain > 0:
                        # 限制最大增益，防止过度提升
                        combined = combined.apply_gain(min(gain, 8.0))
                    self.logger.info(f"合并音频电平: dBFS={dbfs:.2f}, 增益调整={min(max(gain, 0), 8.0):.2f}dB")
                except Exception as g_err:
                    self.logger.warning(f"归一化/增益调整失败（继续导出）: {g_err}")

                # 尝试导出合并后的音频，失败则优雅回退
                try:
                    # 根据扩展导出
                    ext = os.path.splitext(output_path)[1].lower().strip('.')
                    export_kwargs = {}
                    if ext == 'mp3':
                        export_kwargs = {"bitrate": "128k"}
                    combined.export(output_path, format=ext or "mp3", **export_kwargs)
                    self.logger.info(f"成功合并音频文件: {output_path}")
                except Exception as exp_err:
                    self.logger.warning(f"导出合并音频失败: {str(exp_err)}")
                    return None
            else:
                # 严格的WAV拼接实现（不再做“简化回退/占位”），参数不一致则跳过该片段
                self.logger.info("使用内置WAV拼接（pydub不可用）")
                if not segment_paths:
                    return None

                first = segment_paths[0]
                _, first_ext = os.path.splitext(first)
                first_ext = (first_ext or '').lower()
                if output_path.lower().endswith('.mp3'):
                    output_path = output_path[:-4] + '.wav'

                if first_ext != '.wav':
                    # 不支持非WAV片段的拼接，直接返回失败，由上层标记任务失败
                    self.logger.error("检测到非WAV片段，已中止合并。请确保TTS输出为wav。")
                    return None

                import wave
                try:
                    # 以第一个片段的参数作为输出参数
                    with wave.open(first, 'rb') as wf_first:
                        nchannels = wf_first.getnchannels()
                        sampwidth = wf_first.getsampwidth()
                        framerate = wf_first.getframerate()

                    with wave.open(output_path, 'wb') as wf_out:
                        wf_out.setnchannels(nchannels)
                        wf_out.setsampwidth(sampwidth)
                        wf_out.setframerate(framerate)

                        for path in segment_paths:
                            if not os.path.exists(path):
                                continue
                            try:
                                with wave.open(path, 'rb') as wf_in:
                                    if (wf_in.getnchannels() != nchannels or
                                        wf_in.getsampwidth() != sampwidth or
                                        wf_in.getframerate() != framerate):
                                        self.logger.warning(f"片段参数不一致，跳过: {path}")
                                        continue
                                    frames = wf_in.readframes(wf_in.getnframes())
                                    wf_out.writeframes(frames)
                            except Exception as seg_err:
                                self.logger.warning(f"写入片段失败，跳过: {path}, 错误: {seg_err}")
                            # 片段间插入约300ms静音（与采样率一致）
                            silence_frames = int(framerate * 0.3)
                            wf_out.writeframes(b"\x00" * silence_frames * sampwidth * nchannels)
                    self.logger.info(f"成功合并WAV音频文件: {output_path}")
                except Exception as wav_err:
                    self.logger.error(f"WAV合并失败: {wav_err}")
                    return None

            # 合并完成后进行有效性校验（支持mp3/wav/ogg）
            try:
                valid = self._validate_audio(output_path)
            except Exception as v_err:
                self.logger.warning(f"校验合并音频失败: {v_err}")
                valid = False
            if not valid:
                self.logger.error("合并后的音频疑似静音或时长过短，判定失败")
                return None

            return output_path
        except Exception as e:
            # 不再生成任何占位文件，直接返回失败
            self.logger.error(f"合并音频片段时出错: {str(e)}")
            return None

    def _validate_wav_audio(self, path: str, min_duration: float = 1.0, min_rms: float = 100.0) -> bool:
        """校验WAV是否有效（时长足够且非静音）。不依赖audioop。"""
        import wave, struct
        if not (os.path.exists(path) and os.path.getsize(path) > 1024):
            return False
        with wave.open(path, 'rb') as wf:
            nframes = wf.getnframes()
            framerate = wf.getframerate() or 1
            sampwidth = wf.getsampwidth()
            duration = nframes / float(framerate)
            if duration < min_duration:
                return False
            raw = wf.readframes(nframes)
        # 计算简单RMS（支持8位与16位）
        if sampwidth == 2:
            count = len(raw) // 2
            if count == 0:
                return False
            fmt = '<' + ('h' * count)
            try:
                samples = struct.unpack(fmt, raw[:count*2])
            except Exception:
                return False
            # 简化RMS
            ssum = 0.0
            for s in samples:
                ssum += s * s
            rms = (ssum / count) ** 0.5
        elif sampwidth == 1:
            # 8位PCM是无符号，需要以128为中心
            if not raw:
                return False
            ssum = 0.0
            for b in raw:
                v = b - 128
                ssum += v * v
            rms = (ssum / len(raw)) ** 0.5
        else:
            # 其他位宽不做严格校验，要求至少有数据与时长
            rms = min_rms
        return rms >= min_rms

    def _validate_audio(self, path: str, min_duration: float = 1.0, min_dbfs: float = -45.0) -> bool:
        """通用音频校验，优先使用pydub检测时长与dBFS；WAV回退到专用校验。"""
        if not (os.path.exists(path) and os.path.getsize(path) > 2048):
            return False
        ext = os.path.splitext(path)[1].lower()
        # 优先使用pydub
        try:
            if _try_import_pydub(self.logger) and AudioSegment is not None:
                seg = AudioSegment.from_file(path)
                duration = len(seg) / 1000.0
                dbfs = None
                try:
                    dbfs = seg.dBFS
                except Exception:
                    dbfs = -60.0
                return (duration >= min_duration) and (dbfs is None or dbfs > min_dbfs)
        except Exception:
            pass
        # 回退：WAV使用专用校验；其他格式按文件大小和扩展名粗略通过
        if ext == '.wav':
            return self._validate_wav_audio(path, min_duration=min_duration)
        # 非WAV缺少深入校验时，至少要求文件不小于10KB
        return os.path.getsize(path) >= 10 * 1024
    
    def set_voice_config(self, speaker: str, voice_id: str, speed: float = 1.0, pitch: float = 0.0):
        """
        设置说话者的语音配置（使用官方字段 voice_type）
        
        Args:
            speaker: 说话者名称
            voice_id: 语音类型ID（voice_type）
            speed: 语速，1.0为正常速度
            pitch: 音调，0.0为正常音调
        """
        self.voice_configs[speaker] = {
            "voice_type": voice_id,
            "speed": speed,
            "pitch": pitch
        }
        self.logger.info(f"更新了说话者 '{speaker}' 的语音配置为 voice_type={voice_id}")
        
    def _get_token(self):
        """
        从服务器获取token
        """
        if hasattr(self, 'tts_token_url') and self.tts_token_url:
            try:
                headers = {
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json"
                }
                response = requests.get(self.tts_token_url, headers=headers, timeout=10)
                if response.status_code == 200:
                    token_data = response.json()
                    if 'token' in token_data:
                        self.tts_access_token = token_data['token']
                        return self.tts_access_token
                    self.logger.warning("Token响应中未找到token字段")
            except Exception as e:
                self.logger.error(f"获取token失败: {str(e)}")
        return None
