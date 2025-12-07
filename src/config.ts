import type { MessageConfig } from "./types";
import { getConfigs, setConfigs } from "./state";
import { sendRequest } from "./websocket";

export function loadConfigsFromStorage(): MessageConfig[] {
  const saved = localStorage.getItem("serialmocker_configs");
  if (saved) {
    try {
      const configs = JSON.parse(saved);
      setConfigs(configs);
      return configs;
    } catch (e) {
      setConfigs([]);
      return [];
    }
  }
  setConfigs([]);
  return [];
}

export function saveConfigsToStorage() {
  const configs = getConfigs();
  localStorage.setItem("serialmocker_configs", JSON.stringify(configs));
}

export async function saveConfigFile() {
  const configs = getConfigs();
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

export async function loadConfigFile() {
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
    
    const newConfigs: MessageConfig[] = [];
    
    // Load regular configs
    if (configFile.configs) {
      configFile.configs.forEach((c: any) => {
        newConfigs.push({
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
        newConfigs.push({
          enabled: c.enabled !== false,
          time_ms: c.start_time_ms || 0,
          is_repeat: true,
          interval_ms: c.interval_ms || 1000,
          data: c.data || "",
        });
      });
    }
    
    setConfigs(newConfigs);
    saveConfigsToStorage();
    alert("加载成功");
    return newConfigs;
  } catch (error) {
    alert(`加载失败: ${error}`);
    return null;
  }
}

