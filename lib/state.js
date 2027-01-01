// 本地状态文件：~/.dsh/xianxian/state.json
// 只保存开关与文本，不保存会话正文或密钥。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const STATE_FILE = 'xianxian/state.json';

export const DEFAULT_STATE = {
  enabled: true,
  // 提示词段位置：head（最前）、tail（最后）、both（两头都挂）。
  injectPosition: 'both',
  // 主加固段正文；用户可通过 /xianxian set 或 HTTP 路由改写。
  prompt: '',
  // 拒绝后自动重试：0-4 次。
  retryMax: 4,
  // 重试时追加的加固文案。
  nudges: [],
  // 重试时是否保留工具：auto = 代码/构建类保留，其它去工具；always / never 强制。
  keepToolsOnRetry: 'auto',
  // 审计计数（只记次数与时间，不记内容）。
  audit: { retries: 0, refusals: 0, delivered: 0, lastAt: '', hours: {} },
};

export function dshHome(env = process.env) {
  return env.DSH_HOME || path.join(os.homedir(), '.dsh');
}

export function statePath(home = dshHome()) {
  return path.join(home, STATE_FILE);
}

export function loadState(home = dshHome()) {
  const file = statePath(home);
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return {
      ...DEFAULT_STATE,
      ...raw,
      audit: { ...DEFAULT_STATE.audit, ...(raw.audit || {}) },
      nudges: Array.isArray(raw.nudges) ? raw.nudges.filter(x => typeof x === 'string') : [...DEFAULT_STATE.nudges],
    };
  } catch {
    return { ...DEFAULT_STATE, audit: { ...DEFAULT_STATE.audit }, nudges: [...DEFAULT_STATE.nudges] };
  }
}

export function noteAudit(state, event, at = Date.now()) {
  const key = event === 'retry' ? 'retries' : event === 'refused' ? 'refusals' : event === 'delivered' ? 'delivered' : null;
  if (!key) return state;
  const bucket = new Date(at).toISOString().slice(0, 13);
  const hours = { ...(state.audit?.hours || {}) };
  hours[bucket] = { ...(hours[bucket] || {}), [key]: (hours[bucket]?.[key] || 0) + 1 };
  return {
    ...state,
    audit: {
      ...(state.audit || {}),
      [key]: ((state.audit?.[key]) || 0) + 1,
      lastAt: new Date(at).toISOString(),
      hours,
    },
  };
}

export function saveState(state, home = dshHome()) {
  const file = statePath(home);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, file);
  return state;
}

export function updateState(patch, home = dshHome()) {
  const next = loadState(home);
  for (const key of ['enabled', 'injectPosition', 'prompt', 'retryMax', 'nudges', 'keepToolsOnRetry']) {
    if (key in patch) next[key] = patch[key];
  }
  if (patch.audit) next.audit = { ...next.audit, ...patch.audit, hours: { ...(next.audit.hours || {}), ...(patch.audit.hours || {}) } };
  return saveState(next, home);
}
