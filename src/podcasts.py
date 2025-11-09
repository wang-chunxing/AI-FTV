import asyncio
import base64
import json
import logging
import os
import time
from typing import List, Dict, Any, Optional, Union, BinaryIO

# 安装提示
try:
    import websockets
    WEBSOCKETS_AVAILABLE = True
except ImportError:
    print("提示: 建议安装 websockets 库以获得最佳体验。可以使用命令: pip install websockets")
    print("备选方案: 可以安装 websocket-client 库: pip install websocket-client")
    WEBSOCKETS_AVAILABLE = False

# 定义必要的常量和函数
class EventType:
    START_CONNECTION = "StartConnection"
    FINISH_SESSION = "FinishSession"
    ERROR = "Error"
    TEXT = "Text"
    AUDIO = "Audio"
    AUDIO_END = "AudioEnd"

class MsgType:
    REQ = "req"
    RESP = "resp"
    EVENT = "event"

def start_connection_msg(appid: str, token: str) -> Dict[str, Any]:
    return {
        "type": MsgType.EVENT,
        "event": EventType.START_CONNECTION,
        "data": {
            "appid": appid,
            "token": token
        }
    }

def finish_session_msg() -> Dict[str, Any]:
    return {
        "type": MsgType.EVENT,
        "event": EventType.FINISH_SESSION
    }

def text_msg(text: str, voice_type: str, **kwargs) -> Dict[str, Any]:
    data = {
        "text": text,
        "voice_type": voice_type
    }
    data.update(kwargs)
    return {
        "type": MsgType.REQ,
        "req": EventType.TEXT,
        "data": data
    }

# 如果没有websockets库，提供兼容层
if not WEBSOCKETS_AVAILABLE:
    class AsyncWebsocketClient:
        """websocket-client 的异步兼容层"""
        def __init__(self, uri, extra_headers=None):
            self.uri = uri
            self.extra_headers = extra_headers or {}
            self.ws = None
            self.connected = False
            
        async def __aenter__(self):
            import websocket
            import threading
            import queue
            
            self.message_queue = queue.Queue()
            self.error = None
            
            def on_message(ws, message):
                self.message_queue.put(message)
            
            def on_error(ws, error):
                self.error = error
                self.message_queue.put(None)  # 终止信号
            
            def on_close(ws, close_status_code, close_msg):
                self.connected = False
                self.message_queue.put(None)  # 终止信号
            
            def on_open(ws):
                self.connected = True
            
            # 创建WebSocket连接
            ws = websocket.WebSocketApp(
                self.uri,
                on_open=on_open,
                on_message=on_message,
                on_error=on_error,
                on_close=on_close,
                header=self.extra_headers
            )
            
            # 在单独的线程中运行
            self.ws_thread = threading.Thread(target=ws.run_forever)
            self.ws_thread.daemon = True
            self.ws_thread.start()
            
            # 等待连接建立
            timeout = 5
            start_time = time.time()
            while not self.connected:
                if time.time() - start_time > timeout:
                    raise Exception("连接超时")
                if self.error:
                    raise self.error
                await asyncio.sleep(0.1)
            
            self.ws = ws
            return self
        
        async def __aexit__(self, exc_type, exc_val, exc_tb):
            if self.ws:
                self.ws.close()
            if hasattr(self, 'ws_thread'):
                self.ws_thread.join(timeout=1)
        
        async def send(self, message):
            if self.ws:
                self.ws.send(message)
        
        async def receive(self):
            while True:
                try:
                    message = self.message_queue.get(block=False)
                    if message is None:
                        if self.error:
                            raise self.error
                        raise Exception("连接已关闭")
                    return message
                except queue.Empty:
                    await asyncio.sleep(0.01)

    async def connect(uri, **kwargs):
        """兼容websockets.connect的接口"""
        extra_headers = kwargs.get('extra_headers', None)
        if 'additional_headers' in kwargs:
            extra_headers = kwargs['additional_headers']
        return AsyncWebsocketClient(uri, extra_headers=extra_headers)
else:
    connect = websockets.connect

class PodcastTTS:
    def __init__(self,
                 appid: str,
                 appkey: str,
                 access_token: str,
                 resource_id: str = "volc.service_type.10050",
                 api_url: str = "wss://openspeech.bytedance.com/api/v3/sami/podcasttts",
                 debug: bool = False):
        """
        初始化 PodcastTTS 客户端
        
        Args:
            appid: 应用ID
            appkey: 应用密钥
            access_token: 访问令牌
            resource_id: 资源ID，默认使用播客TTS资源
            api_url: WebSocket API URL
            debug: 是否开启调试模式
        """
        self.appid = appid
        self.appkey = appkey
        self.access_token = access_token
        self.resource_id = resource_id
        self.api_url = api_url
        self.debug = debug
        
        # 配置日志
        self.logger = logging.getLogger("PodcastTTS")
        if debug:
            self.logger.setLevel(logging.DEBUG)
            handler = logging.StreamHandler()
            formatter = logging.Formatter('%(asctime)s - %(name)s - %(levelname)s - %(message)s')
            handler.setFormatter(formatter)
            self.logger.addHandler(handler)
    
    async def generate_audio(self,
                            text: str,
                            voice_type: str,
                            output_file: Union[str, BinaryIO],
                            speed: float = 1.0,
                            pitch: float = 1.0,
                            volume: float = 1.0,
                            format: str = "wav",
                            sample_rate: int = 24000,
                            **kwargs) -> Dict[str, Any]:
        """
        生成播客音频
        
        Args:
            text: 待合成文本
            voice_type: 语音类型
            output_file: 输出文件路径或文件对象
            speed: 语速，默认1.0
            pitch: 音调，默认1.0
            volume: 音量，默认1.0
            format: 音频格式，默认wav
            sample_rate: 采样率，默认24000
            **kwargs: 其他参数
            
        Returns:
            Dict: 包含合成结果信息的字典
        """
        try:
            # 准备参数
            tts_params = {
                "voice_type": voice_type,
                "speed": speed,
                "pitch": pitch,
                "volume": volume,
                "format": format,
                "sample_rate": sample_rate
            }
            tts_params.update(kwargs)
            
            # 构建WebSocket URL
            url = f"{self.api_url}?token={self.access_token}"
            
            # 准备请求头
            headers = {
                "X-Api-App-Id": self.appid,
                "X-Api-App-Key": self.appkey,
                "X-Api-Access-Key": self.access_token,
                "X-Api-Resource-Id": self.resource_id
            }
            
            if self.debug:
                self.logger.debug(f"WebSocket URL: {url}")
                self.logger.debug(f"Headers: {headers}")
                self.logger.debug(f"TTS Params: {tts_params}")
            
            # 连接WebSocket并处理消息
            result = await self._process_websocket_connection(
                url, headers, text, tts_params, output_file
            )
            
            return result
            
        except Exception as e:
            self.logger.error(f"生成音频失败: {str(e)}")
            raise
    
    async def _process_websocket_connection(self,
                                          url: str,
                                          headers: Dict[str, str],
                                          text: str,
                                          tts_params: Dict[str, Any],
                                          output_file: Union[str, BinaryIO]) -> Dict[str, Any]:
        """
        处理WebSocket连接和消息交换
        """
        start_time = time.time()
        audio_received = False
        audio_data = bytearray()
        
        try:
            # 使用正确的参数名
            connect_kwargs = {}
            if WEBSOCKETS_AVAILABLE:
                # 对于标准websockets库
                connect_kwargs['additional_headers'] = headers
            else:
                # 对于兼容类
                connect_kwargs['extra_headers'] = headers
            
            # 连接WebSocket
            retry_count = 0
            max_retries = 3
            while retry_count < max_retries:
                try:
                    if self.debug:
                        self.logger.debug(f"正在连接WebSocket... 尝试 {retry_count + 1}/{max_retries}")
                    
                    async with await connect(url, **connect_kwargs) as websocket:
                        if self.debug:
                            self.logger.debug("WebSocket连接成功")
                            try:
                                if hasattr(websocket, 'response_headers'):
                                    self.logger.debug(f"响应头: {websocket.response_headers}")
                            except Exception as e:
                                self.logger.debug(f"无法获取响应头: {e}")
                    
                        # 发送开始连接消息
                        await websocket.send(json.dumps(start_connection_msg(self.appid, self.access_token)))
                        
                        # 发送文本消息
                        text_message = text_msg(text, **tts_params)
                        await websocket.send(json.dumps(text_message))
                        
                        # 处理响应
                        while True:
                            try:
                                message = await self.receive_message(websocket)
                                if not message:
                                    break
                                
                                # 解析消息
                                try:
                                    data = json.loads(message)
                                except json.JSONDecodeError:
                                    # 可能是二进制消息
                                    if isinstance(message, bytes):
                                        audio_data.extend(message)
                                        audio_received = True
                                    continue
                                
                                # 处理不同类型的消息
                                if data.get("type") == MsgType.EVENT:
                                    event = data.get("event")
                                    if event == EventType.AUDIO:
                                        # 处理音频数据
                                        if "data" in data and isinstance(data["data"], str):
                                            audio_bytes = base64.b64decode(data["data"])
                                            audio_data.extend(audio_bytes)
                                            audio_received = True
                                    elif event == EventType.AUDIO_END:
                                        # 音频结束
                                        if self.debug:
                                            self.logger.debug("收到音频结束消息")
                                        break
                                    elif event == EventType.ERROR:
                                        # 错误处理
                                        error_msg = data.get("data", {}).get("error_msg", "未知错误")
                                        self.logger.error(f"收到错误消息: {error_msg}")
                                        raise Exception(f"API错误: {error_msg}")
                            except websockets.exceptions.ConnectionClosed:
                                if self.debug:
                                    self.logger.debug("WebSocket连接已关闭")
                                break
                            except Exception as e:
                                self.logger.error(f"接收消息时出错: {str(e)}")
                                if isinstance(e, (asyncio.TimeoutError, KeyboardInterrupt)):
                                    raise
                                continue
                        
                        # 发送结束会话消息
                        try:
                            await websocket.send(json.dumps(finish_session_msg()))
                        except:
                            pass
                        
                        break  # 成功连接并处理，退出重试循环
                    
                except Exception as e:
                    retry_count += 1
                    if retry_count >= max_retries:
                        self.logger.error(f"WebSocket连接失败，已达到最大重试次数: {str(e)}")
                        raise
                    if self.debug:
                        self.logger.warning(f"连接失败，{retry_count}秒后重试: {str(e)}")
                    await asyncio.sleep(retry_count)  # 指数退避
            
            # 写入音频数据
            if audio_received:
                if isinstance(output_file, str):
                    # 确保目录存在
                    os.makedirs(os.path.dirname(os.path.abspath(output_file)), exist_ok=True)
                    with open(output_file, 'wb') as f:
                        f.write(audio_data)
                else:
                    output_file.write(audio_data)
                
                if self.debug:
                    self.logger.debug(f"音频已保存，大小: {len(audio_data)}字节")
            
            # 返回结果
            processing_time = time.time() - start_time
            return {
                "success": audio_received,
                "audio_size": len(audio_data),
                "processing_time": processing_time,
                "sample_rate": tts_params.get("sample_rate", 24000),
                "format": tts_params.get("format", "wav")
            }
            
        except Exception as e:
            self.logger.error(f"处理WebSocket连接时出错: {str(e)}")
            raise
    
    async def receive_message(self, websocket, timeout=30):
        """
        接收消息，添加超时和错误处理
        """
        try:
            message = await asyncio.wait_for(websocket.receive(), timeout=timeout)
            # 处理不同类型的消息
            if isinstance(message, str):
                return message
            elif isinstance(message, bytes):
                return message
            # 对于websockets库的Message对象
            elif hasattr(message, 'data'):
                return message.data
            else:
                return str(message)
        except asyncio.TimeoutError:
            self.logger.warning("接收消息超时")
            raise
        except Exception as e:
            self.logger.error(f"接收消息时发生异常: {str(e)}")
            raise

def main():
    """
    示例用法
    """
    # 设置日志
    logging.basicConfig(level=logging.INFO)
    
    # 配置参数
    appid = "your_appid"  # 替换为你的appid
    appkey = "your_appkey"  # 替换为你的appkey
    access_token = "your_access_token"  # 替换为你的access_token
    
    # 创建客户端
    client = PodcastTTS(
        appid=appid,
        appkey=appkey,
        access_token=access_token,
        debug=True
    )
    
    # 待合成文本
    text = "这是一段测试文本，用于演示火山引擎播客TTS服务的功能。"
    
    # 语音参数
    voice_type = "BV001_streaming"  # 替换为可用的语音类型
    output_file = "output_podcast.wav"
    
    # 执行合成
    try:
        # 运行异步任务
        import asyncio
        result = asyncio.run(client.generate_audio(
            text=text,
            voice_type=voice_type,
            output_file=output_file,
            speed=1.0,
            pitch=1.0,
            volume=1.0,
            format="wav",
            sample_rate=24000
        ))
        
        print(f"合成成功！")
        print(f"音频大小: {result['audio_size']} 字节")
        print(f"处理时间: {result['processing_time']:.2f} 秒")
        print(f"输出文件: {output_file}")
        
    except Exception as e:
        print(f"合成失败: {str(e)}")

if __name__ == "__main__":
    main()