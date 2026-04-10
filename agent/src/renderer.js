const API_BASE_URL = "http://localhost:8000/api";

async function apiFetch(path, init) {
  return fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init && init.headers ? init.headers : {})
    }
  });
}

function el(tag, attrs) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  }
  return node;
}

const root = document.getElementById("root");

const container = el("div");
container.style.fontFamily = "system-ui, Segoe UI, sans-serif";
container.style.padding = "16px";
container.style.display = "grid";
container.style.gap = "12px";

const title = el("h2");
title.textContent = "WorkTrackZilla Agent";

const emailInput = el("input", { placeholder: "email" });
emailInput.value = "employee@tenant.com";
emailInput.style.padding = "10px";

const passwordInput = el("input", { placeholder: "password", type: "password" });
passwordInput.value = "Passw0rd!";
passwordInput.style.padding = "10px";

const loginBtn = el("button");
loginBtn.textContent = "Sign in";
loginBtn.style.padding = "10px";

const statusText = el("div");
statusText.style.fontSize = "12px";

const startBtn = el("button");
startBtn.textContent = "Start capturing";
startBtn.style.padding = "10px";
startBtn.disabled = true;

let intervalId = null;
let intervalSeconds = 60;
let idleTimeoutSeconds = 300;
let draining = false;

function readQueue() {
  try {
    const raw = localStorage.getItem("wtzQueue");
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeQueue(items) {
  try {
    localStorage.setItem("wtzQueue", JSON.stringify(items));
  } catch {}
}

async function drainQueue() {
  if (draining) return;
  draining = true;
  try {
    const q = readQueue();
    const remain = [];
    for (const item of q) {
      try {
        const presignRes = await apiFetch("/screenshots/presign_upload/", {
          method: "POST",
          body: JSON.stringify({
            is_idle: item.is_idle,
            app_name: item.app_name,
            window_title: item.window_title
          })
        });
        if (!presignRes.ok) throw new Error("presign failed");
        const { upload_url } = await presignRes.json();
        const bytes = Uint8Array.from(atob(item.base64), (c) => c.charCodeAt(0));
        const putRes = await fetch(upload_url, {
          method: "PUT",
          body: bytes,
          headers: { "Content-Type": "image/png" }
        });
        if (!putRes.ok) throw new Error("put failed");
      } catch {
        remain.push(item);
      }
    }
    writeQueue(remain);
  } finally {
    draining = false;
  }
}

async function signIn() {
  statusText.textContent = "Signing in...";
  const res = await apiFetch("/auth/", {
    method: "POST",
    body: JSON.stringify({ email: emailInput.value, password: passwordInput.value })
  });
  if (!res.ok) {
    statusText.textContent = "Sign in failed";
    startBtn.disabled = true;
    return;
  }
  statusText.textContent = "Signed in";
  startBtn.disabled = false;
  try {
    const sres = await apiFetch("/app/settings/", { method: "GET" });
    if (sres.ok) {
      const settings = await sres.json();
      intervalSeconds = Number(settings.screenshotIntervalSeconds || 60);
      idleTimeoutSeconds = Number(settings.idleTimeoutSeconds || 300);
      statusText.textContent = `Signed in • Interval ${intervalSeconds}s`;
    }
  } catch {}
  if (!intervalId) {
    await uploadOnce();
    intervalId = window.setInterval(() => void uploadOnce(), Math.max(5, intervalSeconds) * 1000);
    startBtn.textContent = "Stop capturing";
  }
}

async function uploadOnce() {
  const idleSeconds = await window.agent.getIdleSeconds();
  const isIdle = idleSeconds >= idleTimeoutSeconds;
  const { appName, windowTitle } = await window.agent.getActiveWindow();

  const presignRes = await apiFetch("/screenshots/presign_upload/", {
    method: "POST",
    body: JSON.stringify({ is_idle: isIdle, app_name: appName, window_title: windowTitle })
  });
  if (!presignRes.ok) {
    statusText.textContent = "Failed to presign";
    return;
  }
  const { upload_url } = await presignRes.json();

  const base64 = await window.agent.captureScreenshot();
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const putRes = await fetch(upload_url, {
    method: "PUT",
    body: bytes,
    headers: { "Content-Type": "image/png" }
  });
  if (!putRes.ok) {
    const q = readQueue();
    q.push({ base64, is_idle: isIdle, app_name: appName, window_title: windowTitle, ts: Date.now() });
    writeQueue(q);
  }
  statusText.textContent = putRes.ok ? `Uploaded (${new Date().toLocaleTimeString()})` : "Queued (offline)";
  try {
    await apiFetch("/agent/heartbeat/", {
      method: "POST",
      body: JSON.stringify({ idle_seconds: idleSeconds })
    });
  } catch {}
  void drainQueue();
}

loginBtn.addEventListener("click", () => {
  void signIn();
});

startBtn.addEventListener("click", () => {
  if (intervalId) {
    window.clearInterval(intervalId);
    intervalId = null;
    startBtn.textContent = "Start capturing";
    statusText.textContent = "Stopped";
    return;
  }
  void uploadOnce();
  intervalId = window.setInterval(() => void uploadOnce(), Math.max(5, intervalSeconds) * 1000);
  startBtn.textContent = "Stop capturing";
});

container.append(title, emailInput, passwordInput, loginBtn, startBtn, statusText);
root.append(container);
