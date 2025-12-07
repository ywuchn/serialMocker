import { connectWebSocket } from "./websocket";
import { refreshPorts, handleOpenPort, handleSend, handleSaveMessages, checkPortStatus } from "./serial";
import { loadConfigsFromStorage, saveConfigsToStorage, saveConfigFile, loadConfigFile } from "./config";
import { setMessagesUpdateCallback } from "./state";
import { renderMessages } from "./messages";
import { getToolbarElements, updateToolbarUI } from "./ui/toolbar";
import { renderConfigTable, addConfigRow, getConfigDialogElements } from "./ui/config";

// Initialize
async function init() {
  // Connect WebSocket
  await connectWebSocket();
  
  // Get DOM elements
  const toolbarElements = getToolbarElements();
  const messagesDiv = document.getElementById("messages") as HTMLDivElement;
  const configDialogElements = getConfigDialogElements();
  
  // Setup messages update callback
  setMessagesUpdateCallback(() => {
    renderMessages(messagesDiv);
  });
  
  // Initialize
  await refreshPorts(toolbarElements.portSelect);
  loadConfigsFromStorage();
  renderConfigTable(configDialogElements.tableBody);
  updateToolbarUI(toolbarElements);
  
  // Event listeners
  toolbarElements.openBtn.addEventListener("click", () => {
    handleOpenPort(
      toolbarElements.portSelect,
      toolbarElements.baudRateSelect,
      toolbarElements.dataBitsSelect,
      toolbarElements.paritySelect,
      toolbarElements.stopBitsSelect
    ).then(() => {
      updateToolbarUI(toolbarElements);
    });
  });
  
  toolbarElements.configBtn.addEventListener("click", () => {
    configDialogElements.dialog.showModal();
  });
  
  toolbarElements.sendBtn.addEventListener("click", () => {
    handleSend().then(() => {
      updateToolbarUI(toolbarElements);
    });
  });
  
  toolbarElements.saveBtn.addEventListener("click", handleSaveMessages);
  
  configDialogElements.addBtn.addEventListener("click", () => {
    addConfigRow(configDialogElements.tableBody);
  });
  
  configDialogElements.okBtn.addEventListener("click", () => {
    saveConfigsToStorage();
    configDialogElements.dialog.close();
  });
  
  configDialogElements.cancelBtn.addEventListener("click", () => {
    configDialogElements.dialog.close();
  });
  
  configDialogElements.saveBtn.addEventListener("click", async () => {
    await saveConfigFile();
  });
  
  configDialogElements.loadBtn.addEventListener("click", async () => {
    const newConfigs = await loadConfigFile();
    if (newConfigs) {
      renderConfigTable(configDialogElements.tableBody);
    }
  });
  
  // Check port status periodically
  setInterval(async () => {
    const needsUpdate = await checkPortStatus();
    if (needsUpdate) {
      updateToolbarUI(toolbarElements);
    }
  }, 100);
  
  // Initial render
  renderMessages(messagesDiv);
}

init();
