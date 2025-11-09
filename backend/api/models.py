import os
from dataclasses import dataclass
from typing import Optional, List, Dict, Any

from sqlalchemy import (
    create_engine, MetaData, Table, Column, String, Integer, Text,
    select, update, insert, delete, desc
)
from sqlalchemy.engine import Engine
from sqlalchemy.sql import text as sql_text

# 统一使用 SQLAlchemy，支持 PostgreSQL 与 SQLite
def _normalize_db_url(url: Optional[str]) -> str:
    if not url:
        # 默认使用项目内SQLite文件
        sqlite_path = os.path.join(os.path.dirname(__file__), 'aiftv.db')
        return f"sqlite:///{sqlite_path}"
    # 若为postgresql且未指定驱动，改用pg8000以避免本地编译依赖
    if url.startswith("postgresql://") and "+" not in url:
        return url.replace("postgresql://", "postgresql+pg8000://", 1)
    return url

DB_URL = _normalize_db_url(os.getenv("DATABASE_URL"))
engine: Engine = create_engine(DB_URL, pool_pre_ping=True, future=True)
metadata = MetaData()

tasks_table = Table(
    "tasks",
    metadata,
    Column("id", String, primary_key=True),
    Column("filename", String),
    Column("original_filename", String),
    Column("file_path", Text),
    Column("status", String),
    Column("progress", Integer),
    Column("current_step", String),
    Column("message", Text),
    Column("error", Text),
    Column("audio_url", Text),
    Column("audio_file", Text),
    Column("script_path", Text),
    Column("created_at", String),
    Column("updated_at", String),
    Column("started_at", String),
    Column("completed_at", String),
)


def init_db():
    """初始化任务表结构（SQLAlchemy统一管理）。"""
    metadata.create_all(engine)


@dataclass
class TaskRecord:
    id: str
    filename: str
    original_filename: str
    file_path: Optional[str]
    status: str
    progress: int
    current_step: Optional[str]
    message: Optional[str]
    error: Optional[str]
    audio_url: Optional[str]
    audio_file: Optional[str]
    script_path: Optional[str]


def upsert_task_record(task, script_path: Optional[str] = None):
    """插入或更新任务记录（SQLAlchemy跨库兼容：先UPDATE，若无则INSERT）。"""
    values = {
        "id": task.id,
        "filename": task.filename,
        "original_filename": task.original_filename,
        "file_path": getattr(task, 'file_path', None),
        "status": task.status,
        "progress": int(getattr(task, 'progress', 0) or 0),
        "current_step": getattr(task, 'current_step', None),
        "message": getattr(task, 'message', None),
        "error": getattr(task, 'error', None),
        "audio_url": getattr(task, 'audio_url', None),
        "audio_file": (task.result or {}).get('audio_file') if isinstance(task.result, dict) else None,
        "script_path": script_path or ((task.result or {}).get('script_file') if isinstance(task.result, dict) else None),
        "created_at": getattr(task, 'created_at', None).isoformat() if getattr(task, 'created_at', None) else None,
        "updated_at": getattr(task, 'updated_at', None).isoformat() if getattr(task, 'updated_at', None) else None,
        "started_at": getattr(task, 'started_at', None).isoformat() if getattr(task, 'started_at', None) else None,
        "completed_at": getattr(task, 'completed_at', None).isoformat() if getattr(task, 'completed_at', None) else None,
    }
    with engine.begin() as conn:
        upd = update(tasks_table).where(tasks_table.c.id == task.id).values(**values)
        result = conn.execute(upd)
        if result.rowcount == 0:
            conn.execute(insert(tasks_table).values(**values))


def get_task_record(task_id: str) -> Optional[TaskRecord]:
    with engine.connect() as conn:
        stmt = select(
            tasks_table.c.id,
            tasks_table.c.filename,
            tasks_table.c.original_filename,
            tasks_table.c.file_path,
            tasks_table.c.status,
            tasks_table.c.progress,
            tasks_table.c.current_step,
            tasks_table.c.message,
            tasks_table.c.error,
            tasks_table.c.audio_url,
            tasks_table.c.audio_file,
            tasks_table.c.script_path,
        ).where(tasks_table.c.id == task_id)
        row = conn.execute(stmt).fetchone()
    if not row:
        return None
    return TaskRecord(
        id=row[0],
        filename=row[1],
        original_filename=row[2],
        file_path=row[3],
        status=row[4],
        progress=row[5] or 0,
        current_step=row[6],
        message=row[7],
        error=row[8],
        audio_url=row[9],
        audio_file=row[10],
        script_path=row[11],
    )


def delete_task_record(task_id: str):
    with engine.begin() as conn:
        conn.execute(delete(tasks_table).where(tasks_table.c.id == task_id))


def list_task_records() -> List[Dict[str, Any]]:
    with engine.connect() as conn:
        stmt = select(
            tasks_table.c.id,
            tasks_table.c.filename,
            tasks_table.c.original_filename,
            tasks_table.c.file_path,
            tasks_table.c.status,
            tasks_table.c.progress,
            tasks_table.c.current_step,
            tasks_table.c.message,
            tasks_table.c.error,
            tasks_table.c.audio_url,
            tasks_table.c.audio_file,
            tasks_table.c.script_path,
            tasks_table.c.created_at,
            tasks_table.c.updated_at,
            tasks_table.c.started_at,
            tasks_table.c.completed_at,
        ).order_by(desc(tasks_table.c.created_at))
        rows = conn.execute(stmt).fetchall()
    records: List[Dict[str, Any]] = []
    for row in rows:
        rec = {
            'id': row[0],
            'filename': row[1],
            'original_filename': row[2],
            'file_path': row[3],
            'status': row[4],
            'progress': row[5] or 0,
            'current_step': row[6],
            'message': row[7],
            'error': row[8],
            'audio_url': row[9],
            'audio_file': row[10],
            'script_path': row[11],
            'created_at': row[12],
            'updated_at': row[13],
            'started_at': row[14],
            'completed_at': row[15],
        }
        records.append(rec)
    return records