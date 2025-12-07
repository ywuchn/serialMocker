// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod serial;
mod config;
mod scheduler;
mod websocket;

use std::sync::Arc;
use tokio::sync::{Mutex, broadcast};
use tokio_tungstenite::{accept_async, tungstenite::Message};
use futures_util::{SinkExt, StreamExt};
use tokio::net::TcpListener;
use tauri::{Manager, WindowEvent, Emitter};

use serial::SerialPortManager;
use config::{MessageConfig, RepeatConfig};
use scheduler::Scheduler;
use websocket::{ClientMessage, ServerMessagePayload, WsSender, create_response, create_event, send_message};

type SerialManager = Arc<Mutex<Option<SerialPortManager>>>;
type SchedulerState = Arc<Mutex<Option<Scheduler>>>;

async fn handle_list_ports() -> Result<serde_json::Value, String> {
    let ports = serial::list_ports()?;
    Ok(serde_json::json!(ports))
}

async fn handle_open_port(
    port_name: String,
    baud_rate: u32,
    data_bits: u8,
    parity: String,
    stop_bits: u8,
    serial_manager: SerialManager,
    ws_sender: WsSender,
) -> Result<serde_json::Value, String> {
    let mut manager = serial_manager.lock().await;
    
    // Close existing port if any
    if manager.is_some() {
        manager.take();
    }
    
    let port = serial::open_port(&port_name, baud_rate, data_bits, &parity, stop_bits)?;
    let port_arc = Arc::new(Mutex::new(port));
    
    // Start receiving thread
    let ws_sender_clone = ws_sender.clone();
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
                            drop(port); // Release lock before sleeping
                            
                            // Wait a bit and try to read more data
                            tokio::time::sleep(tokio::time::Duration::from_millis(20)).await;
                            
                            // Try to read additional data
                            let mut port = port_clone.lock().await;
                            loop {
                                match port.read(&mut buffer) {
                                    Ok(m) if m > 0 => {
                                        accumulated_data.extend_from_slice(&buffer[..m]);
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
                            
                            let payload = create_event(ServerMessagePayload::SerialReceive {
                                timestamp: timestamp.to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
                                data: hex_data,
                                raw: accumulated_data,
                            });
                            
                            send_message(&ws_sender_clone, payload).await;
                        }
                    }
                    Err(e) => {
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
    Ok(serde_json::json!({}))
}

async fn handle_close_port(serial_manager: SerialManager) -> Result<serde_json::Value, String> {
    let mut manager = serial_manager.lock().await;
    manager.take();
    Ok(serde_json::json!({}))
}

async fn handle_is_port_open(serial_manager: SerialManager) -> Result<serde_json::Value, String> {
    let manager = serial_manager.lock().await;
    Ok(serde_json::json!(manager.is_some()))
}

async fn handle_send_data(
    data: Vec<u8>,
    serial_manager: SerialManager,
    ws_sender: WsSender,
) -> Result<serde_json::Value, String> {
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
        
        let payload = create_event(ServerMessagePayload::SerialSend {
            timestamp: timestamp.to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
            data: hex_data,
            raw: data,
        });
        send_message(&ws_sender, payload).await;
        
        Ok(serde_json::json!({}))
    } else {
        Err("串口未打开".to_string())
    }
}

async fn handle_start_sending(
    configs: Vec<MessageConfig>,
    repeat_configs: Vec<RepeatConfig>,
    serial_manager: SerialManager,
    scheduler_state: SchedulerState,
    ws_sender: WsSender,
) -> Result<serde_json::Value, String> {
    let manager = serial_manager.lock().await;
    if manager.is_none() {
        return Err("串口未打开".to_string());
    }
    
    let mut scheduler = scheduler_state.lock().await;
    
    // Stop existing scheduler if any
    if let Some(ref mut s) = *scheduler {
        s.stop().await;
    }
    
    let new_scheduler = Scheduler::new(
        configs,
        repeat_configs,
        serial_manager.clone(),
        ws_sender.clone(),
    );
    
    new_scheduler.start().await;
    *scheduler = Some(new_scheduler);
    
    Ok(serde_json::json!({}))
}

async fn handle_stop_sending(scheduler_state: SchedulerState) -> Result<serde_json::Value, String> {
    let mut scheduler = scheduler_state.lock().await;
    if let Some(ref mut s) = *scheduler {
        s.stop().await;
    }
    Ok(serde_json::json!({}))
}

async fn handle_is_sending(scheduler_state: SchedulerState) -> Result<serde_json::Value, String> {
    let scheduler = scheduler_state.lock().await;
    if let Some(ref s) = *scheduler {
        Ok(serde_json::json!(s.is_running().await))
    } else {
        Ok(serde_json::json!(false))
    }
}

async fn handle_save_config_file(
    configs: Vec<MessageConfig>,
    repeat_configs: Vec<RepeatConfig>,
    path: String,
) -> Result<serde_json::Value, String> {
    let format = if path.ends_with(".json") { "json" } else { "txt" };
    config::save_config_file(configs, repeat_configs, &path, format)?;
    Ok(serde_json::json!(path))
}

async fn handle_load_config_file(path: String) -> Result<serde_json::Value, String> {
    let config_file = config::load_config_file(&path)?;
    Ok(serde_json::to_value(config_file).map_err(|e| e.to_string())?)
}

async fn handle_save_messages(
    messages: Vec<serde_json::Value>,
    path: String,
) -> Result<serde_json::Value, String> {
    use std::fs::File;
    use std::io::Write;
    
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
    
    Ok(serde_json::json!(path))
}

async fn handle_client_message(
    msg: ClientMessage,
    serial_manager: SerialManager,
    scheduler_state: SchedulerState,
    ws_sender: WsSender,
) {
    let response = match msg {
        ClientMessage::ListPorts { id } => {
            create_response(id, handle_list_ports().await)
        }
        ClientMessage::OpenPort { id, port_name, baud_rate, data_bits, parity, stop_bits } => {
            create_response(id, handle_open_port(port_name, baud_rate, data_bits, parity, stop_bits, serial_manager.clone(), ws_sender.clone()).await)
        }
        ClientMessage::ClosePort { id } => {
            create_response(id, handle_close_port(serial_manager.clone()).await)
        }
        ClientMessage::IsPortOpen { id } => {
            create_response(id, handle_is_port_open(serial_manager.clone()).await)
        }
        ClientMessage::SendData { id, data } => {
            create_response(id, handle_send_data(data, serial_manager.clone(), ws_sender.clone()).await)
        }
        ClientMessage::StartSending { id, configs, repeat_configs } => {
            create_response(id, handle_start_sending(configs, repeat_configs, serial_manager.clone(), scheduler_state.clone(), ws_sender.clone()).await)
        }
        ClientMessage::StopSending { id } => {
            create_response(id, handle_stop_sending(scheduler_state.clone()).await)
        }
        ClientMessage::IsSending { id } => {
            create_response(id, handle_is_sending(scheduler_state.clone()).await)
        }
        ClientMessage::SaveConfigFile { id, configs, repeat_configs, path } => {
            create_response(id, handle_save_config_file(configs, repeat_configs, path).await)
        }
        ClientMessage::LoadConfigFile { id, path } => {
            create_response(id, handle_load_config_file(path).await)
        }
        ClientMessage::SaveMessages { id, messages, path } => {
            create_response(id, handle_save_messages(messages, path).await)
        }
    };
    
    send_message(&ws_sender, response).await;
}

#[cfg(windows)]
fn init_winsock() -> Result<(), Box<dyn std::error::Error>> {
    use windows_sys::Win32::Networking::WinSock::{WSAStartup, WSADATA};
    
    unsafe {
        let mut wsa_data: WSADATA = std::mem::zeroed();
        // MAKEWORD(2, 2) = (2 << 8) | 2 = 0x0202 = 514
        let version: u16 = (2 << 8) | 2;
        let result = WSAStartup(version, &mut wsa_data);
        if result != 0 {
            return Err(format!("WSAStartup failed with error: {}", result).into());
        }
    }
    Ok(())
}

#[cfg(not(windows))]
fn init_winsock() -> Result<(), Box<dyn std::error::Error>> {
    // No-op on non-Windows platforms
    Ok(())
}

// Try to bind to a port, starting from start_port and trying up to max_attempts ports
async fn find_available_port(start_port: u16, max_attempts: u16) -> Result<(TcpListener, u16), String> {
    for i in 0..max_attempts {
        let port = start_port + i;
        match TcpListener::bind(format!("127.0.0.1:{}", port)).await {
            Ok(listener) => {
                return Ok((listener, port));
            }
            Err(e) => {
                if i == max_attempts - 1 {
                    return Err(format!("Failed to find available port after {} attempts. Last error: {}", max_attempts, e));
                }
                eprintln!("Port {} is in use, trying next port...", port);
            }
        }
    }
    Err("Failed to find available port".to_string())
}

async fn handle_websocket_connection(
    stream: tokio::net::TcpStream,
    serial_manager: SerialManager,
    scheduler_state: SchedulerState,
) {
    let ws_stream = match accept_async(stream).await {
        Ok(ws) => ws,
        Err(e) => {
            eprintln!("WebSocket handshake failed: {}", e);
            return;
        }
    };
    
    let (ws_sender_tx, mut ws_receiver) = tokio::sync::mpsc::unbounded_channel();
    let (mut write, mut read) = ws_stream.split();
    
    let ws_sender_arc = Arc::new(Mutex::new(Some(ws_sender_tx)));
    let ws_sender_clone = ws_sender_arc.clone();
    
    // Spawn task to handle incoming messages
    let serial_manager_clone = serial_manager.clone();
    let scheduler_state_clone = scheduler_state.clone();
    tokio::spawn(async move {
        while let Some(msg) = read.next().await {
            match msg {
                Ok(Message::Text(text)) => {
                    if let Ok(client_msg) = serde_json::from_str::<ClientMessage>(&text) {
                        handle_client_message(
                            client_msg,
                            serial_manager_clone.clone(),
                            scheduler_state_clone.clone(),
                            ws_sender_clone.clone(),
                        ).await;
                    } else {
                        eprintln!("Failed to parse client message: {}", text);
                    }
                }
                Ok(Message::Close(_)) => {
                    break;
                }
                Err(e) => {
                    eprintln!("WebSocket error: {}", e);
                    break;
                }
                _ => {}
            }
        }
        // Close connection
        *ws_sender_clone.lock().await = None;
    });
    
    // Spawn task to forward messages from channel to WebSocket
    tokio::spawn(async move {
        while let Some(msg) = ws_receiver.recv().await {
            if write.send(msg).await.is_err() {
                break;
            }
        }
    });
}

fn main() {
    // Initialize Winsock on Windows before any socket operations
    if let Err(e) = init_winsock() {
        eprintln!("Failed to initialize Winsock: {}", e);
        return;
    }
    
    // Create shutdown signal channel
    let (shutdown_tx, _) = broadcast::channel::<()>(1);
    
    tauri::Builder::default()
        .setup(move |app| {
            // Initialize state
            let serial_manager: SerialManager = Arc::new(Mutex::new(None));
            let scheduler_state: SchedulerState = Arc::new(Mutex::new(None));
            
            // Clone shutdown receiver for WebSocket server
            let mut shutdown_rx = shutdown_tx.subscribe();
            let shutdown_tx_for_exit = shutdown_tx.clone();
            
            // Start WebSocket server in Tauri's async runtime
            let serial_manager_clone = serial_manager.clone();
            let scheduler_state_clone = scheduler_state.clone();
            let app_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                // Try to find an available port starting from 8765
                let (listener, port) = match find_available_port(8765, 10).await {
                    Ok((listener, port)) => {
                        println!("WebSocket server listening on ws://127.0.0.1:{}", port);
                        (listener, port)
                    }
                    Err(e) => {
                        eprintln!("Failed to start WebSocket server: {}", e);
                        return;
                    }
                };
                
                // Emit the port number to the frontend
                let _ = app_handle.emit("websocket-port", port);
                
                loop {
                    tokio::select! {
                        // Check for shutdown signal
                        _ = shutdown_rx.recv() => {
                            println!("WebSocket server shutting down...");
                            break;
                        }
                        // Accept new connections
                        result = listener.accept() => {
                            match result {
                                Ok((stream, _)) => {
                                    let serial_manager_clone = serial_manager_clone.clone();
                                    let scheduler_state_clone = scheduler_state_clone.clone();
                                    tokio::spawn(handle_websocket_connection(
                                        stream,
                                        serial_manager_clone,
                                        scheduler_state_clone,
                                    ));
                                }
                                Err(e) => {
                                    eprintln!("Failed to accept connection: {}", e);
                                }
                            }
                        }
                    }
                }
                println!("WebSocket server stopped");
            });
            
            // Handle application exit - listen for window close events
            let shutdown_tx_exit = shutdown_tx_for_exit.clone();
            if let Some(window) = app.get_webview_window("main") {
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { .. } = event {
                        println!("Application closing, shutting down WebSocket server...");
                        let _ = shutdown_tx_exit.send(());
                    }
                });
            }
            
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
