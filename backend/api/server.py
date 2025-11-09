import os
import sys
import json
import uuid
import logging
import time
from datetime import datetime
from typing import Dict, Any, Optional
from pathlib import Path

# 在重构后，后端包位于 backend.core、backend.api
# 将项目根目录加入 sys.path，以便导入 `backend.*`
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from flask import Flask, request, jsonify, send_file, redirect, Response
from flask_cors import CORS
from flask_socketio import SocketIO, emit, join_room, leave_room
from werkzeug.utils import secure_filename

# 导入AI-FTV系统组件
from backend.core.main import AIFTVSystem
from backend.core.document_processor import DocumentProcessor
from backend.core.model_handler import ModelHandler
from backend.core.voice_synthesizer import VoiceSynthesizer
try:
    from backend.api.storage import upload_audio_to_minio, upload_stream_to_minio
except Exception:
    upload_audio_to_minio = None
    upload_stream_to_minio = None
try:
    from backend.api.models import init_db, upsert_task_record, get_task_record, delete_task_record
    DB_ENABLED = True
except Exception:
    DB_ENABLED = False

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# 创建Flask应用
app = Flask(__name__)
app.config['SECRET_KEY'] = 'your-secret-key-here'
app.config['UPLOAD_FOLDER'] = os.getenv('UPLOAD_FOLDER', 'uploads')
app.config['OUTPUT_FOLDER'] = os.getenv('OUTPUT_FOLDER', 'output')
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024  # 50MB

# 启用CORS（允许常见本地开发端口，包括当前前端端口3002）
ALLOWED_ORIGINS = [
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:3002',
    'http://localhost:3010',
    'http://localhost:3011',
    'http://localhost:5173'
]
CORS(
    app,
    resources={r"/api/*": {"origins": ALLOWED_ORIGINS}},
    supports_credentials=True,
    methods=['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allow_headers=['Content-Type', 'Authorization']
)

# 创建SocketIO实例
socketio = SocketIO(app, cors_allowed_origins="*", async_mode='threading')

# 确保必要的文件夹存在（作为临时缓存，最终将上传到MinIO并清理）
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs(app.config['OUTPUT_FOLDER'], exist_ok=True)

# 初始化AI-FTV系统
ai_system = AIFTVSystem()
# 初始化数据库（若模块存在）
if DB_ENABLED:
    try:
        init_db()
        logger.info("数据库初始化完成")
    except Exception as e:
        logger.warning(f"数据库初始化失败: {e}")

# 任务存储（生产环境应该使用数据库）
tasks = {}

# 启动时打印数据库与 MinIO 状态（提前定义，避免 __main__ 调用未定义）
def log_startup_status():
    try:
        db_url = os.getenv('DATABASE_URL')
        logger.info(f"DB_ENABLED={DB_ENABLED}, DATABASE_URL={'set' if db_url else 'not set'}")
        if DB_ENABLED and db_url:
            logger.info("数据库类型: PostgreSQL (由环境变量指定)")
        else:
            logger.info("数据库类型: SQLite (回退模式)")
    except Exception as e:
        logger.warning(f"打印数据库状态失败: {e}")

    try:
        from backend.api.storage import _get_minio_client
        client = _get_minio_client()
        if client:
            bucket = os.getenv('MINIO_BUCKET', 'aiftv')
            try:
                exists = client.bucket_exists(bucket)
            except Exception:
                exists = False
            endpoint = os.getenv('MINIO_ENDPOINT')
            logger.info(f"MinIO 连接正常: endpoint={endpoint}, bucket={bucket}, exists={exists}")
        else:
            logger.info("MinIO 未配置或客户端不可用，上传将使用本地临时文件")
    except Exception as e:
        logger.warning(f"打印 MinIO 状态失败: {e}")

class Task:
    def __init__(self, task_id: str, filename: str, original_filename: str):
        self.id = task_id
        self.filename = filename
        self.original_filename = original_filename
        self.file_path = None
        self.status = 'pending'
        self.progress = 0
        self.current_step = '等待处理'
        self.message = ''
        self.result = None
        self.error = None
        self.audio_url = None
        self.created_at = datetime.now()
        self.updated_at = datetime.now()
        self.started_at = None
        self.completed_at = None
        
    def to_dict(self):
        return {
            'id': self.id,
            'filename': self.filename,
            'original_filename': self.original_filename,
            'status': self.status,
            'progress': self.progress,
            'current_step': self.current_step,
            'message': self.message,
            'result': self.result,
            'error': self.error,
            'audio_url': self.audio_url,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'started_at': self.started_at.isoformat() if self.started_at else None,
            'completed_at': self.completed_at.isoformat() if self.completed_at else None
        }

def allowed_file(filename: str) -> bool:
    """检查文件类型是否允许"""
    allowed_extensions = {'.pdf', '.txt', '.docx', '.md'}
    return Path(filename).suffix.lower() in allowed_extensions

@app.route('/api/health', methods=['GET'])
def health_check():
    """健康检查接口"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'version': '1.0.0'
    })

@app.route('/api/upload', methods=['POST'])
def upload_file():
    """文件上传接口"""
    try:
        if 'file' not in request.files:
            return jsonify({'success': False, 'message': '没有上传文件'}), 400
        
        file = request.files['file']
        if file.filename == '':
            return jsonify({'success': False, 'message': '没有选择文件'}), 400
        
        if not allowed_file(file.filename):
            return jsonify({'success': False, 'message': '不支持的文件格式'}), 400
        
        # 生成任务ID和安全的文件名
        task_id = str(uuid.uuid4())
        filename = secure_filename(file.filename)

        # 直接流式上传到 MinIO（优先），若不可用则在本地保存临时文件
        file_path = None
        obj_name = f"uploads/{task_id}_{filename}"
        try:
            if upload_stream_to_minio:
                # 尝试直接流式上传到 MinIO
                url = upload_stream_to_minio(file.stream, obj_name)
                if url:
                    # 成功上传到对象存储，后续处理使用对象名
                    file_path = obj_name
                else:
                    # MinIO 未配置或上传失败，upload_stream_to_minio 可能已读取了文件流，需重置指针
                    try:
                        file.stream.seek(0)
                    except Exception:
                        pass
                    # MinIO 未配置或上传失败，回退到本地保存
                    temp_path = os.path.join(app.config['UPLOAD_FOLDER'], f"{task_id}_{filename}")
                    file.save(temp_path)
                    file_path = temp_path
            elif upload_audio_to_minio:
                # 退化为先保存再上传
                temp_path = os.path.join(app.config['UPLOAD_FOLDER'], f"{task_id}_{filename}")
                file.save(temp_path)
                url = upload_audio_to_minio(temp_path, obj_name)
                if url:
                    try:
                        os.remove(temp_path)
                    except Exception:
                        pass
                    file_path = obj_name
                else:
                    file_path = temp_path
            else:
                # 无 MinIO 支持时，保存到本地临时目录
                temp_path = os.path.join(app.config['UPLOAD_FOLDER'], f"{task_id}_{filename}")
                file.save(temp_path)
                file_path = temp_path
        except Exception as e:
            logger.warning(f"上传原始文档失败，回退到本地临时文件: {e}")
            temp_path = os.path.join(app.config['UPLOAD_FOLDER'], f"{task_id}_{filename}")
            try:
                # 发生异常时同样确保重置文件流指针
                try:
                    file.stream.seek(0)
                except Exception:
                    pass
                file.save(temp_path)
                file_path = temp_path
            except Exception:
                pass
        
        # 读取前端快速配置（仅对当前任务生效）
        # 前端可传主持人与嘉宾两种音色类型；为兼容保留 voiceType
        voice_type = request.form.get('voiceType')
        host_voice_type = request.form.get('hostVoiceType') or voice_type
        guest_voice_type = request.form.get('guestVoiceType') or voice_type
        prompt_template_id = request.form.get('promptTemplateId')
        custom_prompt = request.form.get('customPrompt')

        # 创建任务
        try:
            task = Task(task_id, filename, file.filename)
            task.file_path = file_path
            tasks[task_id] = task
            logger.info(f"任务创建成功: {task_id}")
        except Exception as e:
            logger.error(f"创建任务失败: {str(e)}")
            return jsonify({'success': False, 'error': '创建任务失败', 'message': str(e)}), 500

        # 持久化到数据库（若可用）
        if DB_ENABLED:
            try:
                upsert_task_record(task)
            except Exception as e:
                logger.warning(f"写入数据库失败: {e}")
        
        # 立即返回任务信息，异步处理
        try:
            socketio.start_background_task(
                process_document_async,
                task_id,
                file_path,
                file.filename,
                host_voice_type,
                prompt_template_id,
                custom_prompt,
                guest_voice_type
            )
            logger.info(f"异步处理任务启动成功: {task_id}")
        except Exception as e:
            logger.error(f"启动异步处理失败: {str(e)}")
            task.status = 'failed'
            task.message = '启动处理失败'
            return jsonify({'success': False, 'error': '启动处理失败', 'message': str(e)}), 500
        
        return jsonify({
            'success': True,
            'data': {
                'task': task.to_dict()
            },
            'message': '文件上传成功，开始处理'
        })
        
    except Exception as e:
        logger.error(f"文件上传失败: {str(e)}")
        return jsonify({
            'success': False,
            'message': f'文件上传失败: {str(e)}'
        }), 500

@app.route('/api/tasks', methods=['GET'])
def get_tasks():
    """获取所有任务列表"""
    try:
        task_list = [task.to_dict() for task in tasks.values()]
        # 若数据库可用，合并数据库中的任务（避免内存丢失导致列表为空）
        if DB_ENABLED:
            try:
                from api.models import list_task_records
                db_recs = list_task_records()
                # 将在内存中不存在的任务补充进来
                memory_ids = set([t['id'] for t in task_list])
                for rec in db_recs:
                    if rec['id'] not in memory_ids:
                        task_list.append(rec)
            except Exception as e:
                logger.warning(f"读取数据库任务失败: {e}")
        # 按创建时间倒序排列
        task_list.sort(key=lambda x: x.get('created_at') or '', reverse=True)
        
        return jsonify({
            'success': True,
            'data': {
                'tasks': task_list,
                'total': len(task_list)
            }
        })
        
    except Exception as e:
        logger.error(f"获取任务列表失败: {str(e)}")
        return jsonify({
            'success': False,
            'message': f'获取任务列表失败: {str(e)}'
        }), 500

@app.route('/api/tasks/<task_id>', methods=['GET'])
def get_task(task_id: str):
    """获取单个任务详情"""
    try:
        task = tasks.get(task_id)
        # 若内存中不存在，尝试从数据库回退重建任务
        if not task and DB_ENABLED:
            try:
                rec = get_task_record(task_id)
                if rec:
                    task = Task(task_id, rec.filename, rec.original_filename)
                    task.file_path = rec.file_path
                    task.status = rec.status
                    task.progress = rec.progress
                    task.current_step = rec.current_step
                    task.message = rec.message
                    task.error = rec.error
                    task.audio_url = rec.audio_url
                    # 将数据库中的 audio_file/script_path 写入 result 便于前端回退读取
                    task.result = {
                        'audio_file': rec.audio_file,
                        'script_file': getattr(rec, 'script_path', None)
                    }
                    # 不将重建对象写入全局内存，保持轻量读取以避免状态污染
            except Exception as e:
                logger.warning(f"读取数据库任务失败: {e}")
        if not task:
            return jsonify({
                'success': False,
                'message': '任务不存在'
            }), 404
        
        return jsonify({
            'success': True,
            'data': {
                'task': task.to_dict()
            }
        })
        
    except Exception as e:
        logger.error(f"获取任务详情失败: {str(e)}")
        return jsonify({
            'success': False,
            'message': f'获取任务详情失败: {str(e)}'
        }), 500

@app.route('/api/tasks/<task_id>/cancel', methods=['POST'])
def cancel_task(task_id: str):
    """取消任务"""
    try:
        task = tasks.get(task_id)
        if not task:
            logger.warning(f"尝试取消不存在的任务: {task_id}")
            return jsonify({
                'success': False,
                'message': '任务不存在'
            }), 404
        
        if task.status in ['completed', 'failed', 'cancelled']:
            logger.warning(f"尝试取消状态为 {task.status} 的任务: {task_id}")
            return jsonify({
                'success': False,
                'message': f'任务状态为{task.status}，无法取消'
            }), 400
        
        # 更新任务状态
        task.status = 'cancelled'
        task.message = '任务已取消'
        task.updated_at = datetime.now()
        
        logger.info(f"任务已取消: {task_id}")
        
        return jsonify({
            'success': True,
            'data': {
                'task': task.to_dict()
            },
            'message': '任务已取消'
        })
        
    except Exception as e:
        logger.error(f"取消任务失败: {task_id}, 错误: {str(e)}", exc_info=True)
        return jsonify({
            'success': False,
            'message': f'取消任务失败: {str(e)}'
        }), 500

@app.route('/api/tasks/<task_id>/retry', methods=['POST'])
def retry_task(task_id: str):
    """重试任务"""
    try:
        task = tasks.get(task_id)
        if not task:
            return jsonify({
                'success': False,
                'message': '任务不存在'
            }), 404
        
        if task.status not in ['failed', 'cancelled']:
            return jsonify({
                'success': False,
                'message': '只有失败或取消的任务才能重试'
            }), 400
        
        # 重置任务状态
        task.status = 'pending'
        task.progress = 0
        task.current_step = '等待处理'
        task.message = ''
        task.error = None
        task.updated_at = datetime.now()
        
        # 重新处理
        file_path = os.path.join(app.config['UPLOAD_FOLDER'], f"{task_id}_{task.filename}")
        if os.path.exists(file_path):
            # 传递原始文件名，避免重试时参数缺失
            socketio.start_background_task(process_document_async, task_id, file_path, task.original_filename)
        else:
            return jsonify({
                'success': False,
                'message': '原始文件不存在，无法重试'
            }), 400
        
        return jsonify({
            'success': True,
            'data': {
                'task': task.to_dict()
            },
            'message': '任务已重试'
        })
        
    except Exception as e:
        logger.error(f"重试任务失败: {str(e)}")
        return jsonify({
            'success': False,
            'message': f'重试任务失败: {str(e)}'
        }), 500

@app.route('/api/tasks/<task_id>/audio', methods=['GET'])
def get_audio_file(task_id: str):
    """获取音频文件：若audio_url是外部URL则重定向，否则以audio/mpeg流返回"""
    try:
        # 若数据库记录中有外部URL，优先尝试代理流式返回，失败再重定向
        if DB_ENABLED:
            try:
                rec = get_task_record(task_id)
                if rec and rec.audio_url and str(rec.audio_url).startswith(('http://', 'https://')):
                    try:
                        from urllib.parse import urlparse
                        parsed = urlparse(rec.audio_url)
                        path_parts = [p for p in parsed.path.split('/') if p]
                        if len(path_parts) >= 2:
                            bucket = path_parts[0]
                            object_name = '/'.join(path_parts[1:])
                            try:
                                from api.storage import _get_minio_client
                                client = _get_minio_client()
                                if client:
                                    resp = client.get_object(bucket, object_name)
                                    ext = os.path.splitext(object_name)[1].lower()
                                    mimetype = 'application/octet-stream'
                                    if ext == '.mp3':
                                        mimetype = 'audio/mpeg'
                                    elif ext == '.wav':
                                        mimetype = 'audio/wav'
                                    elif ext == '.ogg':
                                        mimetype = 'audio/ogg'
                                    from flask import Response
                                    def generate():
                                        try:
                                            for d in resp.stream(32 * 1024):
                                                yield d
                                        finally:
                                            try:
                                                resp.close()
                                            except Exception:
                                                pass
                                    return Response(generate(), mimetype=mimetype)
                            except Exception as e:
                                logger.warning(f"代理获取MinIO音频失败，回退到重定向: {e}")
                    except Exception as e:
                        logger.warning(f"解析外链音频失败，回退到重定向: {e}")
                    return redirect(rec.audio_url, code=302)
            except Exception as e:
                logger.warning(f"读取数据库音频URL失败: {e}")
        task = tasks.get(task_id)
        if not task:
            # 若内存无记录且开启数据库，尝试读取
            if DB_ENABLED:
                try:
                    rec = get_task_record(task_id)
                    if rec:
                        # 轻量重建Task对象
                        task = Task(task_id, rec.filename, rec.original_filename)
                        task.file_path = rec.file_path
                        task.status = rec.status
                        task.progress = rec.progress
                        task.current_step = rec.current_step
                        task.message = rec.message
                        task.error = rec.error
                        task.audio_url = rec.audio_url
                        task.result = {
                            'audio_file': rec.audio_file,
                            'script_file': getattr(rec, 'script_path', None)
                        }
                except Exception:
                    task = None
            if not task:
                return jsonify({'success': False, 'message': '任务不存在'}), 404

        # 外部URL则尝试代理转发（避免浏览器跳转导致无法播放），失败再重定向
        if task.audio_url and str(task.audio_url).startswith(('http://', 'https://')):
            try:
                from urllib.parse import urlparse
                parsed = urlparse(task.audio_url)
                # 解析路径 /<bucket>/<object_name>
                path_parts = [p for p in parsed.path.split('/') if p]
                if len(path_parts) >= 2:
                    bucket = path_parts[0]
                    object_name = '/'.join(path_parts[1:])
                    try:
                        # 延迟导入 MinIO 客户端
                        from api.storage import _get_minio_client
                        client = _get_minio_client()
                        if client:
                            resp = client.get_object(bucket, object_name)
                            # 流式传输响应，避免一次性读入内存
                            # 根据扩展名设置mimetype
                            ext = os.path.splitext(object_name)[1].lower()
                            mimetype = 'application/octet-stream'
                            if ext == '.mp3':
                                mimetype = 'audio/mpeg'
                            elif ext == '.wav':
                                mimetype = 'audio/wav'
                            elif ext == '.ogg':
                                mimetype = 'audio/ogg'
                            from flask import Response
                            def generate():
                                try:
                                    for d in resp.stream(32 * 1024):
                                        yield d
                                finally:
                                    try:
                                        resp.close()
                                    except Exception:
                                        pass
                            return Response(generate(), mimetype=mimetype)
                    except Exception as e:
                        logger.warning(f"代理获取MinIO音频失败，回退到重定向: {e}")
                # 若无法解析或获取，退回302重定向
            except Exception as e:
                logger.warning(f"解析外链音频失败，回退到重定向: {e}")
            return redirect(task.audio_url, code=302)

        # 优先从任务结果中获取音频文件路径
        audio_path = None
        if task.result and isinstance(task.result, dict):
            audio_path = task.result.get('audio_file') or task.result.get('audioFile')

        if not audio_path and task.audio_url:
            # 从audio_url推断文件名
            audio_filename = os.path.basename(task.audio_url)
            audio_path_candidate = os.path.join(app.config['OUTPUT_FOLDER'], audio_filename)
            audio_path = audio_path_candidate if os.path.exists(audio_path_candidate) else None

        # 规范化音频路径：将相对路径解析为项目根目录下的绝对路径
        try:
            if audio_path and not os.path.isabs(audio_path):
                project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
                candidates = [
                    os.path.join(os.getcwd(), audio_path),
                    os.path.join(project_root, audio_path),
                    os.path.join(project_root, app.config['OUTPUT_FOLDER'], os.path.basename(audio_path)),
                    os.path.join(app.config['OUTPUT_FOLDER'], os.path.basename(audio_path)),
                ]
                for c in candidates:
                    if os.path.exists(c):
                        audio_path = c
                        break
        except Exception as e:
            logger.warning(f"规范化音频路径失败: {e}")

        if not audio_path or not os.path.exists(audio_path):
            return jsonify({'success': False, 'message': '音频文件不存在'}), 404

        # 先根据文件头探测Content-Type，避免扩展名与实际内容不一致
        def _detect_mimetype(path: str) -> str:
            try:
                with open(path, 'rb') as f:
                    header = f.read(12)
                if len(header) >= 12 and header[:4] == b'RIFF' and header[8:12] == b'WAVE':
                    return 'audio/wav'
                if len(header) >= 4 and header[:4] == b'OggS':
                    return 'audio/ogg'
                if len(header) >= 3 and (header[:3] == b'ID3' or (header[0] == 0xFF and (header[1] & 0xE0) == 0xE0)):
                    return 'audio/mpeg'
            except Exception as e:
                logger.warning(f"探测音频头失败: {e}")
            # 回退按扩展名
            ext = os.path.splitext(path)[1].lower()
            if ext == '.wav':
                return 'audio/wav'
            if ext == '.ogg':
                return 'audio/ogg'
            if ext == '.mp3':
                return 'audio/mpeg'
            return 'application/octet-stream'

        mimetype = _detect_mimetype(audio_path)
        return send_file(audio_path, mimetype=mimetype, as_attachment=False, conditional=True)
    except Exception as e:
        logger.error(f"获取音频文件失败: {str(e)}")
        return jsonify({'success': False, 'message': f'获取音频文件失败: {str(e)}'}), 500

def process_document_async(task_id: str, file_path: str, original_filename: str, voice_type: str = None, prompt_template_id: str = None, custom_prompt: str = None, guest_voice_type: str = None):
    """异步处理文档（接入真实AIFTVSystem流程）"""
    task = tasks.get(task_id)
    if not task:
        logger.error(f"任务 {task_id} 不存在")
        return

    def _ensure_local_file(path: str) -> Optional[str]:
        """
        确保处理的文件在本地可读。如为对象存储路径，尝试下载到本地临时目录。
        返回本地文件路径，失败返回None。
        """
        try:
            if path and os.path.exists(path):
                return path
            # 可能是对象名（如 uploads/<task>_<filename>），尝试从 MinIO 下载
            try:
                from api.storage import _get_minio_client
                client = _get_minio_client()
            except Exception:
                client = None
            if client and isinstance(path, str) and not os.path.isabs(path):
                bucket = os.getenv('MINIO_BUCKET', 'aiftv')
                # 下载到本地 uploads 目录
                local_path = os.path.join(app.config['UPLOAD_FOLDER'], os.path.basename(path))
                os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
                try:
                    resp = client.get_object(bucket, path)
                    with open(local_path, 'wb') as f:
                        for d in resp.stream(32 * 1024):
                            f.write(d)
                    try:
                        resp.close()
                    except Exception:
                        pass
                    return local_path if os.path.exists(local_path) else None
                except Exception as e:
                    logger.warning(f"从 MinIO 下载原始文档失败: {e}")
                    return None
            return None
        except Exception as e:
            logger.warning(f"确保本地文件失败: {e}")
            return None

    def emit_progress(progress: int, status: str, step: str, message: str):
        payload = {
            'type': 'progress',
            'taskId': task_id,
            'data': {
                'taskId': task_id,
                'progress': progress,
                'status': status,
                'currentStep': step,
                'message': message
            }
        }
        # 向任务房间广播当前进度
        socketio.emit('task_progress', payload, room=f"task_{task_id}")

    try:
        # 更新任务状态为处理中
        task.status = 'processing'
        task.current_step = '开始处理'
        task.message = '开始处理文档...'
        task.started_at = datetime.now()

        logger.info(f"开始处理任务 {task_id}, 文件路径: {file_path}")
        emit_progress(0, 'processing', task.current_step, task.message)

        # 1. 文本提取
        task.current_step = '提取文本'
        task.message = '正在提取文本内容...'
        task.progress = 20
        emit_progress(task.progress, 'processing', task.current_step, task.message)

        # 确保有本地可读的文件路径
        local_path = _ensure_local_file(file_path)
        document_text = ai_system.document_processor.process_document(local_path or file_path)
        if not document_text:
            raise ValueError('无法提取文档内容')

        # 取消检查
        if task.status == 'cancelled':
            logger.info(f"任务 {task_id} 已被取消")
            return

        # 2. 文档分析
        task.current_step = '分析内容'
        task.message = '正在分析文档内容...'
        task.progress = 50
        emit_progress(task.progress, 'processing', task.current_step, task.message)

        analysis_result = ai_system.model_handler.analyze_document(document_text)

        if task.status == 'cancelled':
            logger.info(f"任务 {task_id} 已被取消")
            return

        # 3. 生成脚本
        task.current_step = '生成脚本'
        task.message = '正在生成播客脚本...'
        task.progress = 75
        emit_progress(task.progress, 'processing', task.current_step, task.message)

        # 若有自定义提示词或模板，这里可以拓展注入；现阶段保留默认生成逻辑
        podcast_script = ai_system.model_handler.generate_podcast_script(analysis_result)
        script_path = os.path.join(app.config['OUTPUT_FOLDER'], f"script_{task_id}.json")
        try:
            with open(script_path, 'w', encoding='utf-8') as f:
                json.dump(podcast_script, f, ensure_ascii=False, indent=2)
        except Exception as e:
            logger.warning(f"保存脚本失败: {e}")

        # 上传脚本到MinIO；即使上传成功也保留本地副本，保证回退可用
        script_obj = None
        try:
            if upload_audio_to_minio and os.path.exists(script_path):
                object_name = f"scripts/script_{task_id}.json"
                url = upload_audio_to_minio(script_path, object_name)
                if url:
                    script_obj = object_name
                    logger.info(f"脚本已上传到MinIO: object={object_name}, url={url}")
                else:
                    logger.info("MinIO未配置或上传失败，保留本地脚本文件")
        except Exception as e:
            logger.warning(f"上传脚本到MinIO失败: {e}")

        if task.status == 'cancelled':
            logger.info(f"任务 {task_id} 已被取消")
            return

        # 4. 合成音频（如果可用）
        task.current_step = '合成音频'
        task.message = '正在合成播客音频...'
        task.progress = 90
        emit_progress(task.progress, 'processing', task.current_step, task.message)

        audio_file = None
        if ai_system.voice_synthesizer:
            # 记录原始配置，便于任务结束后恢复
            original_ws_res = getattr(ai_system.voice_synthesizer, 'ws_resource_id', None)
            original_http_res = getattr(ai_system.voice_synthesizer, 'http_resource_id', None)
            try:
                import copy
                original_voice_configs = copy.deepcopy(getattr(ai_system.voice_synthesizer, 'voice_configs', {}))
            except Exception:
                original_voice_configs = getattr(ai_system.voice_synthesizer, 'voice_configs', {})

            try:
                # 临时按任务应用音色（支持双角色；使用真实 voice_type，避免 55000000）
                try:
                    # 优先使用环境变量的资源ID；若缺失则统一回退到 10048（BigTTS）
                    import os as _os
                    ai_system.voice_synthesizer.ws_resource_id = _os.getenv('VOLC_TTS_WS_RESOURCE_ID', 'volc.service_type.10048')
                    ai_system.voice_synthesizer.http_resource_id = (
                        ai_system.voice_synthesizer.http_resource_id
                        or _os.getenv('VOLC_TTS_HTTP_RESOURCE_ID', 'volc.service_type.10048')
                    )
                    # 主持人音色（优先使用 host voice_type 参数）
                    if voice_type:
                        ai_system.voice_synthesizer.set_voice_config('主持人', voice_type, 1.0, 0.0)
                    # 嘉宾音色（优先使用 guest_voice_type；若为空则沿用主持人）
                    if guest_voice_type:
                        ai_system.voice_synthesizer.set_voice_config('嘉宾', guest_voice_type, 1.0, 0.0)
                    elif voice_type:
                        ai_system.voice_synthesizer.set_voice_config('嘉宾', voice_type, 1.0, 0.0)
                except Exception as map_err:
                    logger.warning(f"应用任务音色失败，使用默认: {map_err}")

                audio_file = ai_system.voice_synthesizer.synthesize_podcast(podcast_script, app.config['OUTPUT_FOLDER'])
            except Exception as e:
                logger.error(f"语音合成失败: {e}")
            finally:
                # 恢复原始资源ID与音色配置，避免污染后续任务
                try:
                    if original_ws_res is not None:
                        ai_system.voice_synthesizer.ws_resource_id = original_ws_res
                    if original_http_res is not None:
                        ai_system.voice_synthesizer.http_resource_id = original_http_res
                    if original_voice_configs:
                        ai_system.voice_synthesizer.voice_configs = original_voice_configs
                except Exception as restore_err:
                    logger.warning(f"恢复音色配置失败: {restore_err}")

        # 更新任务结果
        task.result = {
            'audio_file': audio_file,
            # 始终保存本地脚本路径，确保接口可读；MinIO上传仅用于备份
            'script_file': script_path
        }
        # 判断音频是否有效（存在且大小足够）
        if audio_file and os.path.exists(audio_file) and os.path.getsize(audio_file) > 2048:
            task.progress = 100
            task.status = 'completed'
            task.current_step = '处理完成'
            task.message = '音频生成完成'
            task.completed_at = datetime.now()
        else:
            task.progress = 100
            task.status = 'failed'
            task.current_step = '处理失败'
            task.message = '语音合成失败，未生成有效音频'
            task.completed_at = datetime.now()
            socketio.emit('task_error', {
                'type': 'error',
                'taskId': task_id,
                'message': task.message
            }, room=f"task_{task_id}")

        # 设置音频URL（优先上传至MinIO），并删除本地音频文件
        if task.status == 'completed' and audio_file:
            audio_filename = os.path.basename(audio_file)
            uploaded_url = None
            if upload_audio_to_minio:
                try:
                    uploaded_url = upload_audio_to_minio(audio_file, f"audio/{audio_filename}")
                except Exception as e:
                    logger.warning(f"上传MinIO失败，使用本地路径: {e}")
            if uploaded_url:
                task.audio_url = uploaded_url
                try:
                    os.remove(audio_file)
                except Exception:
                    pass
            else:
                # 使用标准任务音频接口路径
                task.audio_url = f"/api/tasks/{task_id}/audio"

        # 发送完成消息（仅在成功时）
        if task.status == 'completed':
            socketio.emit('task_completed', {
                'type': 'complete',
                'taskId': task_id,
                'message': '任务处理完成',
                'data': {
                    'taskId': task_id,
                    'progress': 100,
                    'status': 'completed',
                    'currentStep': '处理完成',
                    'message': task.message
                }
            }, room=f"task_{task_id}")

        # 写入数据库记录
        if DB_ENABLED:
            try:
                # 始终写入本地脚本路径，确保前端可读
                upsert_task_record(task, script_path=script_path)
            except Exception as e:
                logger.warning(f"更新数据库失败: {e}")

        logger.info(f"任务 {task_id} 处理完成")

    except Exception as e:
        logger.error(f"处理任务 {task_id} 时发生错误: {str(e)}", exc_info=True)
        if task:
            task.status = 'failed'
            task.message = f'处理失败: {str(e)}'
            task.completed_at = datetime.now()

            socketio.emit('task_error', {
                'type': 'error',
                'taskId': task_id,
                'message': task.message
            }, room=f"task_{task_id}")

        # 清理本地上传的原始文件（已完成处理后不再保留）
        try:
            if task and task.file_path and os.path.exists(task.file_path):
                os.remove(task.file_path)
                task.file_path = None
        except Exception as e:
            logger.warning(f"清理本地上传文件失败: {e}")

# WebSocket事件处理
@socketio.on('connect')
def handle_connect():
    """处理客户端连接"""
    logger.info(f"客户端连接: {request.sid}")
    emit('connected', {'message': '连接成功'})

@socketio.on('disconnect')
def handle_disconnect():
    """处理客户端断开连接"""
    logger.info(f"客户端断开连接: {request.sid}")

@socketio.on('subscribe_task')
def handle_subscribe_task(data):
    """订阅任务进度"""
    try:
        task_id = data.get('taskId') or data.get('task_id')
        if not task_id:
            emit('error', {'message': '缺少任务ID'})
            return
        
        task = tasks.get(task_id)
        if not task:
            emit('error', {'message': '任务不存在'})
            return
        
        # 加入任务房间
        room = f"task_{task_id}"
        try:
            join_room(room)
        except Exception as e:
            logger.warning(f"加入房间失败 {room}: {e}")

        # 发送当前状态（对齐前端消息结构）
        emit('task_progress', {
            'type': 'progress',
            'taskId': task_id,
            'data': {
                'taskId': task_id,
                'progress': task.progress,
                'status': task.status,
                'currentStep': task.current_step,
                'message': task.message
            }
        }, to=request.sid)
        
        logger.info(f"客户端订阅任务: {task_id}")
        
    except Exception as e:
        logger.error(f"订阅任务失败: {str(e)}")
        emit('error', {'message': f'订阅失败: {str(e)}'})

@socketio.on('unsubscribe_task')
def handle_unsubscribe_task(data):
    """取消订阅任务进度"""
    try:
        task_id = data.get('taskId') or data.get('task_id')
        if not task_id:
            emit('error', {'message': '缺少任务ID'})
            return
        room = f"task_{task_id}"
        try:
            leave_room(room)
            logger.info(f"客户端退订任务: {task_id}")
        except Exception as e:
            logger.warning(f"离开房间失败 {room}: {e}")
    except Exception as e:
        logger.error(f"退订任务失败: {str(e)}")
        emit('error', {'message': f'退订失败: {str(e)}'})

@app.route('/api/tasks/<task_id>/progress', methods=['GET'])
def get_task_progress(task_id: str):
    """获取任务进度（供前端轮询）"""
    try:
        task = tasks.get(task_id)
        if not task:
            return jsonify({'success': False, 'message': '任务不存在'}), 404

        progress_data = {
            'taskId': task.id,
            'progress': task.progress,
            'status': task.status,
            'currentStep': task.current_step,
            'message': task.message
        }
        return jsonify({'success': True, 'data': progress_data})
    except Exception as e:
        logger.error(f"获取任务进度失败: {str(e)}")
        return jsonify({'success': False, 'message': f'获取任务进度失败: {str(e)}'}), 500

@app.route('/api/tasks/<task_id>/result', methods=['GET'])
def get_task_result(task_id: str):
    """获取任务处理结果"""
    try:
        task = tasks.get(task_id)
        if not task:
            return jsonify({'success': False, 'message': '任务不存在'}), 404

        if task.status != 'completed':
            return jsonify({'success': False, 'message': '任务未完成'}), 400

        audio_url = None
        duration = 0
        audio_format = None
        is_silent = False
        content_type = None

        # 1) 若任务已有音频URL（可能是MinIO外链或本地接口），优先返回
        if getattr(task, 'audio_url', None):
            audio_url = task.audio_url

        # 2) 否则若本地仍有音频文件，则提供本地接口URL
        audio_file_path = None
        if not audio_url and task.result and isinstance(task.result, dict):
            audio_file_path = task.result.get('audio_file') or task.result.get('audioFile')
            if audio_file_path and os.path.exists(audio_file_path):
                audio_url = f"/api/tasks/{task_id}/audio"

        # 3) 根据扩展名推断格式与内容类型
        try:
            if audio_file_path and os.path.exists(audio_file_path):
                ext = os.path.splitext(audio_file_path)[1].lower()
                if ext == '.mp3':
                    audio_format = 'mp3'
                    content_type = 'audio/mpeg'
                elif ext == '.wav':
                    audio_format = 'wav'
                    content_type = 'audio/wav'
                elif ext == '.ogg':
                    audio_format = 'ogg'
                    content_type = 'audio/ogg'
                else:
                    audio_format = ext.replace('.', '') if ext else None
        except Exception:
            audio_format = None
            content_type = None

        # 4) 尝试计算本地WAV文件时长并进行静音检测（外链或非WAV返回0/不检测）
        try:
            if audio_file_path and os.path.exists(audio_file_path):
                ext = os.path.splitext(audio_file_path)[1].lower()
                if ext == '.wav':
                    import wave
                    import struct
                    with wave.open(audio_file_path, 'rb') as wf:
                        frames = wf.getnframes()
                        rate = wf.getframerate()
                        duration = round(frames / float(rate), 2)
                        # 简单静音检测：对16位样本计算RMS
                        try:
                            sampwidth = wf.getsampwidth()
                            if sampwidth == 2:
                                wf.rewind()
                                total_samples = 0
                                sum_squares = 0.0
                                chunk = 4096
                                while True:
                                    data = wf.readframes(chunk)
                                    if not data:
                                        break
                                    sample_count = len(data) // 2
                                    total_samples += sample_count
                                    fmt = '<' + ('h' * sample_count)
                                    samples = struct.unpack(fmt, data)
                                    for s in samples:
                                        sum_squares += float(s) * float(s)
                                if total_samples > 0:
                                    rms = (sum_squares / total_samples) ** 0.5
                                    is_silent = rms < 200.0
                        except Exception:
                            is_silent = False
        except Exception:
            duration = 0

        return jsonify({'success': True, 'data': {
            'audioUrl': audio_url,
            'duration': duration,
            'format': audio_format,
            'contentType': content_type,
            'isSilent': is_silent
        }})
    except Exception as e:
        logger.error(f"获取任务处理结果失败: {str(e)}")
        return jsonify({'success': False, 'message': f'获取任务处理结果失败: {str(e)}'}), 500

@app.route('/api/tasks/<task_id>/script', methods=['GET'])
def get_task_script(task_id: str):
    """读取并返回任务生成的脚本内容(JSON)。"""
    try:
        task = tasks.get(task_id)
        script_path = None
        logger.info(f"[script] 请求任务脚本: task_id={task_id}")
        # 优先从数据库记录读取脚本对象或路径
        if not task and DB_ENABLED:
            try:
                rec = get_task_record(task_id)
                if rec:
                    script_path = getattr(rec, 'script_path', None)
                    logger.info(f"[script] 数据库记录脚本路径: {script_path}")
                    # 若为对象存储URL，尝试从 MinIO 读取
                    if script_path and isinstance(script_path, str) and script_path.startswith(('http://', 'https://')):
                        try:
                            from urllib.parse import urlparse
                            parsed = urlparse(script_path)
                            parts = [p for p in parsed.path.split('/') if p]
                            if len(parts) >= 2:
                                bucket = parts[0]
                                object_name = '/'.join(parts[1:])
                                from api.storage import _get_minio_client
                                client = _get_minio_client()
                                if client:
                                    resp = client.get_object(bucket, object_name)
                                    import io, json as _json
                                    data = _json.loads(resp.read().decode('utf-8'))
                                    try:
                                        resp.close()
                                    except Exception:
                                        pass
                                    logger.info(f"[script] 成功从 MinIO URL 读取脚本: bucket={bucket}, object={object_name}")
                                    return jsonify({'success': True, 'data': data})
                        except Exception:
                            logger.warning(f"[script] 从 MinIO URL 读取失败，继续回退")
                            pass
            except Exception:
                script_path = None
        if task and not script_path:
            if task.result and isinstance(task.result, dict):
                script_path = task.result.get('script_file') or task.result.get('scriptFile')
                logger.info(f"[script] 内存任务脚本路径: {script_path}")

        # 额外回退1：若数据库可用但未记录脚本，尝试默认本地路径
        if not script_path and DB_ENABLED:
            try:
                rec = get_task_record(task_id)
                # 常规命名：script_<task_id>.json
                default_local = os.path.join(app.config['OUTPUT_FOLDER'], f"script_{task_id}.json")
                if os.path.exists(default_local):
                    script_path = default_local
                    logger.info(f"[script] 使用默认本地脚本路径(数据库回退): {script_path}")
                elif rec and rec.audio_file:
                    # 若存在音频记录但脚本未记录，也尝试默认路径
                    if os.path.exists(default_local):
                        script_path = default_local
                        logger.info(f"[script] 通过音频记录推断默认脚本路径: {script_path}")
            except Exception as e:
                logger.warning(f"[script] 默认本地脚本路径推断失败: {e}")

        # 额外回退2：无论数据库是否可用，都尝试默认本地脚本路径
        if not script_path:
            default_local = os.path.join(app.config['OUTPUT_FOLDER'], f"script_{task_id}.json")
            if os.path.exists(default_local):
                script_path = default_local
                logger.info(f"[script] 使用默认本地脚本路径(通用回退): {script_path}")

        if not script_path:
            logger.warning(f"[script] 未找到脚本路径，返回404")
            return jsonify({'success': False, 'message': '脚本文件不存在'}), 404

        # 若为 MinIO 对象名（非绝对路径），尝试下载后读取
        if isinstance(script_path, str) and not os.path.isabs(script_path) and not os.path.exists(script_path):
            try:
                from api.storage import _get_minio_client
                client = _get_minio_client()
            except Exception:
                client = None
            if client:
                bucket = os.getenv('MINIO_BUCKET', 'aiftv')
                try:
                    resp = client.get_object(bucket, script_path)
                    import json as _json
                    data = _json.loads(resp.read().decode('utf-8'))
                    try:
                        resp.close()
                    except Exception:
                        pass
                    logger.info(f"[script] 成功通过对象名从 MinIO 读取脚本: bucket={bucket}, object={script_path}")
                    return jsonify({'success': True, 'data': data})
                except Exception:
                    logger.warning(f"[script] MinIO 对象名读取失败，继续本地检查")
                    pass
        if not os.path.exists(script_path):
            logger.warning(f"[script] 本地脚本路径不存在: {script_path}")
            return jsonify({'success': False, 'message': '脚本文件不存在'}), 404

        try:
            with open(script_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            logger.info(f"[script] 成功读取本地脚本: {script_path}, 段落数={len(data) if isinstance(data, list) else 'unknown'}")
        except Exception as e:
            logger.error(f"[script] 读取脚本失败: {e}")
            return jsonify({'success': False, 'message': f'读取脚本失败: {str(e)}'}), 500

        return jsonify({'success': True, 'data': data})
    except Exception as e:
        logger.error(f"获取任务脚本失败: {str(e)}")
        return jsonify({'success': False, 'message': f'获取任务脚本失败: {str(e)}'}), 500

# 文档原文接口：返回上传的原始文档，用于前端简易预览/下载
@app.route('/api/tasks/<task_id>/document', methods=['GET'])
def get_task_document(task_id: str):
    """返回任务的原始上传文档。
    - 文本类型（txt/md/csv/json）直接以文本类型返回，供前端预览。
    - 其它类型以原始二进制流返回，前端提供下载查看。
    支持本地文件与 MinIO 对象存储。
    """
    try:
        task = tasks.get(task_id)
        rec = None
        if not task and DB_ENABLED:
            try:
                rec = get_task_record(task_id)
            except Exception:
                rec = None

        file_path = None
        original_filename = None
        if task:
            file_path = getattr(task, 'file_path', None)
            original_filename = getattr(task, 'original_filename', None) or getattr(task, 'filename', None)
        if not file_path and rec:
            file_path = getattr(rec, 'file_path', None)
            original_filename = getattr(rec, 'original_filename', None) or getattr(rec, 'filename', None)

        if not file_path:
            return jsonify({'success': False, 'message': '未找到原始文档路径'}), 404

        def guess_mimetype(name: str) -> str:
            ext = os.path.splitext(name or '')[1].lower()
            if ext in ('.txt', '.csv', '.log'):
                return 'text/plain; charset=utf-8'
            if ext == '.md':
                return 'text/markdown; charset=utf-8'
            if ext == '.json':
                return 'application/json; charset=utf-8'
            if ext == '.pdf':
                return 'application/pdf'
            if ext == '.docx':
                return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            return 'application/octet-stream'

        # 本地路径（支持绝对/相对）
        if isinstance(file_path, str) and os.path.exists(file_path):
            abs_path = os.path.abspath(file_path)
            mimetype = guess_mimetype(original_filename or abs_path)
            return send_file(abs_path, mimetype=mimetype, as_attachment=False, download_name=original_filename or os.path.basename(abs_path))

        # MinIO 对象名（例如 uploads/<task>_<filename>）
        try:
            from api.storage import _get_minio_client
            client = _get_minio_client()
        except Exception:
            client = None

        if client and isinstance(file_path, str) and not os.path.exists(file_path):
            bucket = os.getenv('MINIO_BUCKET', 'aiftv')
            try:
                resp = client.get_object(bucket, file_path)
                data = resp.read()
                try:
                    resp.close()
                except Exception:
                    pass
                mimetype = guess_mimetype(original_filename or file_path)
                return Response(data, headers={
                    'Content-Type': mimetype,
                    'Content-Disposition': f"inline; filename='{(original_filename or os.path.basename(file_path))}'"
                })
            except Exception as e:
                return jsonify({'success': False, 'message': f'读取对象存储文档失败: {str(e)}'}), 500

        return jsonify({'success': False, 'message': '不支持的文档路径类型'}), 400
    except Exception as e:
        logger.error(f"获取文档失败: {str(e)}")
        return jsonify({'success': False, 'message': f'获取文档失败: {str(e)}'}), 500

@app.route('/api/tasks/<task_id>', methods=['DELETE'])
def delete_task(task_id):
    """删除任务"""
    try:
        task = tasks.get(task_id)
        db_rec = None
        if not task and DB_ENABLED:
            try:
                db_rec = get_task_record(task_id)
            except Exception as e:
                logger.warning(f"查询数据库任务失败: {e}")
        if not task and not db_rec:
            logger.warning(f"尝试删除不存在的任务: {task_id}")
            return jsonify({'error': '任务不存在'}), 404

        logger.info(f"删除任务: {task_id}")
        
        # 删除相关文件
        try:
            fp = (task.file_path if task else None) or (getattr(db_rec, 'file_path', None) if db_rec else None)
            if fp and os.path.exists(fp):
                os.remove(fp)
                logger.info(f"删除上传文件: {fp}")
        except Exception as e:
            logger.error(f"删除上传文件失败: {str(e)}")
        
        try:
            # 优先删除本地音频生成文件
            audio_file = None
            if task and task.result and isinstance(task.result, dict):
                audio_file = task.result.get('audio_file') or task.result.get('audioFile')
            if not audio_file and db_rec:
                audio_file = getattr(db_rec, 'audio_file', None)
            if audio_file and os.path.exists(audio_file):
                os.remove(audio_file)
                logger.info(f"删除音频文件: {audio_file}")
            # 其次尝试根据audio_url删除本地文件（MinIO外链不处理）
            au = (task.audio_url if task else None) or (getattr(db_rec, 'audio_url', None) if db_rec else None)
            if au and not str(au).startswith(('http://', 'https://')):
                audio_filename = os.path.basename(au)
                audio_path = os.path.join(app.config['OUTPUT_FOLDER'], audio_filename)
                if os.path.exists(audio_path):
                    os.remove(audio_path)
                    logger.info(f"删除音频文件: {audio_path}")
        except Exception as e:
            logger.error(f"删除音频文件失败: {str(e)}")

        # 删除脚本文件
        try:
            sp = None
            if task and task.result and isinstance(task.result, dict):
                sp = task.result.get('script_file') or task.result.get('scriptFile')
            if not sp and db_rec:
                sp = getattr(db_rec, 'script_path', None)
            if sp and os.path.exists(sp):
                os.remove(sp)
                logger.info(f"删除脚本文件: {sp}")
        except Exception as e:
            logger.error(f"删除脚本文件失败: {str(e)}")
        
        if task_id in tasks:
            del tasks[task_id]
        # 删除数据库记录
        if DB_ENABLED:
            try:
                delete_task_record(task_id)
            except Exception as e:
                logger.warning(f"删除数据库任务失败: {e}")
        logger.info(f"任务 {task_id} 删除成功")
        return jsonify({'success': True})
        
    except Exception as e:
        logger.error(f"删除任务失败: {str(e)}", exc_info=True)
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    # 确保必要的目录存在
    os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
    os.makedirs(app.config['OUTPUT_FOLDER'], exist_ok=True)
    
    # 启动服务器
    port = int(os.environ.get('PORT', 5001))
    logger.info(f"启动AI-FTV后端服务器，端口: {port}")
    # 打印一次启动状态
    log_startup_status()
    from flask_socketio import SocketIO
    # 使用 socketio.run 保持兼容
    socketio.run(app, host='0.0.0.0', port=port)
    socketio.run(app, host='0.0.0.0', port=port, debug=True)
