import asyncio
import json
import logging
import uuid
from typing import Optional

import websockets

# 复用官方示例的协议实现
try:
    from volcengine_bidirection_demo.protocols.protocols import (
        EventType,
        MsgType,
        start_connection,
        start_session,
        task_request,
        finish_session,
        finish_connection,
        wait_for_event,
        receive_message,
    )
except Exception as e:
    raise ImportError(f"无法导入官方协议模块: {e}")


logger = logging.getLogger(__name__)


def _get_resource_id(voice: str) -> str:
    """对齐官方资源ID映射规则。"""
    if voice and voice.startswith("S_"):
        return "volc.megatts.default"
    return "volc.service_type.10048"


async def synthesize_bidirection(
    text: str,
    voice_type: str,
    encoding: str = "wav",
    appid: Optional[str] = None,
    access_token: Optional[str] = None,
    resource_id: Optional[str] = None,
    endpoint: str = "wss://openspeech.bytedance.com/api/v3/tts/bidirection",
) -> Optional[bytes]:
    """
    使用官方双向WebSocket接口进行语音合成，返回拼接好的音频字节。

    参数与官方示例保持一致，编码默认使用 wav，方便后续合并。
    """
    if not appid or not access_token:
        raise ValueError("缺少 appid 或 access_token")

    # 构建认证头
    headers = {
        "X-Api-App-Key": str(appid),
        "X-Api-Access-Key": str(access_token),
        "X-Api-Resource-Id": str(resource_id or _get_resource_id(voice_type)),
        "X-Api-Connect-Id": str(uuid.uuid4()),
    }

    # 建立WebSocket连接
    websocket = await websockets.connect(
        endpoint, additional_headers=headers, max_size=10 * 1024 * 1024
    )
    logger.info(
        f"已连接到WebSocket服务器, Logid: {websocket.response.headers.get('x-tt-logid')}"
    )

    audio_buffer = bytearray()
    try:
        # 启动连接
        await start_connection(websocket)
        await wait_for_event(
            websocket, MsgType.FullServerResponse, EventType.ConnectionStarted
        )

        # 将文本按句号拆分为多个会话，以与官方示例相近
        sentences = [s for s in text.split("。") if s]

        for sentence in sentences:
            base_request = {
                "user": {"uid": str(uuid.uuid4())},
                "namespace": "BidirectionalTTS",
                "req_params": {
                    "speaker": voice_type,
                    "audio_params": {
                        "format": encoding,
                        "sample_rate": 24000,
                        "enable_timestamp": True,
                    },
                    "additions": json.dumps({"disable_markdown_filter": False}),
                },
            }

            # 启动会话
            start_session_request = dict(base_request)
            start_session_request["event"] = EventType.StartSession
            session_id = str(uuid.uuid4())
            await start_session(
                websocket, json.dumps(start_session_request).encode(), session_id
            )
            await wait_for_event(
                websocket, MsgType.FullServerResponse, EventType.SessionStarted
            )

            # 后台逐字符发送
            async def send_chars():
                for ch in sentence:
                    synthesis_request = dict(base_request)
                    synthesis_request["event"] = EventType.TaskRequest
                    synthesis_request["req_params"]["text"] = ch
                    await task_request(
                        websocket, json.dumps(synthesis_request).encode(), session_id
                    )
                    await asyncio.sleep(0.005)
                await finish_session(websocket, session_id)

            send_task = asyncio.create_task(send_chars())

            # 接收音频数据
            while True:
                msg = await receive_message(websocket)
                if msg.type == MsgType.FullServerResponse:
                    if msg.event == EventType.SessionFinished:
                        break
                elif msg.type == MsgType.AudioOnlyServer:
                    audio_buffer.extend(msg.payload)
                else:
                    raise RuntimeError(f"TTS转换失败: {msg}")

            await send_task

        if not audio_buffer:
            logger.warning("双向TTS未接收到任何音频数据")
            return None

        return bytes(audio_buffer)

    finally:
        # 结束连接
        try:
            await finish_connection(websocket)
            await wait_for_event(
                websocket, MsgType.FullServerResponse, EventType.ConnectionFinished
            )
        except Exception:
            pass
        try:
            await websocket.close()
        except Exception:
            pass