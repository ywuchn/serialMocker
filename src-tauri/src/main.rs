// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod serial;
mod config;
mod scheduler;

use std::sync::Arc;
use tokio::sync::Mutex;
use tauri::{Emitter, Manager, State};

use serial::SerialPortManager;
use config::{MessageConfig, RepeatConfig, ConfigFile};
use scheduler::Scheduler;

type SerialManager = Arc<Mutex<Option<SerialPortManager>>>;
type SchedulerState = Arc<Mutex<Option<Scheduler>>>;

#[tauri::command]
async fn list_ports() -> Result<Vec<String>, String> {
    serial::list_ports()
}

#[tauri::command]
async fn open_port(
    port_name: String,
    baud_rate: u32,
    data_bits: u8,
    parity: String,
    stop_bits: u8,
    serial_manager: State<'_, SerialManager>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let mut manager = serial_manager.lock().await;
    
    // Close existing port if any
    if manager.is_some() {
        manager.take();
    }
    
    let port = serial::open_port(&port_name, baud_rate, data_bits, &parity, stop_bits)?;
    let port_arc = Arc::new(Mutex::new(port));
    
    // Start receiving thread
    let app_handle_clone = app_handle.clone();
    let port_clone = port_arc.clone();
    tokio::spawn(async move {
        let mut buffer = [0u8; 1024];
        loop {
            {
                let mut port = port_clone.lock().await;
                use std::io::Read;
                
                // Try to read available bytes
                match port.read(&mut buffer) {
                    Ok(n) => {
                        if n > 0 {
                            // Record timestamp when first byte is received
                            let timestamp = chrono::Local::now();
                            let mut accumulated_data = buffer[..n].to_vec();
                            
                            // Wait a short time and try to read more data to avoid splitting frames
                            // This helps combine data that arrives in quick succession
                            drop(port); // Release lock before sleeping
                            
                            // Wait a bit and try to read more data
                            tokio::time::sleep(tokio::time::Duration::from_millis(20)).await;
                            
                            // Try to read additional data
                            let mut port = port_clone.lock().await;
                            loop {
                                match port.read(&mut buffer) {
                                    Ok(m) if m > 0 => {
                                        accumulated_data.extend_from_slice(&buffer[..m]);
                                        // If we got more data, wait a bit more
                                        drop(port);
                                        tokio::time::sleep(tokio::time::Duration::from_millis(10)).await;
                                        port = port_clone.lock().await;
                                    }
                                    Ok(_) => break, // No more data
                                    Err(e) if e.kind() == std::io::ErrorKind::TimedOut => break, // Timeout, no more data
                                    Err(_) => break, // Other error, stop trying
                                }
                            }
                            
                            let hex_data = accumulated_data.iter()
                                .map(|b| format!("{:02X}", b))
                                .collect::<Vec<_>>()
                                .join(" ");
                            
                            let payload = serde_json::json!({
                                "timestamp": timestamp.to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
                                "data": hex_data,
                                "raw": accumulated_data
                            });
                            
                            // Try to emit to main window first
                            if let Some(window) = app_handle_clone.get_webview_window("main") {
                                if let Err(e) = window.emit("serial-receive", payload.clone()) {
                                    eprintln!("Failed to emit to main window: {}, trying app_handle.emit", e);
                                    if let Err(e2) = app_handle_clone.emit("serial-receive", payload) {
                                        eprintln!("Failed to emit via app_handle: {}", e2);
                                    }
                                }
                            } else {
                                if let Err(e) = app_handle_clone.emit("serial-receive", payload) {
                                    eprintln!("Failed to emit serial-receive event via app_handle: {}", e);
                                }
                            }
                        }
                        // n == 0 means no data available, which is normal
                    }
                    Err(e) => {
                        // Don't break on timeout errors, just continue
                        if e.kind() != std::io::ErrorKind::TimedOut {
                            eprintln!("Fatal read error: {}, breaking receive loop", e);
                            break;
                        }
                    }
                }
            }
            tokio::time::sleep(tokio::time::Duration::from_millis(10)).await;
        }
    });
    *manager = Some(SerialPortManager { port: port_arc });
    Ok(())
}

#[tauri::command]
async fn close_port(serial_manager: State<'_, SerialManager>) -> Result<(), String> {
    let mut manager = serial_manager.lock().await;
    manager.take();
    Ok(())
}

#[tauri::command]
async fn is_port_open(serial_manager: State<'_, SerialManager>) -> Result<bool, String> {
    let manager = serial_manager.lock().await;
    Ok(manager.is_some())
}

#[tauri::command]
async fn send_data(
    data: Vec<u8>,
    serial_manager: State<'_, SerialManager>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let manager = serial_manager.lock().await;
    if let Some(ref sm) = *manager {
        let timestamp = chrono::Local::now();
        let hex_data = data.iter()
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
        
        let payload = serde_json::json!({
            "timestamp": timestamp.to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
            "data": hex_data,
            "raw": data
        });
        if let Err(e) = app_handle.emit("serial-send", payload) {
            eprintln!("Failed to emit serial-send event: {}", e);
        }
        
        Ok(())
    } else {
        Err("串口未打开".to_string())
    }
}

#[tauri::command]
async fn start_sending(
    configs: Vec<MessageConfig>,
    repeat_configs: Vec<RepeatConfig>,
    serial_manager: State<'_, SerialManager>,
    scheduler_state: State<'_, SchedulerState>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let manager = serial_manager.lock().await;
    if manager.is_none() {
        return Err("串口未打开".to_string());
    }
    
    let mut scheduler = scheduler_state.lock().await;
    
    // Stop existing scheduler if any
    if let Some(ref mut s) = *scheduler {
        s.stop().await;
    }
    
    // Get the inner Arc from State
    let sm = serial_manager.inner().clone();
    let new_scheduler = Scheduler::new(
        configs,
        repeat_configs,
        sm,
        app_handle.clone(),
    );
    
    new_scheduler.start().await;
    *scheduler = Some(new_scheduler);
    
    Ok(())
}

#[tauri::command]
async fn stop_sending(scheduler_state: State<'_, SchedulerState>) -> Result<(), String> {
    let mut scheduler = scheduler_state.lock().await;
    if let Some(ref mut s) = *scheduler {
        s.stop().await;
    }
    Ok(())
}

#[tauri::command]
async fn is_sending(scheduler_state: State<'_, SchedulerState>) -> Result<bool, String> {
    let scheduler = scheduler_state.lock().await;
    if let Some(ref s) = *scheduler {
        Ok(s.is_running().await)
    } else {
        Ok(false)
    }
}

#[tauri::command]
async fn save_config_file(
    configs: Vec<MessageConfig>,
    repeat_configs: Vec<RepeatConfig>,
    path: Option<String>,
) -> Result<String, String> {
    let path = if let Some(p) = path {
        p
    } else {
        return Err("需要提供文件路径".to_string());
    };
    
    let format = if path.ends_with(".json") { "json" } else { "txt" };
    config::save_config_file(configs, repeat_configs, &path, format)?;
    Ok(path)
}

#[tauri::command]
async fn load_config_file(path: String) -> Result<ConfigFile, String> {
    config::load_config_file(&path)
}

#[tauri::command]
async fn save_messages(
    messages: Vec<serde_json::Value>,
    path: Option<String>,
) -> Result<String, String> {
    use std::fs::File;
    use std::io::Write;
    
    let path = if let Some(p) = path {
        p
    } else {
        return Err("需要提供文件路径".to_string());
    };
    
    let mut file = File::create(&path).map_err(|e| e.to_string())?;
    
    for msg in messages {
        let timestamp = msg.get("timestamp").and_then(|v| v.as_str()).unwrap_or("");
        let msg_type = msg.get("type").and_then(|v| v.as_str()).unwrap_or("");
        let data = msg.get("data").and_then(|v| v.as_str()).unwrap_or("");
        
        let type_str = match msg_type {
            "send" => "发送",
            "receive" => "接收",
            _ => "系统",
        };
        
        writeln!(file, "{} [{}] {}", timestamp, type_str, data)
            .map_err(|e| e.to_string())?;
    }
    
    Ok(path)
}

fn main() {
    tauri::Builder::default()
        .manage(SerialManager::default())
        .manage(SchedulerState::default())
        .invoke_handler(tauri::generate_handler![
            list_ports,
            open_port,
            close_port,
            is_port_open,
            send_data,
            start_sending,
            stop_sending,
            is_sending,
            save_config_file,
            load_config_file,
            save_messages,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

