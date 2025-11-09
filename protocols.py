import asyncio
import json
import logging

logger = logging.getLogger(__name__)


class EventType:
    ConnectionStarted = 50
    SessionStarted = 150
    SessionFinished = 200
    ConnectionFinished = 1000
    StartConnection = 1
    StartSession = 100
    TaskRequest = 101
    FinishSession = 102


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
    """按官方说明发送 JSON 事件 StartConnection"""
    try:
        msg = {"event": EventType.StartConnection}
        await websocket.send(json.dumps(msg))
    except Exception as e:
        logger.debug(f"start_connection 发送失败: {e}")


async def finish_connection(websocket):
    """按官方说明发送 JSON 事件 ConnectionFinished"""
    try:
        msg = {"event": EventType.ConnectionFinished}
        await websocket.send(json.dumps(msg))
    except Exception as e:
        logger.debug(f"finish_connection 发送失败: {e}")


async def start_session(websocket, payload: bytes, session_id: str):
    # 官方示例直接发送 JSON 编码的请求体即可
    await websocket.send(payload)


async def task_request(websocket, payload: bytes, session_id: str):
    await websocket.send(payload)


async def finish_session(websocket, session_id: str):
    msg = {"event": EventType.FinishSession, "session_id": session_id}
    await websocket.send(json.dumps(msg).encode())


async def receive_message(websocket):
    """从服务器接收一条消息并分类。
    - 二进制数据视为音频块（AudioOnlyServer）
    - 文本数据尝试解析为JSON并从中提取event字段
    """
    msg = await websocket.recv()
    if isinstance(msg, (bytes, bytearray)):
        return Message(MsgType.AudioOnlyServer, None, msg)
    try:
        obj = json.loads(msg)
        event = obj.get("event")
        return Message(MsgType.FullServerResponse, event, msg.encode())
    except Exception:
        # 无法解析为JSON，作为错误或二进制处理
        try:
            b = msg.encode()
        except Exception:
            b = b""
        return Message(MsgType.Error, None, b)


async def wait_for_event(websocket, msg_type: int, event_type: int, timeout: float = 30.0):
    """等待直到接收到指定类型与事件的消息。"""
    deadline = asyncio.get_event_loop().time() + timeout
    while True:
        if asyncio.get_event_loop().time() > deadline:
            raise TimeoutError(f"等待事件超时: type={msg_type}, event={event_type}")
        m = await receive_message(websocket)
        if m.type == msg_type and m.event == event_type:
            return m