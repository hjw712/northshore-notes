// 北岸随笔 · API 客户端
const API_BASE = '/api';

async function apiGet(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `请求失败（${res.status}）`);
  return data;
}

async function apiPost(path, body, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `请求失败（${res.status}）`);
  return data;
}

async function apiPut(path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `请求失败（${res.status}）`);
  return data;
}

async function apiDelete(path) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `请求失败（${res.status}）`);
  return data;
}

// 上传文件（multipart/form-data）。不要手动设置 Content-Type，
// 浏览器需要自行生成带 boundary 的请求头。
async function apiUpload(path, file, fieldName = 'file', extra = {}) {
  const form = new FormData();
  form.append(fieldName, file, file.name);
  Object.keys(extra).forEach((k) => form.append(k, extra[k]));
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `上传失败（${res.status}）`);
  return data;
}

window.BlogAPI = { apiGet, apiPost, apiPut, apiDelete, apiUpload };
