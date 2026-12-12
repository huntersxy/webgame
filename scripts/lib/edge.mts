import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

interface RemoteValue<T> {
  value?: T;
  type: string;
  description?: string;
}

interface ExceptionDetails {
  text: string;
  exception?: RemoteValue<unknown>;
}

interface BrowserEvents {
  'Runtime.consoleAPICalled': { type: string; args: RemoteValue<unknown>[] };
  'Runtime.exceptionThrown': { exceptionDetails: ExceptionDetails };
  'Log.entryAdded': { entry: { level: string; text: string } };
  'Network.responseReceived': { response: { url: string; status: number }; type: string };
  'DOMStorage.domStorageItemAdded': { key: string; newValue: string };
  'DOMStorage.domStorageItemUpdated': { key: string; newValue: string };
  'DOMStorage.domStorageItemRemoved': { key: string };
  'DOMStorage.domStorageItemsCleared': { storageId: object };
  'IndexedDB.databaseCreated': { databaseName: string };
  'IndexedDB.databaseUpdated': { databaseName: string };
  'IndexedDB.databaseDeleted': { databaseName: string };
  'Page.frameNavigated': { frame: { url: string; parentId?: string } };
  'Page.lifecycleEvent': { name: string };
  'Page.frameDetached': object;
  'Inspector.detached': object;
}

interface DebugTarget {
  type: string;
  webSocketDebuggerUrl?: string;
}

interface DebugMessage {
  id?: number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { message: string };
}

interface EdgeOptions {
  visible?: boolean;
  flags?: string[];
  timeout?: number;
}

async function pageSocket(profile: string, launchError: () => Error | undefined): Promise<WebSocket> {
  const deadline = Date.now() + 12_000;
  while (Date.now() < deadline) {
    const error = launchError();
    if (error) throw error;
    try {
      const activePort = await readFile(join(profile, 'DevToolsActivePort'), 'utf8');
      const port = Number(activePort.split(/\r?\n/, 1)[0]);
      if (port > 0) {
        const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1000) });
        const targets = (await response.json()) as DebugTarget[];
        const page = targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl);
        if (page?.webSocketDebuggerUrl) return new WebSocket(page.webSocketDebuggerUrl);
      }
    } catch {
      // Edge 启动时会先写端口文件，再开放调试接口。
    }
    await sleep(150);
  }
  throw new Error('Edge 调试端口未就绪');
}

export async function openEdge(url: string, { visible = false, flags = [], timeout = 8000 }: EdgeOptions = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'webgame-edge-'));
  const executable = process.env.EDGE_BIN || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const child = spawn(
    executable,
    [
      ...(visible ? [] : ['--headless=new']),
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      ...flags,
      url,
    ],
    { stdio: visible ? 'inherit' : 'ignore' },
  );

  let launchError: Error | undefined;
  let socket: WebSocket | undefined;
  child.on('error', (error) => {
    launchError = error;
  });

  async function close(): Promise<void> {
    socket?.close();
    if (child.exitCode === null && child.pid) child.kill();
    await sleep(300);
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // Windows 偶尔会短暂占用配置文件。
    }
  }

  let ws: WebSocket;
  try {
    ws = await pageSocket(profile, () => launchError);
    socket = ws;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Edge 调试连接超时')), timeout);
      ws.addEventListener(
        'open',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
      ws.addEventListener(
        'error',
        () => {
          clearTimeout(timer);
          reject(new Error('Edge 调试连接失败'));
        },
        { once: true },
      );
    });
  } catch (error) {
    await close();
    throw error;
  }

  let nextId = 0;
  const pending = new Map<number, (message: DebugMessage) => void>();
  const listeners = new Map<string, Array<(data: unknown) => void>>();
  ws.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data)) as DebugMessage;
    if (message.id !== undefined) pending.get(message.id)?.(message);
    if (message.method) for (const listener of listeners.get(message.method) ?? []) listener(message.params);
  });
  ws.addEventListener('close', () => {
    for (const listener of pending.values()) listener({ error: { message: 'Edge 调试连接已关闭' } });
  });

  function on<K extends keyof BrowserEvents>(method: K, listener: (data: BrowserEvents[K]) => void): void {
    const handlers = listeners.get(method) ?? [];
    handlers.push((data) => listener(data as BrowserEvents[K]));
    listeners.set(method, handlers);
  }

  function rpc<T = void>(method: string, params: object = {}, limit = timeout): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (ws.readyState !== WebSocket.OPEN) {
        reject(new Error('Edge 调试连接已关闭'));
        return;
      }
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} timeout`));
      }, limit);
      pending.set(id, (message) => {
        pending.delete(id);
        clearTimeout(timer);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result as T);
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate<T = unknown>(expression: string, limit?: number): Promise<T> {
    const result = await rpc<{ exceptionDetails?: ExceptionDetails; result: RemoteValue<T> }>(
      'Runtime.evaluate',
      { expression, returnByValue: true, awaitPromise: true },
      limit,
    );
    if (result.exceptionDetails) {
      const exception = result.exceptionDetails;
      throw new Error(exception.exception?.description ?? exception.text);
    }
    return result.result.value as T;
  }

  return { rpc, on, evaluate, close };
}
