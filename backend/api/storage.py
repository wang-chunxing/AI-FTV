import os
import logging
from typing import Optional, IO

logger = logging.getLogger(__name__)

_minio_client = None
try:
    from minio import Minio
    MINIO_AVAILABLE = True
except Exception:
    MINIO_AVAILABLE = False

def _get_minio_client() -> Optional["Minio"]:
    global _minio_client
    if _minio_client is not None:
        return _minio_client
    if not MINIO_AVAILABLE:
        logger.warning("MinIO 客户端未安装，跳过上传")
        return None
    endpoint = os.getenv("MINIO_ENDPOINT")
    access_key = os.getenv("MINIO_ACCESS_KEY")
    secret_key = os.getenv("MINIO_SECRET_KEY")
    secure = os.getenv("MINIO_SECURE", "true").lower() == "true"
    if not endpoint or not access_key or not secret_key:
        logger.warning("MinIO 环境变量未配置完整，跳过上传")
        return None
    _minio_client = Minio(endpoint, access_key=access_key, secret_key=secret_key, secure=secure)
    return _minio_client

def upload_audio_to_minio(local_path: str, object_name: str) -> Optional[str]:
    """上传音频到 MinIO 并返回可访问的 URL。需要配置环境变量：
    - MINIO_ENDPOINT, MINIO_ACCESS_KEY, MINIO_SECRET_KEY, MINIO_BUCKET, MINIO_SECURE
    - MINIO_PUBLIC_BASE_URL（可选，用于拼接外部访问URL）
    """
    try:
        client = _get_minio_client()
        if client is None:
            return None
        bucket = os.getenv("MINIO_BUCKET", "aiftv")
        # 确保桶存在
        try:
            found = client.bucket_exists(bucket)
            if not found:
                client.make_bucket(bucket)
        except Exception as e:
            logger.info(f"确保桶存在失败: {e}")
        content_type = "audio/mpeg"
        ext = os.path.splitext(object_name)[1].lower()
        if ext == ".wav":
            content_type = "audio/wav"
        elif ext == ".ogg":
            content_type = "audio/ogg"
        client.fput_object(bucket, object_name, local_path, content_type=content_type)
        public_base = os.getenv("MINIO_PUBLIC_BASE_URL")
        if public_base:
            # 拼接公开URL
            if public_base.endswith('/'):
                public_base = public_base[:-1]
            return f"{public_base}/{bucket}/{object_name}"
        # 无公开基址时返回预签名URL（有效期默认1天）
        try:
            url = client.get_presigned_url("GET", bucket, object_name)
            return url
        except Exception:
            return None
    except Exception as e:
        logger.warning(f"上传MinIO失败: {e}")
        return None

def upload_stream_to_minio(file_obj: IO[bytes], object_name: str, content_type: Optional[str] = None) -> Optional[str]:
    """以流的形式上传到 MinIO 并返回可访问的 URL。
    - file_obj: 一个二进制文件对象（如 Flask 的 FileStorage.stream）
    - object_name: MinIO 对象键
    - content_type: 可选的内容类型（不传则根据扩展名简单推断）
    环境变量要求同 upload_audio_to_minio。
    """
    try:
        client = _get_minio_client()
        if client is None:
            return None
        bucket = os.getenv("MINIO_BUCKET", "aiftv")
        # 确保桶存在
        try:
            found = client.bucket_exists(bucket)
            if not found:
                client.make_bucket(bucket)
        except Exception as e:
            logger.info(f"确保桶存在失败: {e}")

        # 计算长度：将流读入内存（适用于中小文件上传场景）
        # 若后续需要支持超大文件，可改为分块上传或落地临时文件再 fput
        import io
        data = file_obj.read()
        length = len(data)
        bio = io.BytesIO(data)

        # 内容类型推断
        if not content_type:
            content_type = "application/octet-stream"
            ext = os.path.splitext(object_name)[1].lower()
            if ext == ".mp3":
                content_type = "audio/mpeg"
            elif ext == ".wav":
                content_type = "audio/wav"
            elif ext in (".txt", ".md"):
                content_type = "text/plain"

        client.put_object(bucket, object_name, bio, length, content_type=content_type)

        public_base = os.getenv("MINIO_PUBLIC_BASE_URL")
        if public_base:
            if public_base.endswith('/'):
                public_base = public_base[:-1]
            return f"{public_base}/{bucket}/{object_name}"
        try:
            url = client.get_presigned_url("GET", bucket, object_name)
            return url
        except Exception:
            return None
    except Exception as e:
        logger.warning(f"流式上传MinIO失败: {e}")
        return None