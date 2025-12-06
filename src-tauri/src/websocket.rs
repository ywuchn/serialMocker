use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;
use tokio_tungstenite::tungstenite::Message;

pub type WsSender = Arc<Mutex<Option<tokio::sync::mpsc::UnboundedSender<Message>>>>;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ClientMessage {
    #[serde(rename = "list_ports")]
    ListPorts { id: String },
    #[serde(rename = "open_port")]
    OpenPort {
        id: String,
        port_name: String,
        baud_rate: u32,
        data_bits: u8,
        parity: String,
        stop_bits: u8,
    },
    #[serde(rename = "close_port")]
    ClosePort { id: String },
    #[serde(rename = "is_port_open")]
    IsPortOpen { id: String },
    #[serde(rename = "send_data")]
    SendData { id: String, data: Vec<u8> },
    #[serde(rename = "start_sending")]
    StartSending {
        id: String,
        configs: Vec<crate::config::MessageConfig>,
        repeat_configs: Vec<crate::config::RepeatConfig>,
    },
    #[serde(rename = "stop_sending")]
    StopSending { id: String },
    #[serde(rename = "is_sending")]
    IsSending { id: String },
    #[serde(rename = "save_config_file")]
    SaveConfigFile {
        id: String,
        configs: Vec<crate::config::MessageConfig>,
        repeat_configs: Vec<crate::config::RepeatConfig>,
        path: String,
    },
    #[serde(rename = "load_config_file")]
    LoadConfigFile { id: String, path: String },
    #[serde(rename = "save_messages")]
    SaveMessages {
        id: String,
        messages: Vec<serde_json::Value>,
        path: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerMessage {
    pub id: Option<String>,
    #[serde(flatten)]
    pub payload: ServerMessagePayload,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ServerMessagePayload {
    #[serde(rename = "response")]
    Response {
        success: bool,
        #[serde(skip_serializing_if = "Option::is_none")]
        data: Option<serde_json::Value>,
        #[serde(skip_serializing_if = "Option::is_none")]
        error: Option<String>,
    },
    #[serde(rename = "serial-receive")]
    SerialReceive {
        timestamp: String,
        data: String,
        raw: Vec<u8>,
    },
    #[serde(rename = "serial-send")]
    SerialSend {
        timestamp: String,
        data: String,
        raw: Vec<u8>,
    },
}

pub fn create_response(id: String, result: Result<serde_json::Value, String>) -> ServerMessage {
    match result {
        Ok(data) => ServerMessage {
            id: Some(id),
            payload: ServerMessagePayload::Response {
                success: true,
                data: Some(data),
                error: None,
            },
        },
        Err(error) => ServerMessage {
            id: Some(id),
            payload: ServerMessagePayload::Response {
                success: false,
                data: None,
                error: Some(error),
            },
        },
    }
}

pub fn create_event(payload: ServerMessagePayload) -> ServerMessage {
    ServerMessage {
        id: None,
        payload,
    }
}

pub async fn send_message(sender: &WsSender, message: ServerMessage) {
    if let Some(ref tx) = *sender.lock().await {
        let json_str = serde_json::to_string(&message).unwrap_or_else(|e| {
            eprintln!("Failed to serialize message: {}", e);
            "{}".to_string()
        });
        if let Err(e) = tx.send(Message::Text(json_str)) {
            eprintln!("Failed to send WebSocket message: {}", e);
        }
    }
}

