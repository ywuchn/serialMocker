import { isPortOpenState, isSendingState } from "../state";

export interface ToolbarElements {
  portSelect: HTMLSelectElement;
  baudRateSelect: HTMLSelectElement;
  dataBitsSelect: HTMLSelectElement;
  paritySelect: HTMLSelectElement;
  stopBitsSelect: HTMLSelectElement;
  openBtn: HTMLButtonElement;
  configBtn: HTMLButtonElement;
  sendBtn: HTMLButtonElement;
  saveBtn: HTMLButtonElement;
}

export function getToolbarElements(): ToolbarElements {
  return {
    portSelect: document.getElementById("port-select") as HTMLSelectElement,
    baudRateSelect: document.getElementById("baud-rate") as HTMLSelectElement,
    dataBitsSelect: document.getElementById("data-bits") as HTMLSelectElement,
    paritySelect: document.getElementById("parity") as HTMLSelectElement,
    stopBitsSelect: document.getElementById("stop-bits") as HTMLSelectElement,
    openBtn: document.getElementById("open-btn") as HTMLButtonElement,
    configBtn: document.getElementById("config-btn") as HTMLButtonElement,
    sendBtn: document.getElementById("send-btn") as HTMLButtonElement,
    saveBtn: document.getElementById("save-btn") as HTMLButtonElement,
  };
}

export function updateToolbarUI(elements: ToolbarElements) {
  const isPortOpen = isPortOpenState();
  const isSending = isSendingState();
  
  elements.openBtn.textContent = isPortOpen ? "关闭" : "打开";
  elements.openBtn.disabled = isSending;
  elements.portSelect.disabled = isPortOpen || isSending;
  elements.baudRateSelect.disabled = isPortOpen || isSending;
  elements.dataBitsSelect.disabled = isPortOpen || isSending;
  elements.paritySelect.disabled = isPortOpen || isSending;
  elements.stopBitsSelect.disabled = isPortOpen || isSending;
  elements.sendBtn.textContent = isSending ? "停止" : "发送";
  elements.sendBtn.disabled = !isPortOpen;
}

