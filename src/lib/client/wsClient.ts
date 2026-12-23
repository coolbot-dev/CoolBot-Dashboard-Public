/**
 * WebSocket client for real-time dashboard updates
 * Handles connection, authentication, subscriptions, and reconnection
 */

import { wsStore } from '$lib/stores/wsStore';
import { collaborationStore } from '$lib/stores/collaborationStore';

export interface WSMessage {
  type: string;
  [key: string]: any;
}

interface WSResponseMessage {
  type: 'response';
  requestId?: string;
  action?: string;
  success: boolean;
  data?: any;
  error?: {
    code?: string;
    message?: string;
  };
}

interface WSRequestOptions {
  timeoutMs?: number;
  requestId?: string;
}

export interface WSEvent {
  type: 'event';
  eventType: string;
  guildId: string;
  userId: string;
  ts: number;
  payload: Record<string, any>;
}

export interface WSAuthError {
  code: string;
  message: string;
  expired: boolean;
  recoverable?: boolean;
  graceMs?: number;
}

type EventHandler = (event: WSEvent) => void;
type StateChangeHandler = (state: WSConnectionState) => void;
type AuthErrorHandler = (error: WSAuthError) => void;

export type WSConnectionState = 'connecting' | 'connected' | 'disconnected' | 'error';

/**
 * Derive WebSocket URL from API base URL
 * Examples:
 *   https://api.coolbot.dev/api/v1 -> wss://api.coolbot.dev/ws/dashboard
 *   https://coolbot.dev/api/v1 -> wss://coolbot.dev/ws/dashboard
 *   http://localhost:8080/api/v1 -> ws://localhost:8080/ws/dashboard
 */
function deriveWebSocketURL(apiBaseUrl: string): string {
  // Remove api version path and any trailing slashes
  const cleaned = apiBaseUrl
    .replace(/\/api\/v[0-9]+\/?$/, '') // Remove /api/v1, /api/v2, etc.
    .replace(/\/+$/, ''); // Remove any trailing slashes

  // Convert http/https to ws/wss
  const wsUrl = cleaned
    .replace(/^https:/, 'wss:')
    .replace(/^http:/, 'ws:');

  return `${wsUrl}/ws/dashboard`;
}

/**
 * Resolve WebSocket URL: use VITE_PUBLIC_WEBSOCKET_URL if set, else derive from API base URL.
 */
function resolveWebSocketURL(apiBaseUrl: string): string {
  const envUrl =
    typeof import.meta.env !== 'undefined' &&
    import.meta.env.VITE_PUBLIC_WEBSOCKET_URL &&
    String(import.meta.env.VITE_PUBLIC_WEBSOCKET_URL).trim();
  return envUrl ? envUrl : deriveWebSocketURL(apiBaseUrl);
}

export class WebSocketClient {
  private ws: WebSocket | null = null;
  private url: string;
  private jwt: string | null = null;
  private eventHandlers: EventHandler[] = [];
  private stateHandlers: StateChangeHandler[] = [];
  private authErrorHandlers: AuthErrorHandler[] = [];
  private state: WSConnectionState = 'disconnected';
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000; // Start at 1 second
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  private pongTimeout: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private subscribedGuildIds: Set<string> = new Set();
  private userStreamEnabled = false;
  private logStreamEnabled = false;
  private shouldReconnect = true;
  private suppressReconnect = false;
  private pendingConnectResolve: (() => void) | null = null;
  private pendingConnectReject: ((reason?: any) => void) | null = null;
  private pendingReauthResolve: (() => void) | null = null;
  private pendingReauthReject: ((reason?: any) => void) | null = null;
  private requestCounter = 0;
  private pendingRequests = new Map<string, {
    resolve: (value: any) => void;
    reject: (reason?: any) => void;
    timeoutId: ReturnType<typeof setTimeout>;
  }>();
  private onlineListenerAdded = false;
  private onlineReconnectTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(apiBaseUrl: string) {
    this.url = resolveWebSocketURL(apiBaseUrl);
  }

  /**
   * When browser goes back online and we are disconnected, reconnect (debounced).
   */
  private handleOnline = (): void => {
    if (this.state !== 'disconnected' && this.state !== 'error') return;
    if (!this.jwt || !this.shouldReconnect) return;
    if (this.onlineReconnectTimeout) return;
    this.onlineReconnectTimeout = setTimeout(() => {
      this.onlineReconnectTimeout = null;
      this.connect(this.jwt!).catch((err) => {
        console.error('[WS] Online reconnect failed:', err);
      });
    }, 500);
  };

  /**
   * Connect to WebSocket and authenticate
   */
  async connect(jwt: string): Promise<void> {
    if (this.state === 'connecting' || this.state === 'connected') {
      console.warn('WebSocket already connecting or connected');
      return;
    }

    this.jwt = jwt;
    this.shouldReconnect = true;
    this.suppressReconnect = false;
    if (typeof window !== 'undefined' && !this.onlineListenerAdded) {
      window.addEventListener('online', this.handleOnline);
      this.onlineListenerAdded = true;
    }
    this.setState('connecting');

    return new Promise((resolve, reject) => {
      this.pendingConnectResolve = resolve;
      this.pendingConnectReject = reject;

      try {
        this.ws = new WebSocket(this.url);

        this.ws.onopen = () => {
          if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            const error = new Error('[WS] Socket is not open for authentication');
            this.rejectPendingConnect(error);
            return;
          }

          try {
            this.ws.send(
              JSON.stringify({
                type: 'auth',
                token: this.jwt
              })
            );
          } catch (error) {
            this.rejectPendingConnect(error);
            this.setState('error');
            return;
          }
        };

        this.ws.onmessage = (event) => this.handleMessage(event.data);
        this.ws.onerror = (error) => {
          this.rejectPendingConnect(error);
          console.error('[WS] WebSocket error:', error);
          this.setState('error');
        };
        this.ws.onclose = (event) => this.handleClose(event);
      } catch (error) {
        this.rejectPendingConnect(error);
        console.error('[WS] Failed to create WebSocket:', error);
        this.setState('error');
      }
    });
  }

  /**
   * Re-authenticate an existing socket with a fresh JWT.
   * Falls back to connect() if socket is not currently open.
   */
  async reauthenticate(jwt: string): Promise<void> {
    this.jwt = jwt;

    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return this.connect(jwt);
    }

    return new Promise((resolve, reject) => {
      this.pendingReauthResolve = resolve;
      this.pendingReauthReject = reject;

      try {
        this.ws!.send(
          JSON.stringify({
            type: 'reauth',
            token: this.jwt
          })
        );
      } catch (error) {
        this.rejectPendingReauth(error);
      }
    });
  }

  /**
   * Disconnect from WebSocket
   */
  disconnect(): void {
    this.shouldReconnect = false;

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.onlineReconnectTimeout) {
      clearTimeout(this.onlineReconnectTimeout);
      this.onlineReconnectTimeout = null;
    }
    if (typeof window !== 'undefined' && this.onlineListenerAdded) {
      window.removeEventListener('online', this.handleOnline);
      this.onlineListenerAdded = false;
    }
    this.stopHeartbeat();

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.rejectAllPendingRequests(new Error('WebSocket disconnected'));

    this.setState('disconnected');
    this.reconnectAttempts = 0;
  }

  /**
   * Subscribe to guild streams
   */
  subscribe(guildIds: string[], enableUserStream: boolean = false): void {
    if (this.state !== 'connected') {
      console.warn('[WS] Cannot subscribe while not connected');
      return;
    }

    // Add to tracked subscriptions
    guildIds.forEach((id) => this.subscribedGuildIds.add(id));
    if (enableUserStream) {
      this.userStreamEnabled = true;
    }

    this.send({
      type: 'subscribe',
      guildIds,
      user: enableUserStream,
      log: this.logStreamEnabled
    });
  }

  /**
   * Unsubscribe from guild streams and/or user/log stream.
   */
  unsubscribe(
    guildIds: string[],
    disableUserStream: boolean = false,
    disableLogStream: boolean = false
  ): void {
    if (this.state !== 'connected') {
      console.warn('[WS] Cannot unsubscribe while not connected');
      return;
    }

    guildIds.forEach((id) => this.subscribedGuildIds.delete(id));
    if (disableUserStream) {
      this.userStreamEnabled = false;
    }
    if (disableLogStream) {
      this.logStreamEnabled = false;
    }

    this.send({
      type: 'unsubscribe',
      guildIds: Array.from(this.subscribedGuildIds),
      user: this.userStreamEnabled,
      log: this.logStreamEnabled
    });
  }

  /**
   * Enable log stream (owner-only). Sends subscribe with current guild/user state + log: true.
   */
  subscribeLog(): void {
    if (this.state !== 'connected') {
      console.warn('[WS] Cannot subscribe to log while not connected');
      return;
    }
    this.logStreamEnabled = true;
    this.send({
      type: 'subscribe',
      guildIds: Array.from(this.subscribedGuildIds),
      user: this.userStreamEnabled,
      log: true
    });
  }

  /**
   * Disable log stream. Sends unsubscribe with current guild/user state and log: true to clear log subscription.
   */
  unsubscribeLog(): void {
    if (this.state !== 'connected') {
      this.logStreamEnabled = false;
      return;
    }
    this.send({
      type: 'unsubscribe',
      guildIds: Array.from(this.subscribedGuildIds),
      user: this.userStreamEnabled,
      log: true
    });
    this.logStreamEnabled = false;
  }

  getSubscribedGuildIds(): string[] {
    return Array.from(this.subscribedGuildIds);
  }

  isUserStreamEnabled(): boolean {
    return this.userStreamEnabled;
  }

  isLogStreamEnabled(): boolean {
    return this.logStreamEnabled;
  }

  /**
   * Subscribe to collaboration rooms (generic entity-based)
   */
  collabSubscribe(targets: Array<{ entityType: string; entityId: string }>): void {
    if (this.state !== 'connected') {
      console.warn('[WS] Cannot subscribe to collaboration while not connected');
      return;
    }

    this.send({
      type: 'collab_subscribe',
      targets
    });
  }

  /**
   * Unsubscribe from collaboration rooms
   */
  collabUnsubscribe(targets: Array<{ entityType: string; entityId: string }>): void {
    if (this.state !== 'connected') {
      console.warn('[WS] Cannot unsubscribe from collaboration while not connected');
      return;
    }

    this.send({
      type: 'collab_unsubscribe',
      targets
    });
  }

  /**
   * Update presence in a collaboration room
   */
  updatePresence(entityType: string, entityId: string, status: 'active' | 'idle'): void {
    if (this.state !== 'connected') {
      console.warn('[WS] Cannot update presence while not connected');
      return;
    }

    this.send({
      type: 'collab_presence',
      entityType,
      entityId,
      status
    });
  }

  /**
   * Update cursor position in a collaboration room.
   * For structured fields (e.g. vcGroups) pass context: { vcGroupIndex?, roleId? }.
   */
  updateCursor(
    entityType: string,
    entityId: string,
    field: string,
    position: number,
    selectionStart: number,
    selectionEnd: number,
    context?: { vcGroupIndex?: number; roleId?: string }
  ): void {
    if (this.state !== 'connected') {
      console.warn('[WS] Cannot update cursor while not connected');
      return;
    }

    const msg: WSMessage = {
      type: 'collab_cursor',
      entityType,
      entityId,
      field,
      position,
      selectionStart,
      selectionEnd
    };
    if (context && (context.vcGroupIndex !== undefined || context.roleId !== undefined)) {
      msg.context = context;
      console.debug('[WS] collab_cursor with context', { field, context });
    }
    this.send(msg);
  }

  /**
   * Broadcast content for a field in a collaboration room (instant text sync)
   */
  updateContent(entityType: string, entityId: string, field: string, content: string): void {
    if (this.state !== 'connected') {
      console.warn('[WS] Cannot send content while not connected');
      return;
    }

    this.send({
      type: 'collab_content',
      entityType,
      entityId,
      field,
      content
    });
  }

  /**
   * Acquire a lock in a collaboration room
   */
  acquireLock(entityType: string, entityId: string, section: string, ttlMs: number = 30000): void {
    if (this.state !== 'connected') {
      console.warn('[WS] Cannot acquire lock while not connected');
      return;
    }

    this.send({
      type: 'collab_lock',
      entityType,
      entityId,
      section,
      ttlMs
    });
  }

  /**
   * Release a lock in a collaboration room
   */
  releaseLock(entityType: string, entityId: string, section: string): void {
    if (this.state !== 'connected') {
      console.warn('[WS] Cannot release lock while not connected');
      return;
    }

    this.send({
      type: 'collab_unlock',
      entityType,
      entityId,
      section
    });
  }

  /**
   * Register an event handler
   */
  onEvent(handler: EventHandler): () => void {
    this.eventHandlers.push(handler);
    // Return unsubscribe function
    return () => {
      this.eventHandlers = this.eventHandlers.filter((h) => h !== handler);
    };
  }

  /**
   * Register a connection state change handler
   */
  onStateChange(handler: StateChangeHandler): () => void {
    this.stateHandlers.push(handler);
    return () => {
      this.stateHandlers = this.stateHandlers.filter((h) => h !== handler);
    };
  }

  /**
   * Register an authentication error handler.
   * Fired when server rejects token during auth or mid-connection revalidation.
   */
  onAuthError(handler: AuthErrorHandler): () => void {
    this.authErrorHandlers.push(handler);
    return () => {
      this.authErrorHandlers = this.authErrorHandlers.filter((h) => h !== handler);
    };
  }

  /**
   * Get current connection state
   */
  getState(): WSConnectionState {
    return this.state;
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.state === 'connected';
  }

  async waitForConnected(timeoutMs: number = 10000): Promise<void> {
    if (this.isConnected()) return;

    await new Promise<void>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        unsubscribe();
        reject(new Error('WebSocket connection timeout'));
      }, timeoutMs);

      const unsubscribe = this.onStateChange((state) => {
        if (state === 'connected') {
          clearTimeout(timeoutId);
          unsubscribe();
          resolve();
        }
        if (state === 'error') {
          clearTimeout(timeoutId);
          unsubscribe();
          reject(new Error('WebSocket entered error state'));
        }
      });
    });
  }

  request<T = any>(
    action: string,
    payload: Record<string, any> = {},
    timeoutOrOptions: number | WSRequestOptions = 10000
  ): Promise<T> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || this.state !== 'connected') {
      return Promise.reject(new Error('WebSocket is not connected'));
    }

    const options =
      typeof timeoutOrOptions === 'number'
        ? { timeoutMs: timeoutOrOptions }
        : (timeoutOrOptions ?? {});
    const timeoutMs =
      typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 10000;
    let requestId =
      typeof options.requestId === 'string' && options.requestId.trim().length > 0
        ? options.requestId.trim()
        : `req_${Date.now()}_${++this.requestCounter}`;

    if (this.pendingRequests.has(requestId)) {
      requestId = `${requestId}_${++this.requestCounter}`;
    }

    return new Promise<T>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error(`WebSocket request timed out for action ${action}`));
      }, timeoutMs);

      this.pendingRequests.set(requestId, { resolve, reject, timeoutId });

      try {
        this.ws!.send(
          JSON.stringify({
            type: 'request',
            requestId,
            action,
            payload
          })
        );
      } catch (error) {
        clearTimeout(timeoutId);
        this.pendingRequests.delete(requestId);
        reject(error);
      }
    });
  }

  /**
   * Get the WebSocket URL (for debugging/singleton pattern)
   */
  getUrl(): string {
    return this.url;
  }

  private send(message: WSMessage): void {
    if (!this.ws || this.state !== 'connected') {
      console.warn('[WS] Cannot send message while not connected');
      return;
    }

    try {
      this.ws.send(JSON.stringify(message));
    } catch (error) {
      console.error('[WS] Failed to send message:', error);
    }
  }

  /**
   * Re-send current subscription state to the server (used after connect/reconnect).
   */
  private reapplySubscriptions(): void {
    if (this.state !== 'connected' || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return;
    }
    const guildIds = Array.from(this.subscribedGuildIds);
    if (guildIds.length > 0 || this.userStreamEnabled || this.logStreamEnabled) {
      this.send({
        type: 'subscribe',
        guildIds,
        user: this.userStreamEnabled,
        log: this.logStreamEnabled
      });
    }
  }

  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data);

      // Handle auth response
      if (message.type === 'auth_ok') {
        const wasConnected = this.state === 'connected';

        if (!wasConnected) {
          this.setState('connected');
          this.reconnectAttempts = 0;
          this.startHeartbeat();
          this.resolvePendingConnect();
          // Re-apply subscriptions so reconnect restores guild/user stream subscriptions
          this.reapplySubscriptions();
        }

        this.resolvePendingReauth();
        wsStore.setError(null);
        return;
      }

      // Server warns JWT is about to expire but socket remains valid for a grace window
      if (message.type === 'auth_expiring') {
        const graceMs = Number(message.data?.graceMs);
        const authError: WSAuthError = {
          code: 'AUTH_EXPIRED',
          message: message.data?.message || 'token expiring',
          expired: true,
          recoverable: true,
          graceMs: Number.isFinite(graceMs) && graceMs > 0 ? graceMs : undefined
        };

        console.warn('[WS] Auth expiring warning received:', authError);
        this.notifyAuthError(authError);
        return;
      }

      // Handle errors
      if (message.type === 'error') {
        const code = message.data?.code;
        const text = message.data?.message || code || 'WebSocket error';
        const lowerText = String(text).toLowerCase();
        const isAuthFailure = code === 'AUTH_FAILED' || code === 'AUTH_EXPIRED';
        const isExpired = code === 'AUTH_EXPIRED' || lowerText.includes('expired') || lowerText.includes('token expired');

        if (isAuthFailure) {
          this.suppressReconnect = true;
          this.shouldReconnect = false;
          if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
          }

          const authError: WSAuthError = {
            code: code || 'AUTH_FAILED',
            message: text,
            expired: isExpired,
            recoverable: false
          };

          console.error('[WS] Authentication failed:', authError);
          this.notifyAuthError(authError);
          this.rejectPendingConnect(new Error(text || 'WebSocket authentication failed'));
          this.rejectPendingReauth(new Error(text || 'WebSocket re-authentication failed'));
          this.setState('error');
          this.disconnect();
          return;
        }
        wsStore.setError(text);
        console.warn('[WS] Server error:', code, message.data?.message);
        return;
      }

      // Handle subscribe ack - sync state from server
      if (message.type === 'subscribe_ok') {
        const data = message.data;
        if (Array.isArray(data?.guildIds)) {
          this.subscribedGuildIds = new Set(data.guildIds);
        }
        if (typeof data?.user === 'boolean') {
          this.userStreamEnabled = data.user;
        }
        if (typeof data?.log === 'boolean') {
          this.logStreamEnabled = data.log;
        }
        wsStore.setSubscriptions(Array.from(this.subscribedGuildIds), this.userStreamEnabled);
        return;
      }

      // Handle unsubscribe ack - sync state from server
      if (message.type === 'unsubscribe_ok') {
        const data = message.data;
        if (Array.isArray(data?.guildIds)) {
          this.subscribedGuildIds = new Set(data.guildIds);
        }
        if (typeof data?.user === 'boolean') {
          this.userStreamEnabled = data.user;
        }
        if (typeof data?.log === 'boolean') {
          this.logStreamEnabled = data.log;
        }
        wsStore.setSubscriptions(Array.from(this.subscribedGuildIds), this.userStreamEnabled);
        return;
      }

      // Handle collaboration subscribe ack - sync accepted targets to store
      if (message.type === 'collab_subscribe_ok') {
        const targets = message.data?.targets;
        if (Array.isArray(targets)) {
          collaborationStore.setSubscribedTargets(
            targets.map((t: { entityType?: string; entityId?: string }) => ({
              entityType: t?.entityType ?? '',
              entityId: t?.entityId ?? ''
            }))
          );
        }
        return;
      }

      // Handle collaboration unsubscribe ack - sync remaining targets
      if (message.type === 'collab_unsubscribe_ok') {
        const targets = message.data?.targets;
        if (Array.isArray(targets)) {
          collaborationStore.setSubscribedTargets(
            targets.map((t: { entityType?: string; entityId?: string }) => ({
              entityType: t?.entityType ?? '',
              entityId: t?.entityId ?? ''
            }))
          );
        }
        return;
      }

      // Handle pong
      if (message.type === 'pong') {
        if (this.pongTimeout) {
          clearTimeout(this.pongTimeout);
          this.pongTimeout = null;
        }
        return;
      }

      // Handle server hello/handshake message
      if (message.type === 'hello') {
        return;
      }

      if (message.type === 'response') {
        this.handleResponse(message as WSResponseMessage);
        return;
      }

      // Handle events
      if (message.type === 'event') {
        this.eventHandlers.forEach((handler) => handler(message as WSEvent));
        return;
      }

      console.debug('[WS] Unhandled message type:', message.type);
    } catch (error) {
      console.error('[WS] Failed to parse message:', error);
    }
  }

  private handleClose(event: CloseEvent): void {
    console.warn('[WS] Connection closed', {
      code: event.code,
      reason: event.reason,
      wasClean: event.wasClean
    });
    this.rejectPendingConnect(new Error('[WS] Connection closed before authentication completed'));
    this.rejectPendingReauth(new Error('[WS] Connection closed before re-authentication completed'));
    this.rejectAllPendingRequests(new Error('[WS] Connection closed'));
    this.setState('disconnected');
    this.stopHeartbeat();

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }

    // Attempt reconnect with exponential backoff for unintentional closures
    if (this.suppressReconnect) {
      return;
    }

    if (this.shouldReconnect && this.reconnectAttempts < this.maxReconnectAttempts && this.jwt) {
      this.reconnectAttempts++;
      const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);

      this.reconnectTimeout = setTimeout(() => {
        this.connect(this.jwt!).catch((error) => {
          console.error('[WS] Reconnection failed:', error);
        });
      }, delay);
    } else if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('[WS] Max reconnection attempts reached');
      this.setState('error');
    }
  }

  private resolvePendingConnect(): void {
    this.pendingConnectResolve?.();
    this.pendingConnectResolve = null;
    this.pendingConnectReject = null;
  }

  private resolvePendingReauth(): void {
    this.pendingReauthResolve?.();
    this.pendingReauthResolve = null;
    this.pendingReauthReject = null;
  }

  private rejectPendingConnect(reason: any): void {
    this.pendingConnectReject?.(reason);
    this.pendingConnectResolve = null;
    this.pendingConnectReject = null;
  }

  private rejectPendingReauth(reason: any): void {
    this.pendingReauthReject?.(reason);
    this.pendingReauthResolve = null;
    this.pendingReauthReject = null;
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();

    this.pingInterval = setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN || this.state !== 'connected') {
        return;
      }

      try {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      } catch (error) {
        console.error('[WS] Failed to send ping:', error);
        return;
      }

      if (this.pongTimeout) {
        clearTimeout(this.pongTimeout);
      }

      this.pongTimeout = setTimeout(() => {
        console.warn('[WS] Pong timeout; closing socket to trigger reconnect');
        this.ws?.close();
      }, 10000);
    }, 15000);
  }

  private stopHeartbeat(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }

    if (this.pongTimeout) {
      clearTimeout(this.pongTimeout);
      this.pongTimeout = null;
    }
  }

  private setState(newState: WSConnectionState): void {
    if (this.state === newState) return;

    this.state = newState;
    wsStore.setConnectionState(newState);
    if (newState === 'connected') {
      wsStore.setError(null);
    }
    this.stateHandlers.forEach((handler) => handler(newState));
  }

  private notifyAuthError(error: WSAuthError): void {
    this.authErrorHandlers.forEach((handler) => {
      try {
        handler(error);
      } catch (handlerError) {
        console.error('[WS] Auth error handler threw:', handlerError);
      }
    });
  }

  private handleResponse(message: WSResponseMessage): void {
    const requestId = message.requestId;
    if (!requestId) {
      return;
    }

    const pending = this.pendingRequests.get(requestId);
    if (!pending) {
      return;
    }

    clearTimeout(pending.timeoutId);
    this.pendingRequests.delete(requestId);

    if (message.success) {
      pending.resolve(message.data);
      return;
    }

    const code = message.error?.code || 'REQUEST_FAILED';
    const msg = message.error?.message || `WebSocket request failed for action ${message.action || 'unknown'}`;
    const error = new Error(`${code}: ${msg}`) as Error & { code?: string };
    error.code = code;
    pending.reject(error);
  }

  private rejectAllPendingRequests(error: Error): void {
    for (const [requestId, pending] of this.pendingRequests.entries()) {
      clearTimeout(pending.timeoutId);
      pending.reject(error);
      this.pendingRequests.delete(requestId);
    }
  }
}

/**
 * Singleton instance
 */
let wsClientInstance: WebSocketClient | null = null;

export function getWSClient(apiBaseUrl: string): WebSocketClient {
  const resolvedUrl = resolveWebSocketURL(apiBaseUrl);

  // Reinitialize if URL changes (handles page reloads with different config)
  if (wsClientInstance && wsClientInstance.getUrl() !== resolvedUrl) {
    wsClientInstance.disconnect();
    wsClientInstance = null;
  }

  if (!wsClientInstance) {
    wsClientInstance = new WebSocketClient(apiBaseUrl);
  }
  return wsClientInstance;
}

export function getExistingWSClient(): WebSocketClient | null {
  return wsClientInstance;
}

export function resetWSClient(): void {
  if (wsClientInstance) {
    wsClientInstance.disconnect();
    wsClientInstance = null;
  }
}
