import { sendRequest } from "./websocket";
import { setPortOpen, setSending, addMessage, getConfigs, getMessages, isPortOpenState, isSendingState } from "./state";

export async function refreshPorts(portSelect: HTMLSelectElement) {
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

export async function handleOpenPort(
  portSelect: HTMLSelectElement,
  baudRateSelect: HTMLSelectElement,
  dataBitsSelect: HTMLSelectElement,
  paritySelect: HTMLSelectElement,
  stopBitsSelect: HTMLSelectElement
) {
  const isPortOpen = isPortOpenState();
  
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

export async function handleSend() {
  const isSending = isSendingState();
  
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
    if (!isPortOpenState()) {
      alert("请先打开串口");
      return;
    }
    
    const configs = getConfigs();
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

export async function handleSaveMessages() {
  const messages = getMessages();
  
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

export async function checkPortStatus() {
  try {
    const open = await sendRequest({ type: "is_port_open", id: "" });
    if (open !== isPortOpenState()) {
      setPortOpen(open);
      return true; // UI needs update
    }
  } catch (e) {
    console.error("Failed to check port status:", e);
  }

  try {
    const sending = await sendRequest({ type: "is_sending", id: "" });
    if (sending !== isSendingState()) {
      setSending(sending);
      return true; // UI needs update
    }
  } catch (e) {
    console.error("Failed to check sending status:", e);
  }
  
  return false; // No UI update needed
}

