export async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const response = await fetch(path, { ...options, headers });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed');
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

export function adminHeaders() {
  const token = localStorage.getItem('gramo_admin_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function adminApi(path, options = {}) {
  return api(path, { ...options, headers: { ...adminHeaders(), ...(options.headers || {}) } });
}
