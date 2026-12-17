import { readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import pkg from '../../../package.json' with { type: 'json' };
import { meshyKey } from './env.mjs';

const API = 'https://api.meshy.ai/openapi/v2';
const REQUEST_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 2_000;
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
export const USER_AGENT = `world-of-claudecraft/${pkg.version}`;

async function request(path, { body, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const headers = { Authorization: `Bearer ${meshyKey()}`, 'User-Agent': USER_AGENT };
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    const code = error?.error?.code ?? error?.code;
    throw new Error(`Meshy ${path}: HTTP ${res.status}${code ? ` (${code})` : ''}`);
  }
  const seconds = Number(res.headers.get('Retry-After'));
  return {
    task: await res.json(),
    retryMs: seconds > 0 ? seconds * 1000 : POLL_INTERVAL_MS,
  };
}

function taskPath(id) {
  return `/tasks/${encodeURIComponent(id)}`;
}

export async function getTask(id, options) {
  return (await request(taskPath(id), options)).task;
}

export async function pollTask(
  id,
  { timeoutMs = 10 * 60_000, onProgress, initialDelayMs = 0 } = {},
) {
  const deadline = Date.now() + timeoutMs;
  let retryMs = initialDelayMs;
  while (true) {
    if (retryMs >= deadline - Date.now()) {
      throw new Error(`Meshy task ${id} timed out; resume with the same job`);
    }
    if (retryMs) await delay(retryMs);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error(`Meshy task ${id} timed out; resume with the same job`);
    const response = await request(taskPath(id), {
      timeoutMs: Math.min(remaining, REQUEST_TIMEOUT_MS),
    });
    const { task } = response;
    onProgress?.(task.progress ?? 0, task.status);
    if (task.status === 'SUCCEEDED') return task;
    if (task.status !== 'PENDING' && task.status !== 'IN_PROGRESS') {
      const detail = task.task_error?.message;
      throw new Error(
        `Meshy task ${id}: ${task.status ?? 'missing status'}${detail ? ` (${detail})` : ''}`,
      );
    }
    retryMs = response.retryMs;
  }
}

async function imageUrl(image) {
  if (/^https?:\/\//i.test(image)) return image;
  const mime = MIME[extname(image).toLowerCase()];
  if (!mime) throw new Error('Meshy needs a PNG or JPEG image file or a public HTTP(S) image URL');
  return `data:${mime};base64,${(await readFile(image)).toString('base64')}`;
}

export async function generateModel({
  image,
  faceLimit = 8000,
  shouldTexture = true,
  onTaskCreated,
  onProgress,
}) {
  if (!Number.isInteger(faceLimit) || faceLimit < 100 || faceLimit > 300_000) {
    throw new Error('Meshy --faces must be an integer from 100 to 300000');
  }
  const { task, retryMs } = await request('/image-to-3d', {
    body: {
      image_url: await imageUrl(image),
      ai_model: 'latest',
      pose_mode: 't-pose',
      should_remesh: true,
      target_polycount: faceLimit,
      target_formats: ['glb'],
      should_texture: shouldTexture,
      ...(shouldTexture ? { texture_model: 'meshy-7' } : {}),
    },
  });
  if (!task.id) throw new Error('Meshy did not return an image-to-3D task ID');
  onTaskCreated?.(task.id);
  return {
    taskId: task.id,
    task: await pollTask(task.id, { onProgress, initialDelayMs: retryMs }),
  };
}

export async function downloadGlb(task, dest) {
  const url = task.output?.model_urls?.glb;
  if (!url) throw new Error('Meshy task did not return a GLB');
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Meshy GLB download failed (HTTP ${res.status})`);
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
}
