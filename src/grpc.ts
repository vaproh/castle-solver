import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { loginWithBrowser } from './browser.js';
import type { LoginFn } from './run.js';
import type { BrowserOptions, LoginResult, Status } from './types.js';

function resolveProto(): string {
  const candidates = [
    // dist/cli.js -> package root/proto
    new URL('../proto/castle/v1/solver.proto', import.meta.url),
    // src/grpc.ts -> package root/proto
    new URL('../../proto/castle/v1/solver.proto', import.meta.url),
    // installed/run from the package root
    pathToFileURL(join(process.cwd(), 'proto/castle/v1/solver.proto')),
  ];
  for (const candidate of candidates) {
    const path = fileURLToPath(candidate);
    if (existsSync(path)) {
      return path;
    }
  }
  throw new Error('proto/castle/v1/solver.proto not found');
}

const packageDefinition = protoLoader.loadSync(resolveProto(), {
  keepCase: false,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});
const grpcObject = grpc.loadPackageDefinition(packageDefinition) as any;
const castle = grpcObject.castle.v1;

/** Service settings. */
export interface ServiceOptions {
  chromePath?: string;
  headless: boolean;
  proxy?: string;
  timeoutSeconds: number;
  workers: number;
  version: string;
  /** Test seam; defaults to the real browser. */
  login?: LoginFn;
}

/** Create the castle.v1.CastleSolver gRPC server. */
export function createServer(opts: ServiceOptions): grpc.Server {
  const server = new grpc.Server();
  const semaphore = new Semaphore(opts.workers);
  const loginFn = opts.login ?? loginWithBrowser;

  server.addService(castle.CastleSolver.service, {
    login: async (call: any, callback: any) => {
      const request = call.request;
      if (!request?.login || !request?.password) {
        callback({
          code: grpc.status.INVALID_ARGUMENT,
          message: 'login and password are required',
        });
        return;
      }

      await semaphore.acquire();
      try {
        const result = await loginFn(request.login, request.password, {
          chromePath: request.chromePath || opts.chromePath,
          headless: request.headed ? false : opts.headless,
          proxy: request.proxy || opts.proxy,
          timeoutMs: (Number(request.timeoutSeconds) || opts.timeoutSeconds) * 1000,
        });
        callback(null, {
          status: result.status,
          authToken: result.authToken ?? '',
          ct0: result.ct0 ?? '',
          twid: result.twid ?? '',
          message: result.message,
          snippet: result.snippet,
          elapsedMs: result.elapsedMs,
        });
      } catch (error) {
        callback({
          code: grpc.status.INTERNAL,
          message: error instanceof Error ? error.message : String(error),
        });
      } finally {
        semaphore.release();
      }
    },
    health: (_call: any, callback: any) => {
      callback(null, { status: 'ok', version: opts.version });
    },
  });
  return server;
}

/** Bind and start the server. Returns the bound port. */
export function startServer(server: grpc.Server, listen: string): Promise<number> {
  return new Promise((resolve, reject) => {
    server.bindAsync(listen, grpc.ServerCredentials.createInsecure(), (error, port) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(port);
    });
  });
}

/** A promise-based client for the service. */
export class SolverClient {
  private readonly client: any;

  constructor(address: string) {
    this.client = new castle.CastleSolver(address, grpc.credentials.createInsecure());
  }

  login(login: string, password: string, opts: BrowserOptions): Promise<LoginResult> {
    return new Promise((resolve, reject) => {
      this.client.login(
        {
          login,
          password,
          headed: !opts.headless,
          chromePath: opts.chromePath ?? '',
          proxy: opts.proxy ?? '',
          timeoutSeconds: opts.timeoutMs ? Math.ceil(opts.timeoutMs / 1000) : 0,
        },
        (error: Error | null, response: any) => {
          if (error) {
            reject(error);
            return;
          }
          resolve({
            status: response.status as Status,
            authToken: response.authToken || undefined,
            ct0: response.ct0 || undefined,
            twid: response.twid || undefined,
            message: response.message || '',
            snippet: response.snippet || '',
            elapsedMs: Number(response.elapsedMs) || 0,
          });
        },
      );
    });
  }

  health(): Promise<{ status: string; version: string }> {
    return new Promise((resolve, reject) => {
      this.client.health({}, (error: Error | null, response: any) => {
        if (error) {
          reject(error);
          return;
        }
        resolve({ status: response.status, version: response.version });
      });
    });
  }

  close(): void {
    this.client.close();
  }
}

class Semaphore {
  private available: number;
  private readonly waiters: Array<() => void> = [];

  constructor(size: number) {
    this.available = Math.max(1, size);
  }

  async acquire(): Promise<void> {
    if (this.available > 0) {
      this.available--;
      return;
    }
    await new Promise<void>((resolve) => this.waiters.push(resolve));
  }

  release(): void {
    const next = this.waiters.shift();
    if (next) {
      next();
      return;
    }
    this.available++;
  }
}
