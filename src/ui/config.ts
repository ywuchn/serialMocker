import type { MessageConfig } from "../types";
import { getConfigs, setConfigs } from "../state";

export function renderConfigTable(configTableBody: HTMLTableSectionElement) {
  const configs = getConfigs();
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
        const configs = getConfigs();
        
        if (field === "enabled" || field === "is_repeat") {
          (configs[index] as any)[field] = (target as HTMLInputElement).checked;
        } else if (field === "time_ms" || field === "interval_ms") {
          (configs[index] as any)[field] = parseInt(target.value) || 0;
        } else {
          (configs[index] as any)[field] = target.value;
        }
        
        setConfigs([...configs]);
        
        if (field === "is_repeat") {
          const intervalInput = row.querySelector('[data-field="interval_ms"]') as HTMLInputElement;
          intervalInput.disabled = !(target as HTMLInputElement).checked;
        }
      });
    });
    
    row.querySelector(".delete-btn")?.addEventListener("click", () => {
      const configs = getConfigs();
      configs.splice(index, 1);
      setConfigs([...configs]);
      renderConfigTable(configTableBody);
    });
  });
}

export function addConfigRow(configTableBody: HTMLTableSectionElement) {
  const configs = getConfigs();
  configs.push({
    enabled: true,
    time_ms: 0,
    is_repeat: false,
    interval_ms: 1000,
    data: "",
  });
  setConfigs([...configs]);
  renderConfigTable(configTableBody);
}

export function getConfigDialogElements() {
  return {
    dialog: document.getElementById("config-dialog") as HTMLDialogElement,
    tableBody: document.getElementById("config-table-body") as HTMLTableSectionElement,
    addBtn: document.getElementById("add-config-btn") as HTMLButtonElement,
    okBtn: document.getElementById("config-ok-btn") as HTMLButtonElement,
    cancelBtn: document.getElementById("config-cancel-btn") as HTMLButtonElement,
    saveBtn: document.getElementById("config-save-btn") as HTMLButtonElement,
    loadBtn: document.getElementById("config-load-btn") as HTMLButtonElement,
  };
}

