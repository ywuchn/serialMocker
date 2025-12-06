interface Message {
  timestamp: string;
  type: "send" | "receive" | "system";
  data: string;
}

interface MessageConfig {
  enabled: boolean;
  time_ms: number;
  is_repeat: boolean;
  interval_ms: number;
  data: string;
}

interface ClientMessage {
  type: string;
  id: string;
  [key: string]: any;
}

interface ServerMessage {
  id?: string;
  type: string;
  success?: boolean;
  data?: any;
  error?: string;
  timestamp?: string;
  raw?: number[];
}

let messages: Message[] = [];
let isPortOpen = false;
let isSending = false;
let configs: MessageConfig[] = [];

// WebSocket connection
let ws: WebSocket | null = null;
let pendingRequests = new Map<string, { resolve: (value: any) => void; reject: (error: any) => void }>();
let requestIdCounter = 0;

// DOM elements
const portSelect = document.getElementById("port-select") as HTMLSelectElement;
const baudRateSelect = document.getElementById("baud-rate") as HTMLSelectElement;
const dataBitsSelect = document.getElementById("data-bits") as HTMLSelectElement;
const paritySelect = document.getElementById("parity") as HTMLSelectElement;
const stopBitsSelect = document.getElementById("stop-bits") as HTMLSelectElement;
const openBtn = document.getElementById("open-btn") as HTMLButtonElement;
const configBtn = document.getElementById("config-btn") as HTMLButtonElement;
const sendBtn = document.getElementById("send-btn") as HTMLButtonElement;
const saveBtn = document.getElementById("save-btn") as HTMLButtonElement;
const messagesDiv = document.getElementById("messages") as HTMLDivElement;
const configDialog = document.getElementById("config-dialog") as HTMLDialogElement;
const configTableBody = document.getElementById("config-table-body") as HTMLTableSectionElement;
const addConfigBtn = document.getElementById("add-config-btn") as HTMLButtonElement;
const configOkBtn = document.getElementById("config-ok-btn") as HTMLButtonElement;
const configCancelBtn = document.getElementById("config-cancel-btn") as HTMLButtonElement;
const configSaveBtn = document.getElementById("config-save-btn") as HTMLButtonElement;
const configLoadBtn = document.getElementById("config-load-btn") as HTMLButtonElement;

// WebSocket functions
function connectWebSocket(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      resolve();
      return;
    }

    ws = new WebSocket("ws://127.0.0.1:8765");

    ws.onopen = () => {
      console.log("WebSocket connected");
      resolve();
    };

    ws.onmessage = (event) => {
      try {
        const msg: ServerMessage = JSON.parse(event.data);
        handleServerMessage(msg);
      } catch (e) {
        console.error("Failed to parse server message:", e);
      }
    };

    ws.onerror = (error) => {
      console.error("WebSocket error:", error);
      reject(error);
    };

    ws.onclose = () => {
      console.log("WebSocket closed, reconnecting...");
      ws = null;
      setTimeout(() => {
        connectWebSocket().catch(console.error);
      }, 1000);
    };
  });
}

function handleServerMessage(msg: ServerMessage) {
  if (msg.id && pendingRequests.has(msg.id)) {
    // This is a response to a request
    const { resolve, reject } = pendingRequests.get(msg.id)!;
    pendingRequests.delete(msg.id);

    if (msg.type === "response") {
      if (msg.success) {
        resolve(msg.data);
      } else {
        reject(new Error(msg.error || "Unknown error"));
      }
    }
  } else if (msg.type === "serial-receive" || msg.type === "serial-send") {
    // This is an event
    addMessage({
      timestamp: msg.timestamp || new Date().toISOString(),
      type: msg.type === "serial-send" ? "send" : "receive",
      data: msg.data || "",
    });
  }
}

function sendRequest(message: ClientMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      connectWebSocket()
        .then(() => sendRequest(message))
        .then(resolve)
        .catch(reject);
      return;
    }

    const id = `req_${++requestIdCounter}_${Date.now()}`;
    message.id = id;

    pendingRequests.set(id, { resolve, reject });

    try {
      ws.send(JSON.stringify(message));
    } catch (e) {
      pendingRequests.delete(id);
      reject(e);
    }
  });
}

// Initialize
async function init() {
  await connectWebSocket();
  await refreshPorts();
  loadConfigsFromStorage();
  
  // Event listeners
  openBtn.addEventListener("click", handleOpenPort);
  configBtn.addEventListener("click", () => configDialog.showModal());
  sendBtn.addEventListener("click", handleSend);
  saveBtn.addEventListener("click", handleSaveMessages);
  addConfigBtn.addEventListener("click", addConfigRow);
  configOkBtn.addEventListener("click", handleConfigOk);
  configCancelBtn.addEventListener("click", () => configDialog.close());
  configSaveBtn.addEventListener("click", handleConfigSave);
  configLoadBtn.addEventListener("click", handleConfigLoad);
  
  // Check port status periodically
  setInterval(async () => {
    try {
      const open = await sendRequest({ type: "is_port_open", id: "" });
      if (open !== isPortOpen) {
        isPortOpen = open;
        updateUI();
      }
    } catch (e) {
      console.error("Failed to check port status:", e);
    }

    try {
      const sending = await sendRequest({ type: "is_sending", id: "" });
      if (sending !== isSending) {
        isSending = sending;
        updateUI();
      }
    } catch (e) {
      console.error("Failed to check sending status:", e);
    }
  }, 100);
}

async function refreshPorts() {
  try {
    const ports = await sendRequest({ type: "list_ports", id: "" });
    portSelect.innerHTML = '<option value="">选择串口</option>';
    ports.forEach((port: string) => {
      const option = document.createElement("option");
      option.value = port;
      option.textContent = port;
      portSelect.appendChild(option);
    });
  } catch (error) {
    console.error("Failed to list ports:", error);
  }
}

async function handleOpenPort() {
  if (isPortOpen) {
    try {
      await sendRequest({ type: "close_port", id: "" });
      addMessage({
        timestamp: new Date().toISOString(),
        type: "system",
        data: "串口已关闭",
      });
    } catch (error) {
      console.error("Failed to close port:", error);
    }
  } else {
    const portName = portSelect.value;
    if (!portName) {
      alert("请选择串口");
      return;
    }
    
    try {
      const baudRate = parseInt(baudRateSelect.value);
      const dataBits = parseInt(dataBitsSelect.value);
      const parity = paritySelect.value;
      const stopBits = parseInt(stopBitsSelect.value);
      
      await sendRequest({
        type: "open_port",
        id: "",
        port_name: portName,
        baud_rate: baudRate,
        data_bits: dataBits,
        parity: parity,
        stop_bits: stopBits,
      });
      
      addMessage({
        timestamp: new Date().toISOString(),
        type: "system",
        data: `串口已打开: ${portName}`,
      });
    } catch (error) {
      alert(`打开串口失败: ${error}`);
    }
  }
}

async function handleSend() {
  if (isSending) {
    try {
      await sendRequest({ type: "stop_sending", id: "" });
      addMessage({
        timestamp: new Date().toISOString(),
        type: "system",
        data: "发送已停止",
      });
    } catch (error) {
      console.error("Failed to stop sending:", error);
    }
  } else {
    if (!isPortOpen) {
      alert("请先打开串口");
      return;
    }
    
    const enabledConfigs = configs.filter((c) => c.enabled);
    if (enabledConfigs.length === 0) {
      alert("请先配置发送消息");
      return;
    }
    
    try {
      const regularConfigs = enabledConfigs
        .filter((c) => !c.is_repeat)
        .map((c) => ({
          enabled: true,
          time_ms: c.time_ms,
          data: c.data,
        }));
      
      const repeatConfigs = enabledConfigs
        .filter((c) => c.is_repeat && c.interval_ms > 0)
        .map((c) => ({
          enabled: true,
          start_time_ms: c.time_ms,
          interval_ms: c.interval_ms,
          data: c.data,
        }));
      
      await sendRequest({
        type: "start_sending",
        id: "",
        configs: regularConfigs,
        repeat_configs: repeatConfigs,
      });
      
      addMessage({
        timestamp: new Date().toISOString(),
        type: "system",
        data: "开始发送",
      });
    } catch (error) {
      alert(`发送失败: ${error}`);
    }
  }
}

function updateUI() {
  openBtn.textContent = isPortOpen ? "关闭" : "打开";
  openBtn.disabled = isSending;
  portSelect.disabled = isPortOpen || isSending;
  baudRateSelect.disabled = isPortOpen || isSending;
  dataBitsSelect.disabled = isPortOpen || isSending;
  paritySelect.disabled = isPortOpen || isSending;
  stopBitsSelect.disabled = isPortOpen || isSending;
  sendBtn.textContent = isSending ? "停止" : "发送";
  sendBtn.disabled = !isPortOpen;
}

function addMessage(message: Message) {
  messages.push(message);
  renderMessages();
}

function renderMessages() {
  if (!messagesDiv) {
    console.error("messagesDiv not found!");
    return;
  }
  
  messagesDiv.innerHTML = "";
  messages.forEach((msg) => {
    const div = document.createElement("div");
    div.className = `message message-${msg.type}`;
    
    // Parse timestamp - handle both ISO format and custom format
    let timeStr = msg.timestamp;
    try {
      // Try to parse as Date first
      const date = new Date(msg.timestamp);
      if (!isNaN(date.getTime())) {
        const hours = date.getHours().toString().padStart(2, "0");
        const minutes = date.getMinutes().toString().padStart(2, "0");
        const seconds = date.getSeconds().toString().padStart(2, "0");
        const milliseconds = date.getMilliseconds().toString().padStart(3, "0");
        timeStr = `${hours}:${minutes}:${seconds}.${milliseconds}`;
      } else {
        // If parsing fails, use the timestamp as-is
        timeStr = msg.timestamp;
      }
    } catch (e) {
      // If error, use timestamp as-is
      timeStr = msg.timestamp;
    }
    
    div.innerHTML = `
      <span class="timestamp">${timeStr}</span>
      <span class="type">[${msg.type === "send" ? "发送" : msg.type === "receive" ? "接收" : "系统"}]</span>
      <span class="data">${msg.data}</span>
    `;
    messagesDiv.appendChild(div);
  });
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

async function handleSaveMessages() {
  const filePath = prompt("请输入保存路径（包含文件名）:", "messages.txt");
  if (!filePath) return;
  
  try {
    await sendRequest({
      type: "save_messages",
      id: "",
      messages: messages.map((msg) => ({
        timestamp: msg.timestamp,
        type: msg.type,
        data: msg.data,
      })),
      path: filePath,
    });
    alert("保存成功");
  } catch (error) {
    console.error("Failed to save messages:", error);
    alert(`保存失败: ${error}`);
  }
}

function loadConfigsFromStorage() {
  const saved = localStorage.getItem("serialmocker_configs");
  if (saved) {
    try {
      configs = JSON.parse(saved);
    } catch (e) {
      configs = [];
    }
  }
  renderConfigTable();
}

function saveConfigsToStorage() {
  localStorage.setItem("serialmocker_configs", JSON.stringify(configs));
}

function renderConfigTable() {
  configTableBody.innerHTML = "";
  configs.forEach((config, index) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td><input type="checkbox" ${config.enabled ? "checked" : ""} data-index="${index}" data-field="enabled"></td>
      <td><input type="number" value="${config.time_ms}" data-index="${index}" data-field="time_ms" min="0"></td>
      <td><input type="checkbox" ${config.is_repeat ? "checked" : ""} data-index="${index}" data-field="is_repeat"></td>
      <td><input type="number" value="${config.interval_ms}" data-index="${index}" data-field="interval_ms" min="1" ${!config.is_repeat ? "disabled" : ""}></td>
      <td><input type="text" value="${config.data}" data-index="${index}" data-field="data" placeholder="01 02 03 FF"></td>
      <td><button class="delete-btn" data-index="${index}">删除</button></td>
    `;
    configTableBody.appendChild(row);
    
    // Add event listeners
    row.querySelectorAll("input").forEach((input) => {
      input.addEventListener("change", (e) => {
        const target = e.target as HTMLInputElement;
        const index = parseInt(target.dataset.index!);
        const field = target.dataset.field!;
        
        if (field === "enabled" || field === "is_repeat") {
          (configs[index] as any)[field] = (target as HTMLInputElement).checked;
        } else if (field === "time_ms" || field === "interval_ms") {
          (configs[index] as any)[field] = parseInt(target.value) || 0;
        } else {
          (configs[index] as any)[field] = target.value;
        }
        
        if (field === "is_repeat") {
          const intervalInput = row.querySelector('[data-field="interval_ms"]') as HTMLInputElement;
          intervalInput.disabled = !(target as HTMLInputElement).checked;
        }
      });
    });
    
    row.querySelector(".delete-btn")?.addEventListener("click", () => {
      configs.splice(index, 1);
      renderConfigTable();
    });
  });
}

function addConfigRow() {
  configs.push({
    enabled: true,
    time_ms: 0,
    is_repeat: false,
    interval_ms: 1000,
    data: "",
  });
  renderConfigTable();
}

function handleConfigOk() {
  saveConfigsToStorage();
  configDialog.close();
}

async function handleConfigSave() {
  const format = confirm("选择 JSON 格式？(确定=JSON, 取消=TXT)") ? "json" : "txt";
  const defaultName = format === "json" ? "config.json" : "config.txt";
  const filePath = prompt("请输入保存路径（包含文件名）:", defaultName);
  if (!filePath) return;
  
  try {
    await sendRequest({
      type: "save_config_file",
      id: "",
      configs: configs
        .filter((c) => !c.is_repeat && c.enabled)
        .map((c) => ({
          enabled: true,
          time_ms: c.time_ms,
          data: c.data,
        })),
      repeat_configs: configs
        .filter((c) => c.is_repeat && c.enabled && c.interval_ms > 0)
        .map((c) => ({
          enabled: true,
          start_time_ms: c.time_ms,
          interval_ms: c.interval_ms,
          data: c.data,
        })),
      path: filePath,
    });
    alert("保存成功");
  } catch (error) {
    alert(`保存失败: ${error}`);
  }
}

async function handleConfigLoad() {
  if (!confirm("加载配置将替换当前配置，是否继续？")) {
    return;
  }
  
  try {
    const filePath = prompt("请输入配置文件路径:", "config.json");
    if (!filePath) return;

    const configFile = await sendRequest({
      type: "load_config_file",
      id: "",
      path: filePath,
    });
    
    configs = [];
    
    // Load regular configs
    if (configFile.configs) {
      configFile.configs.forEach((c: any) => {
        configs.push({
          enabled: c.enabled !== false,
          time_ms: c.time_ms || 0,
          is_repeat: false,
          interval_ms: 1000,
          data: c.data || "",
        });
      });
    }
    
    // Load repeat configs
    if (configFile.repeat_configs) {
      configFile.repeat_configs.forEach((c: any) => {
        configs.push({
          enabled: c.enabled !== false,
          time_ms: c.start_time_ms || 0,
          is_repeat: true,
          interval_ms: c.interval_ms || 1000,
          data: c.data || "",
        });
      });
    }
    
    renderConfigTable();
    saveConfigsToStorage();
    alert("加载成功");
  } catch (error) {
    alert(`加载失败: ${error}`);
  }
}

init();
