# -*- coding: utf-8 -*-
import argparse
import asyncio
import json
import logging
import os
import sys
import time
import uuid

# 依赖安装提示
print("请注意：运行此代码需要安装以下依赖：")
print("pip install websockets  # 推荐的WebSocket库")
print("或")
print("pip install websocket-client  # 备选WebSocket库")

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger("PodcastTTS")

# 尝试导入websockets，如果失败则提供备选实现
try:
    import websockets
except ImportError:
    logger.warning("未找到websockets模块，尝试使用websocket-client作为备选")
    # 使用websocket-client作为备选
    try:
        import websocket
        import threading
        import queue
        
        # 为websocket-client实现简单的异步兼容层
        class WebsocketCompat:
            def __init__(self, url, additional_headers=None, extra_headers=None):
                # 支持两种参数名称，兼容不同库的接口
                self.url = url
                self.headers = additional_headers or extra_headers or {}
                self.ws = None
                self.message_queue = queue.Queue()
                self.response = type('obj', (object,), {'headers': {}})
                self.connected = False
                
            async def __aenter__(self):
                await self.connect()
                return self
                
            async def __aexit__(self, exc_type, exc_val, exc_tb):
                await self.close()
                
            async def connect(self):
                try:
                    self.ws = websocket.WebSocketApp(
                        self.url,
                        header=[f"{k}: {v}" for k, v in self.headers.items()],
                        on_message=self._on_message,
                        on_error=self._on_error,
                        on_close=self._on_close,
                        on_open=self._on_open
                    )
                    
                    # 在单独线程中运行
                    self.run_thread = threading.Thread(target=self.ws.run_forever)
                    self.run_thread.daemon = True
                    self.run_thread.start()
                    
                    # 等待连接建立，最多等待3秒
                    for _ in range(30):
                        if self.connected:
                            break
                        await asyncio.sleep(0.1)
                    
                    if not self.connected:
                        logger.error("WebSocket连接超时")
                        raise ConnectionError("WebSocket连接超时")
                    
                    return self
                except Exception as e:
                    logger.error(f"建立WebSocket连接失败: {e}")
                    raise
                
            def _on_open(self, ws):
                self.connected = True
                logger.info("WebSocket连接已打开")
                
            def _on_message(self, ws, message):
                self.message_queue.put(message)
                
            def _on_error(self, ws, error):
                logger.error(f"WebSocket错误: {error}")
                
            def _on_close(self, ws, close_status_code, close_msg):
                self.connected = False
                logger.info(f"WebSocket连接关闭: {close_status_code} - {close_msg}")
                
            async def send(self, message):
                if self.ws and self.connected:
                    try:
                        if isinstance(message, bytearray):
                            message = bytes(message)
                        self.ws.send(message, websocket.ABNF.OPCODE_BINARY)
                    except Exception as e:
                        logger.error(f"发送消息失败: {e}")
                        raise
                else:
                    raise ConnectionError("WebSocket连接未建立")
                    
            async def receive(self):
                for _ in range(300):  # 最多等待30秒
                    try:
                        return self.message_queue.get(timeout=0.1)
                    except queue.Empty:
                        if not self.connected:
                            raise ConnectionError("WebSocket连接已关闭")
                        await asyncio.sleep(0.01)
                        continue
                raise TimeoutError("接收消息超时")
                        
            async def close(self):
                if self.ws and self.connected:
                    self.ws.close()
                    if hasattr(self, 'run_thread'):
                        self.run_thread.join(timeout=2)
                    self.connected = False
        
        # 替换websockets.connect函数
        websockets = type('obj', (object,), {})
        websockets.connect = WebsocketCompat
    except ImportError:
        logger.error("请至少安装一个WebSocket库: websockets 或 websocket-client")
        # 创建一个最小化的模拟实现，以便代码可以运行但会提示错误
        class DummyMessage:
            def __init__(self, type_, event, payload):
                self.type = type_
                self.event = event
                self.payload = payload
        
        async def dummy_receive_message(*args):
            return DummyMessage(2, 0, b"未安装WebSocket库")
        
        # 替换receive_message函数
        import types
        sys.modules[__name__].receive_message = types.FunctionType(
            dummy_receive_message.__code__, 
            globals()
        )

# 定义protocols模块中的必要常量和函数
class EventType:
    ConnectionStarted = 50
    SessionStarted = 150
    SessionFinished = 200
    ConnectionFinished = 1000
    PodcastRoundStart = 10001
    PodcastRoundResponse = 10002
    PodcastRoundEnd = 10003
    PodcastEnd = 10004
    StartConnection = 1
    StartSession = 100
    FinishSession = 102
    FinishConnection = 2


class MsgType:
    FullServerResponse = 0
    AudioOnlyServer = 1
    Error = 2
    Binary = 3


class Message:
    def __init__(self, type_, event, payload):
        self.type = type_
        self.event = event
        self.payload = payload


async def start_connection(websocket):
    """构建并发送启动连接消息"""
    try:
        message = bytearray([0x01])  # 消息类型: 启动连接
        await websocket.send(message)
        logger.debug("已发送启动连接消息")
    except Exception as e:
        logger.error(f"发送启动连接消息失败: {e}")
        raise


async def finish_connection(websocket):
    """构建并发送结束连接消息"""
    try:
        message = bytearray([0x02])  # 消息类型: 结束连接
        await websocket.send(message)
        logger.debug("已发送结束连接消息")
    except Exception as e:
        logger.error(f"发送结束连接消息失败: {e}")
        raise


async def start_session(websocket, payload, session_id):
    """构建并发送开始会话消息"""
    try:
        message = bytearray([0x03])  # 消息类型: 开始会话
        # 添加会话ID长度和内容
        session_id_bytes = session_id.encode('utf-8')
        message.extend(len(session_id_bytes).to_bytes(4, byteorder='big'))
        message.extend(session_id_bytes)
        # 添加payload长度和内容
        message.extend(len(payload).to_bytes(4, byteorder='big'))
        message.extend(payload)
        await websocket.send(message)
        logger.debug(f"已发送开始会话消息，会话ID: {session_id}")
    except Exception as e:
        logger.error(f"发送开始会话消息失败: {e}")
        raise


async def finish_session(websocket, session_id):
    """构建并发送结束会话消息"""
    try:
        message = bytearray([0x04])  # 消息类型: 结束会话
        # 添加会话ID长度和内容
        session_id_bytes = session_id.encode('utf-8')
        message.extend(len(session_id_bytes).to_bytes(4, byteorder='big'))
        message.extend(session_id_bytes)
        await websocket.send(message)
        logger.debug(f"已发送结束会话消息，会话ID: {session_id}")
    except Exception as e:
        logger.error(f"发送结束会话消息失败: {e}")
        raise


async def receive_message(websocket):
    """接收并解析消息"""
    try:
        data = await websocket.receive()
        # 确保数据是字节类型
        if isinstance(data, str):
            data = data.encode('utf-8')
        elif isinstance(data, bytes):
            # 已经是字节类型，无需转换
            pass
        else:
            # 转换其他类型为字符串再编码
            data = str(data).encode('utf-8')
        
        # 简单的消息解析逻辑
        if len(data) > 2:
            try:
                msg_type = data[0]
                event = int.from_bytes(data[1:3], byteorder='big')
                payload = data[3:]
                logger.debug(f"接收到消息 - 类型: {msg_type}, 事件: {event}, 长度: {len(payload)}")
                return Message(msg_type, event, payload)
            except Exception as e:
                logger.warning(f"解析消息格式错误: {e}，返回原始数据")
                # 返回原始数据作为payload
                return Message(MsgType.Binary, 0, data)
        else:
            logger.debug(f"接收到短消息，长度: {len(data)}")
            # 默认返回
            return Message(MsgType.Binary, 0, data)
    except asyncio.TimeoutError:
        logger.error("接收消息超时")
        raise
    except Exception as e:
        logger.error(f"接收消息时出错: {e}")
        # 返回错误消息对象
        return Message(MsgType.Error, 0, str(e).encode('utf-8'))


async def wait_for_event(websocket, msg_type, event_type, timeout=30):
    """等待特定事件，支持超时"""
    start_time = time.time()
    while time.time() - start_time < timeout:
        msg = await receive_message(websocket)
        if msg.type == MsgType.Error:
            error_msg = msg.payload.decode('utf-8', errors='ignore')
            logger.error(f"收到错误消息: {error_msg}")
            raise RuntimeError(f"WebSocket错误: {error_msg}")
        
        if msg.type == msg_type and msg.event == event_type:
            logger.debug(f"找到目标事件 - 类型: {msg_type}, 事件: {event_type}")
            return msg
        
        logger.debug(f"跳过非目标事件 - 类型: {msg.type}, 事件: {msg.event}")
        await asyncio.sleep(0.1)  # 避免CPU占用过高
    
    raise TimeoutError(f"等待事件超时 - 类型: {msg_type}, 事件: {event_type}")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("PodcastTTS")

ENDPOINT = "wss://openspeech.bytedance.com/api/v3/sami/podcasttts"


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--appid", required=True, default="", help="APP ID")
    parser.add_argument("--access_token", required=True, default="", help="Access Key")
    parser.add_argument("--text", default="", help="Input text Use when action in [0]")
    parser.add_argument("--input_url", default="", help="Web url or file url Use when action in [0]")
    parser.add_argument("--prompt_text", default="", help="Input Prompt Text must not empty when action in [4]")
    parser.add_argument("--nlp_texts", default="", help="Input NLP Texts must not empty when action in [3]")
    parser.add_argument("--resource_id", default="volc.service_type.10050", help="Audio Resource ID")
    parser.add_argument("--encoding", default="mp3", choices=["mp3", "wav"], help="Audio format")
    parser.add_argument("--input_id", default="test_podcast", help="Unique input identifier")
    parser.add_argument("--speaker_info", default="{\"random_order\":false}", help="Podcast Speaker Info")
    parser.add_argument("--use_head_music", default=True, action="store_true", help="Enable head music")
    parser.add_argument("--use_tail_music", action="store_true", help="Enable tail music")
    parser.add_argument("--only_nlp_text", default=False, action="store_true",
                        help="Enable only podcast text when action in [0, 4]")
    parser.add_argument("--return_audio_url", default=False, action="store_true",
                        help="Enable return audio url that can download")
    parser.add_argument("--action", default=0, type=int, choices=[0, 3, 4], help="different podcast type")
    parser.add_argument("--endpoint", default=ENDPOINT, help="WebSocket endpoint URL")
    parser.add_argument("--skip_round_audio_save", default=False, action="store_true", help="skip round audio save")

    args = parser.parse_args()

    if args.appid == "" or args.access_token == "":
        logger.error("APP ID or Access Key or Text is required")
        return
    headers = {
        "X-Api-App-Id": args.appid,
        "X-Api-App-Key": "aGjiRDfUWi",
        "X-Api-Access-Key": args.access_token,
        "X-Api-Resource-Id": args.resource_id,
        "X-Api-Connect-Id": str(uuid.uuid4()),
    }

    is_podcast_round_end = True  # 标志当前轮是否结束
    audio_received = False  # 标志是否收到音频数据
    last_round_id = -1  # 上一轮的轮次ID
    task_id = ""  # 任务ID
    websocket = None  # websocket连接
    retry_num = 5  # 重试次数
    podcast_audio = bytearray()  # 整个播客的音频数据
    audio = bytearray()  # 当前轮的音频数据
    voice = ""  # 当前轮的说话人
    current_round = 0  # 当前轮次ID
    podcast_texts = []  # 整个播客的文本数据
    try:
        while retry_num > 0:
            # 建立WebSocket连接	client<----------->server
            try:
                # 检查是否是我们的兼容类
                is_compat_class = hasattr(websockets.connect, '__name__') and websockets.connect.__name__ == 'WebsocketCompat'
                logger.info(f"使用{'兼容类' if is_compat_class else '标准库'}建立WebSocket连接")
                
                if is_compat_class:
                    # 使用兼容类
                    websocket = await websockets.connect(ENDPOINT, additional_headers=headers)
                else:
                    # 使用标准websockets库
                    websocket = await websockets.connect(
                        ENDPOINT,
                        extra_headers=headers
                    )
                logger.info("WebSocket连接已建立")
            except Exception as e:
                logger.error(f"WebSocket连接失败: {e}")
                retry_num -= 1
                await asyncio.sleep(2)
                continue
            # 打印 header（如果可用）
            try:
                if hasattr(websocket, 'response') and hasattr(websocket.response, 'headers'):
                    logger.info("响应头: %s", websocket.response.headers)
                else:
                    logger.info("WebSocket连接已建立，但无法访问响应头")
            except Exception as e:
                logger.warning(f"获取响应头时出错: {e}")
                
            # 准备请求参数
            req_params = {
                "input_id": args.input_id,
                "input_text": args.text,
                "nlp_texts": json.loads(args.nlp_texts) if args.nlp_texts else None,
                "prompt_text": args.prompt_text,
                "action": args.action,
                "use_head_music": args.use_head_music,
                "use_tail_music": args.use_tail_music,
                "input_info": {
                    "input_url": args.input_url,
                    "return_audio_url": args.return_audio_url,
                    "only_nlp_text": args.only_nlp_text,
                },
                "speaker_info": json.loads(args.speaker_info) if args.speaker_info else None,
                "audio_config": {
                    "format": args.encoding,
                    "sample_rate": 24000,
                    "speech_rate": 0
                }
            }
            if not is_podcast_round_end:
                req_params["retry_info"] = {
                    "retry_task_id": task_id,
                    "last_finished_round_id": last_round_id
                }
            try:
                # Start connection [event=1] -----------> server
                await start_connection(websocket)
                logger.info("已发送连接启动消息")
                
                # Connection started [event=50] <---------- server
                await wait_for_event(
                    websocket,
                    MsgType.FullServerResponse,
                    EventType.ConnectionStarted,
                    timeout=10
                )
                logger.info("连接已确认")
            except Exception as e:
                logger.error(f"建立连接时出错: {e}")
                retry_num -= 1
                if websocket:
                    try:
                        await websocket.close()
                    except:
                        pass
                logger.info(f"剩余重试次数: {retry_num}")
                await asyncio.sleep(2)
                continue
            # 创建会话
            session_id = str(uuid.uuid4())
            if not task_id:
                task_id = session_id
            logger.info(f"创建会话 - ID: {session_id}, 任务ID: {task_id}")
            
            try:
                # Start session [event=100] -----------> server
                await start_session(
                    websocket,
                    json.dumps(req_params).encode(),
                    session_id
                )
                
                # Session started [event=150] <---------- server
                await wait_for_event(
                    websocket,
                    MsgType.FullServerResponse,
                    EventType.SessionStarted,
                    timeout=10
                )
                logger.info("会话已启动")
                
                # Finish session [event=102] -----------> server
                await finish_session(websocket, session_id)
                logger.info("已发送结束会话消息")
            except Exception as e:
                logger.error(f"会话管理出错: {e}")
                retry_num -= 1
                if websocket:
                    try:
                        await websocket.close()
                    except:
                        pass
                await asyncio.sleep(2)
                continue
            while True:
                # 接收响应内容
                msg = await receive_message(websocket)
                # 音频数据块
                if msg.type == MsgType.AudioOnlyServer and msg.event == EventType.PodcastRoundResponse:
                    if not audio_received:
                        audio_received = True
                    audio.extend(msg.payload)
                    logger.info(f"接收到音频数据: {len(msg.payload)}字节, 当前累计: {len(audio)}字节")
                # 错误信息
                elif msg.type == MsgType.Error:
                    error_msg = msg.payload.decode('utf-8', errors='ignore')
                    logger.error(f"服务器错误: {error_msg}")
                    raise RuntimeError(f"服务器错误: {error_msg}")
                elif msg.type == MsgType.FullServerResponse:
                    # 解析JSON响应
                    try:
                        payload_str = msg.payload.decode('utf-8', errors='ignore')
                        data = json.loads(payload_str)
                    except Exception as e:
                        logger.error(f"解析响应JSON失败: {e}")
                        logger.debug(f"原始响应数据: {msg.payload[:100]}...")
                        continue
                    
                    # 播客 round 开始
                    if msg.event == EventType.PodcastRoundStart:
                        # 保存必要的文本信息
                        if data.get("text"):
                            filtered_payload = {"text": data.get("text"), "speaker": data.get("speaker")}
                            podcast_texts.append(filtered_payload)
                        voice = data.get("speaker", "unknown")
                        current_round = data.get("round_id", 0)
                        if current_round == -1:
                            voice = "head_music"
                        if current_round == 9999:
                            voice = "tail_music"
                        is_podcast_round_end = False
                        logger.info(f"新的轮次开始 - 轮次ID: {current_round}, 说话人: {voice}")
                    
                    # 播客 round 结束
                    elif msg.event == EventType.PodcastRoundEnd:
                        logger.info(f"轮次结束 - 数据: {data}")
                        # 检查是否有错误
                        if data.get("is_error", False):
                            error_reason = data.get("error_msg", "未知错误")
                            logger.error(f"轮次处理出错: {error_reason}")
                            break
                        
                        is_podcast_round_end = True
                        last_round_id = current_round
                        
                        if audio:
                            # 创建输出文件夹
                            os.makedirs("output", exist_ok=True)
                            filename = f'output/{voice}_{current_round}.{args.encoding}'
                            
                            try:
                                if not args.skip_round_audio_save:
                                    with open(filename, "wb") as f:
                                        f.write(audio)
                                    logger.info(f"已保存轮次音频: {filename}")
                                
                                podcast_audio.extend(audio)
                                logger.info(f"已添加到最终音频，累计大小: {len(podcast_audio)}字节")
                                audio.clear()
                            except Exception as e:
                                logger.error(f"保存音频文件失败: {e}")
                    
                    # 播客结束
                    elif msg.event == EventType.PodcastEnd:
                        logger.info(f"播客生成完成 - 数据: {data}")
                # 会话结束
                elif msg.event == EventType.SessionFinished:
                    logger.info("会话已完成")
                    break
                    
                # 其他事件
                else:
                    logger.debug(f"收到未知事件 - 类型: {msg.type}, 事件: {msg.event}")
            
            # 检查是否收到音频数据
            if not audio_received and not args.only_nlp_text:
                logger.error("未收到任何音频数据")
                raise RuntimeError("未收到任何音频数据")
            
            # 保持连接，方便下次请求
            try:
                await finish_connection(websocket)
                await wait_for_event(
                    websocket,
                    MsgType.FullServerResponse,
                    EventType.ConnectionFinished,
                    timeout=5
                )
                logger.info("连接已正常关闭")
            except Exception as e:
                logger.warning(f"关闭连接时出错: {e}")
                if websocket:
                    try:
                        await websocket.close()
                    except:
                        pass
            # 播客结束, 保存最终音频文件
            if is_podcast_round_end:
                # 创建输出文件夹
                os.makedirs("output", exist_ok=True)
                
                # 保存最终音频
                if podcast_audio:
                    filename = f'output/podcast_final_{int(time.time())}.{args.encoding}'
                    try:
                        with open(filename, "wb") as f:
                            f.write(podcast_audio)
                        logger.info(f"最终音频已保存: {filename}, 大小: {len(podcast_audio)}字节")
                    except Exception as e:
                        logger.error(f"保存最终音频失败: {e}")
                
                # 保存文本内容（如果需要）
                if args.only_nlp_text and podcast_texts:
                    filename = f'output/podcast_texts_{int(time.time())}.json'
                    try:
                        with open(filename, "w", encoding='utf-8') as f:
                            json.dump(podcast_texts, f, ensure_ascii=False, indent=4)
                        logger.info(f"最终文本已保存: {filename}")
                    except Exception as e:
                        logger.error(f"保存文本内容失败: {e}")
                
                logger.info("播客生成任务已成功完成")
                break
            else:
                logger.error(f"播客未完成，将从轮次 {last_round_id} 恢复")
                retry_num -= 1
                logger.info(f"剩余重试次数: {retry_num}")
                await asyncio.sleep(2)
                if websocket:
                    try:
                        await websocket.close()
                    except:
                        pass
    finally:
        # 确保关闭WebSocket连接
        if websocket:
            try:
                await websocket.close()
                logger.info("WebSocket连接已关闭")
            except Exception as e:
                logger.error(f"关闭WebSocket连接时出错: {e}")
        
        # 如果最终还是失败了，记录错误信息
        if not is_podcast_round_end and retry_num <= 0:
            logger.error("播客生成失败，已达到最大重试次数")


if __name__ == "__main__":
    try:
        # 确保output目录存在
        os.makedirs("output", exist_ok=True)
        
        # 运行主程序
        asyncio.run(main())
        logger.info("程序正常退出")
    except KeyboardInterrupt:
        logger.info("程序被用户中断")
    except Exception as e:
        logger.error(f"程序运行出错: {e}", exc_info=True)
        sys.exit(1)
    else:
        sys.exit(0)