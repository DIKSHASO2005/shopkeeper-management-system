import { ChildProcess, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';

const MONGOD_CANDIDATES = [
  process.env.MONGOD_PATH,
  'C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe',
  'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe',
  'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe',
].filter((p): p is string => Boolean(p));

function findMongodBinary(): string {
  for (const candidate of MONGOD_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('mongod.exe not found. Set MONGOD_PATH or TEST_MONGODB_URI.');
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close();
        reject(new Error('Failed to allocate free port'));
        return;
      }
      const port = addr.port;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

function waitForPort(port: number, timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const sock = new net.Socket();
      sock.setTimeout(500);
      sock.once('connect', () => {
        sock.destroy();
        resolve();
      });
      sock.once('error', () => {
        sock.destroy();
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for mongod on port ${port}`));
        } else {
          setTimeout(attempt, 200);
        }
      });
      sock.once('timeout', () => {
        sock.destroy();
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for mongod on port ${port}`));
        } else {
          setTimeout(attempt, 200);
        }
      });
      sock.connect(port, '127.0.0.1');
    };
    attempt();
  });
}

export interface TestMongoHandle {
  uri: string;
  stop: () => Promise<void>;
}

export async function startTestMongoReplicaSet(): Promise<TestMongoHandle> {
  if (process.env.TEST_MONGODB_URI) {
    return {
      uri: process.env.TEST_MONGODB_URI,
      stop: async () => {},
    };
  }

  const mongodPath = findMongodBinary();
  const port = await getFreePort();
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sms-mongo-rs-'));

  const child: ChildProcess = spawn(
    mongodPath,
    [
      '--dbpath',
      dbDir,
      '--port',
      String(port),
      '--bind_ip',
      '127.0.0.1',
      '--replSet',
      'rs0',
      '--quiet',
    ],
    { stdio: 'ignore' }
  );

  await waitForPort(port);

  // Initiate single-node replica set via directConnection
  const directUri = `mongodb://127.0.0.1:${port}/admin?directConnection=true`;
  const initConn = await mongoose.createConnection(directUri).asPromise();
  try {
    await initConn.db!.admin().command({
      replSetInitiate: {
        _id: 'rs0',
        members: [{ _id: 0, host: `127.0.0.1:${port}` }],
      },
    });
  } catch {
    // ignore if already initiated
  }

  // Wait for node to become writable primary
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const hello = await initConn.db!.admin().command({ hello: 1 });
    if (hello.isWritablePrimary) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  await initConn.close();

  const uri = `mongodb://127.0.0.1:${port}/shopkeeper_ms_test?replicaSet=rs0`;

  return {
    uri,
    stop: async () => {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      child.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 400));
      try {
        fs.rmSync(dbDir, { recursive: true, force: true });
      } catch {
        // ignore Windows file lock cleanup race
      }
    },
  };
}
