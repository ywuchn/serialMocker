import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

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

let messages: Message[] = [];
let isPortOpen = false;
let isSending = false;
let configs: MessageConfig[] = [];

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

// Initialize
async function init() {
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
  
  // Listen to serial events
  try {
    await listen("serial-send", (event: any) => {
      addMessage({
        timestamp: event.payload?.timestamp || new Date().toISOString(),
        type: "send",
        data: event.payload?.data || "",
      });
    });
  } catch (err) {
    console.error("Failed to listen to serial-send:", err);
  }
  
  try {
    await listen("serial-receive", (event: any) => {
      addMessage({
        timestamp: event.payload?.timestamp || new Date().toISOString(),
        type: "receive",
        data: event.payload?.data || "",
      });
    });
  } catch (err) {
    console.error("Failed to listen to serial-receive:", err);
  }
  
  // Check port status periodically
  setInterval(async () => {
    const open = await invoke<boolean>("is_port_open");
    if (open !== isPortOpen) {
      isPortOpen = open;
      updateUI();
    }
    
    const sending = await invoke<boolean>("is_sending");
    if (sending !== isSending) {
      isSending = sending;
      updateUI();
    }
  }, 100);
}

async function refreshPorts() {
  try {
    const ports = await invoke<string[]>("list_ports");
    portSelect.innerHTML = '<option value="">选择串口</option>';
    ports.forEach((port) => {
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
      await invoke("close_port");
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
      
      await invoke("open_port", {
        portName,
        baudRate,
        dataBits,
        parity,
        stopBits,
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
      await invoke("stop_sending");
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
      
      await invoke("start_sending", {
        configs: regularConfigs,
        repeatConfigs,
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
  console.log("Adding message:", message);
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
    await invoke<string>("save_messages", {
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
    await invoke<string>("save_config_file", {
      configs: configs
        .filter((c) => !c.is_repeat && c.enabled)
        .map((c) => ({
          enabled: true,
          time_ms: c.time_ms,
          data: c.data,
        })),
      repeatConfigs: configs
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
    const filePath = await invoke<string>("load_config_file");
    
    if (filePath) {
      const configFile = await invoke<any>("load_config_file", {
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
    }
  } catch (error) {
    alert(`加载失败: ${error}`);
  }
}

init();

