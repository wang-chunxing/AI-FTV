import { io, Socket } from 'socket.io-client';
import { WS_BASE_URL } from '../constants';
import { WebSocketMessage, TaskStatus, ProgressResponse } from '../types';

interface WebSocketService {
  socket: Socket | null;
  isConnected: boolean;
  reconnectAttempts: number;
  maxReconnectAttempts: number;
  
  connect: () => void;
  disconnect: () => void;
  subscribeToTask: (taskId: string, callback: (data: ProgressResponse) => void) => void;
  unsubscribeFromTask: (taskId: string) => void;
  onConnect: (callback: () => void) => void;
  onDisconnect: (callback: () => void) => void;
  onError: (callback: (error: string) => void) => void;
  emit: (event: string, data: any) => void;
}

class WebSocketServiceImpl implements WebSocketService {
  private static instance: WebSocketServiceImpl;
  socket: Socket | null = null;
  isConnected = false;
  private messageQueue: any[] = [];
  private callbacks = new Map<string, (data: ProgressResponse) => void>();
  private connectCallback: (() => void) | null = null;
  private disconnectCallback: (() => void) | null = null;
  private errorCallback: ((error: string) => void) | null = null;
  reconnectAttempts = 0;
  maxReconnectAttempts = 5;
  private reconnectDelay = 1000;

  private constructor() {
    this.setupSocket();
  }

  static getInstance(): WebSocketServiceImpl {
    if (!WebSocketServiceImpl.instance) {
      WebSocketServiceImpl.instance = new WebSocketServiceImpl();
    }
    return WebSocketServiceImpl.instance;
  }

  private setupSocket() {
    try {
      this.socket = io(WS_BASE_URL, {
        // 后端使用 Flask-SocketIO + Werkzeug，WebSocket 可能不可用，降级为轮询
        transports: ['polling'],
        reconnection: true,
        reconnectionAttempts: this.maxReconnectAttempts,
        reconnectionDelay: this.reconnectDelay,
        timeout: 20000,
        withCredentials: false,
        path: '/socket.io',
        forceNew: true,
      });

      this.setupEventListeners();
    } catch (error) {
      console.error('Failed to setup socket:', error);
      this.errorCallback?.('Failed to establish WebSocket connection');
    }
  }

  private setupEventListeners() {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      console.log('WebSocket connected');
      this.isConnected = true;
      this.reconnectAttempts = 0;
      this.connectCallback?.();
      
      // 重新订阅所有任务
      this.callbacks.forEach((callback, taskId) => {
        this.socket?.emit('subscribe_task', { taskId });
      });
      
      // 发送队列中的消息
      this.flushMessageQueue();
    });

    this.socket.on('disconnect', (reason) => {
      console.log('WebSocket disconnected:', reason);
      this.isConnected = false;
      this.disconnectCallback?.();
      
      // 如果不是手动断开，则尝试重连
      if (reason !== 'io client disconnect') {
        this.handleReconnect();
      }
    });

    this.socket.on('error', (error) => {
      console.error('WebSocket error:', error);
      this.isConnected = false;
      this.errorCallback?.(error.message || 'WebSocket error');
    });

    this.socket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error);
      this.errorCallback?.('Failed to connect to WebSocket server');
    });

    this.socket.on('reconnect_attempt', (attemptNumber) => {
      console.log(`WebSocket reconnection attempt ${attemptNumber}`);
      this.reconnectAttempts = attemptNumber;
    });

    this.socket.on('reconnect_failed', () => {
      console.error('WebSocket reconnection failed');
      this.isConnected = false;
      this.errorCallback?.('Failed to reconnect to server');
    });

    // 监听任务进度更新
    this.socket.on('task_progress', (message: WebSocketMessage) => {
      if (message.type === 'progress' && message.data) {
        const callback = this.callbacks.get(message.taskId);
        if (callback) {
          callback(message.data);
        }
      }
    });

    // 监听任务完成
    this.socket.on('task_completed', (message: WebSocketMessage) => {
      if (message.type === 'complete' && message.data) {
        const callback = this.callbacks.get(message.taskId);
        if (callback) {
          callback({
            taskId: message.taskId,
            progress: 100,
            status: TaskStatus.COMPLETED,
            currentStep: '处理完成',
            message: message.message || '任务处理完成'
          });
        }
      }
    });

    // 监听任务错误
    this.socket.on('task_error', (message: WebSocketMessage) => {
      if (message.type === 'error') {
        const callback = this.callbacks.get(message.taskId);
        if (callback) {
          callback({
            taskId: message.taskId,
            progress: 0,
            status: TaskStatus.FAILED,
            currentStep: '处理失败',
            message: message.message || '任务处理失败'
          });
        }
      }
    });
  }

  connect() {
    if (!this.socket) {
      this.setupSocket();
    } else if (!this.isConnected) {
      this.socket.connect();
    }
  }

  private queueMessage(event: string, data?: any): void {
    this.messageQueue.push({ event, data });
  }

  private flushMessageQueue(): void {
    while (this.messageQueue.length > 0) {
      const message = this.messageQueue.shift();
      if (message && this.socket?.connected) {
        this.socket.emit(message.event, message.data);
      }
    }
  }

  // 处理重连逻辑（避免调用未定义方法导致的运行时错误）
  private handleReconnect(): void {
    try {
      // 如果 socket.io 自带重连开启，这里只在必要时补救
      if (!this.socket) {
        this.setupSocket();
        return;
      }

      // 如果当前未连接，尝试调用 connect 触发重连
      if (!this.isConnected) {
        try {
          this.socket.connect();
        } catch (err) {
          console.error('Manual reconnect attempt failed:', err);
        }
      }
    } catch (error) {
      console.error('Handle reconnect error:', error);
      this.errorCallback?.('重连失败');
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnected = false;
    }
    this.callbacks.clear();
  }

  subscribeToTask(taskId: string, callback: (data: ProgressResponse) => void) {
    this.callbacks.set(taskId, callback);
    
    if (this.socket) {
      if (this.isConnected) {
        try {
          this.socket.emit('subscribe_task', { taskId });
          console.log(`Subscribed to task: ${taskId}`);
        } catch (error) {
          console.error(`Failed to subscribe to task ${taskId}:`, error);
        }
      } else {
        this.queueMessage('subscribe_task', { taskId });
      }
    } else {
      console.warn(`Cannot subscribe to task ${taskId}: WebSocket not initialized`);
    }
  }

  unsubscribeFromTask(taskId: string) {
    this.callbacks.delete(taskId);
    
    if (this.socket && this.isConnected) {
      this.socket.emit('unsubscribe_task', { taskId });
    }
  }

  onConnect(callback: () => void) {
    this.connectCallback = callback;
  }

  onDisconnect(callback: () => void) {
    this.disconnectCallback = callback;
  }

  onError(callback: (error: string) => void) {
    this.errorCallback = callback;
  }

  emit(event: string, data: any) {
    if (this.socket && this.isConnected) {
      this.socket.emit(event, data);
    } else {
      console.warn('WebSocket is not connected');
    }
  }

  // 获取连接状态
  getConnectionStatus() {
    return {
      connected: this.isConnected,
      reconnectAttempts: this.reconnectAttempts,
      socketId: this.socket?.id
    };
  }

  // 重新连接
  reconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.setupSocket();
    }
  }
}

const webSocketService = WebSocketServiceImpl.getInstance();
export default webSocketService;