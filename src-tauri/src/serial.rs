use serialport::SerialPort;
use std::sync::Arc;
use tokio::sync::Mutex;

pub struct SerialPortManager {
    pub port: Arc<Mutex<Box<dyn SerialPort>>>,
}

pub fn list_ports() -> Result<Vec<String>, String> {
    let ports = serialport::available_ports().map_err(|e| e.to_string())?;
    Ok(ports.iter().map(|p| p.port_name.clone()).collect())
}

pub fn open_port(
    port_name: &str,
    baud_rate: u32,
    data_bits: u8,
    parity: &str,
    stop_bits: u8,
) -> Result<Box<dyn SerialPort>, String> {
    let data_bits = match data_bits {
        5 => serialport::DataBits::Five,
        6 => serialport::DataBits::Six,
        7 => serialport::DataBits::Seven,
        8 => serialport::DataBits::Eight,
        _ => return Err("无效的数据位数".to_string()),
    };
    
    let parity = match parity.to_uppercase().as_str() {
        "NONE" | "N" => serialport::Parity::None,
        "ODD" | "O" => serialport::Parity::Odd,
        "EVEN" | "E" => serialport::Parity::Even,
        _ => return Err("无效的校验位".to_string()),
    };
    
    let stop_bits = match stop_bits {
        1 => serialport::StopBits::One,
        2 => serialport::StopBits::Two,
        _ => return Err("无效的停止位".to_string()),
    };
    
    let builder = serialport::new(port_name, baud_rate)
        .data_bits(data_bits)
        .parity(parity)
        .stop_bits(stop_bits)
        .timeout(std::time::Duration::from_millis(50));  // Shorter timeout for more responsive reading
    
    let port = builder.open().map_err(|e| e.to_string())?;
    Ok(port)
}

