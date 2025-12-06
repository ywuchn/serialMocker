use crate::config::{MessageConfig, RepeatConfig};
use crate::serial::SerialPortManager;
use serde_json::json;
use std::sync::Arc;
use tokio::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

pub struct Scheduler {
    configs: Vec<MessageConfig>,
    repeat_configs: Vec<RepeatConfig>,
    serial_manager: Arc<Mutex<Option<SerialPortManager>>>,
    app_handle: AppHandle,
    stop_flag: Arc<Mutex<bool>>,
    running: Arc<Mutex<bool>>,
}

impl Scheduler {
    pub fn new(
        configs: Vec<MessageConfig>,
        repeat_configs: Vec<RepeatConfig>,
        serial_manager: Arc<Mutex<Option<SerialPortManager>>>,
        app_handle: AppHandle,
    ) -> Self {
        Self {
            configs: configs.into_iter().filter(|c| c.enabled).collect(),
            repeat_configs: repeat_configs.into_iter().filter(|c| c.enabled).collect(),
            serial_manager,
            app_handle,
            stop_flag: Arc::new(Mutex::new(false)),
            running: Arc::new(Mutex::new(false)),
        }
    }
    
    pub async fn start(&self) {
        *self.stop_flag.lock().await = false;
        *self.running.lock().await = true;
        
        let configs = self.configs.clone();
        let repeat_configs = self.repeat_configs.clone();
        let serial_manager = self.serial_manager.clone();
        let app_handle = self.app_handle.clone();
        let stop_flag = self.stop_flag.clone();
        
        // Handle scheduled sends
        let configs_clone = configs.clone();
        let serial_manager_clone = serial_manager.clone();
        let app_handle_clone = app_handle.clone();
        let stop_flag_clone = stop_flag.clone();
        tokio::spawn(async move {
            for config in configs_clone {
                if *stop_flag_clone.lock().await {
                    break;
                }
                
                let delay = config.time_ms as u64;
                if delay > 0 {
                    tokio::time::sleep(tokio::time::Duration::from_millis(delay)).await;
                }
                
                if *stop_flag_clone.lock().await {
                    break;
                }
                
                // Parse hex data
                let data = parse_hex_data(&config.data);
                if !data.is_empty() {
                    send_data_internal(&serial_manager_clone, &app_handle_clone, data).await;
                }
            }
        });
        
        // Handle repeat sends
        for repeat_config in repeat_configs {
            let serial_manager_clone = serial_manager.clone();
            let app_handle_clone = app_handle.clone();
            let stop_flag_clone = stop_flag.clone();
            let data_str = repeat_config.data.clone();
            let start_time_ms = repeat_config.start_time_ms;
            let interval_ms = repeat_config.interval_ms;
            
            tokio::spawn(async move {
                // Wait for start time
                if start_time_ms > 0 {
                    tokio::time::sleep(tokio::time::Duration::from_millis(start_time_ms)).await;
                }
                
                loop {
                    if *stop_flag_clone.lock().await {
                        break;
                    }
                    
                    let data = parse_hex_data(&data_str);
                    if !data.is_empty() {
                        send_data_internal(&serial_manager_clone, &app_handle_clone, data).await;
                    }
                    
                    tokio::time::sleep(tokio::time::Duration::from_millis(interval_ms)).await;
                }
            });
        }
    }
    
    pub async fn stop(&self) {
        *self.stop_flag.lock().await = true;
        *self.running.lock().await = false;
    }
    
    pub async fn is_running(&self) -> bool {
        *self.running.lock().await
    }
}

fn parse_hex_data(hex_str: &str) -> Vec<u8> {
    hex_str
        .split_whitespace()
        .filter_map(|s| u8::from_str_radix(s, 16).ok())
        .collect()
}

async fn send_data_internal(
    serial_manager: &Arc<Mutex<Option<SerialPortManager>>>,
    app_handle: &AppHandle,
    data: Vec<u8>,
) {
    let manager = serial_manager.lock().await;
    if let Some(ref sm) = *manager {
        let timestamp = chrono::Local::now();
        let hex_data = data
            .iter()
            .map(|b| format!("{:02X}", b))
            .collect::<Vec<_>>()
            .join(" ");
        
        let port = sm.port.clone();
        let data_clone = data.clone();
        tokio::spawn(async move {
            let mut port = port.lock().await;
            use std::io::Write;
            if let Err(e) = port.write_all(&data_clone) {
                eprintln!("Send error: {}", e);
            }
        });
        
        let event_payload = json!({
            "timestamp": timestamp.to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
            "data": hex_data,
            "raw": data
        });
        
        // Try to emit to all windows
        if let Some(window) = app_handle.get_webview_window("main") {
            if let Err(e) = window.emit("serial-send", event_payload.clone()) {
                eprintln!("Failed to emit to main window: {}, trying app_handle.emit", e);
                if let Err(e2) = app_handle.emit("serial-send", event_payload) {
                    eprintln!("Failed to emit via app_handle: {}", e2);
                }
            }
        } else {
            if let Err(e) = app_handle.emit("serial-send", event_payload) {
                eprintln!("Failed to emit serial-send event via app_handle: {}", e);
            }
        }
    }
}

