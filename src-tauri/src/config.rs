use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{BufRead, BufReader, Write};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageConfig {
    pub enabled: bool,
    pub time_ms: u64,
    pub data: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RepeatConfig {
    pub enabled: bool,
    pub start_time_ms: u64,
    pub interval_ms: u64,
    pub data: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ConfigFile {
    pub version: String,
    #[serde(default)]
    pub configs: Vec<MessageConfig>,
    #[serde(default)]
    pub repeat_configs: Vec<RepeatConfig>,
}

pub fn save_config_file(
    configs: Vec<MessageConfig>,
    repeat_configs: Vec<RepeatConfig>,
    path: &str,
    format: &str,
) -> Result<(), String> {
    if format == "json" {
        let config_file = ConfigFile {
            version: "1.0".to_string(),
            configs,
            repeat_configs,
        };
        let json = serde_json::to_string_pretty(&config_file).map_err(|e| e.to_string())?;
        fs::write(path, json).map_err(|e| e.to_string())?;
    } else if format == "txt" {
        let mut file = fs::File::create(path).map_err(|e| e.to_string())?;
        for config in configs {
            if config.enabled {
                writeln!(file, "{}\t{}", config.time_ms, config.data)
                    .map_err(|e| e.to_string())?;
            }
        }
        for repeat_config in repeat_configs {
            if repeat_config.enabled {
                writeln!(
                    file,
                    "R:{}\t{}\t{}",
                    repeat_config.start_time_ms, repeat_config.interval_ms, repeat_config.data
                )
                .map_err(|e| e.to_string())?;
            }
        }
    } else {
        return Err("不支持的格式".to_string());
    }
    Ok(())
}

pub fn load_config_file(path: &str) -> Result<ConfigFile, String> {
    let content = fs::read_to_string(path).map_err(|e| e.to_string())?;
    
    // Try JSON first
    if let Ok(config_file) = serde_json::from_str::<ConfigFile>(&content) {
        return Ok(config_file);
    }
    
    // Try TXT format
    let mut configs = Vec::new();
    let mut repeat_configs = Vec::new();
    
    let reader = BufReader::new(content.as_bytes());
    for line in reader.lines() {
        let line = line.map_err(|e| e.to_string())?;
        let line = line.trim();
        
        // Skip empty lines and comments
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        
        // Parse line: support tab, space, or mixed
        let parts: Vec<&str> = line
            .split(|c: char| c.is_whitespace())
            .filter(|s| !s.is_empty())
            .collect();
        
        if parts.is_empty() {
            continue;
        }
        
        // Check if it's a repeat config
        if parts[0].starts_with("R:") {
            if parts.len() < 3 {
                continue;
            }
            let start_time_str = &parts[0][2..];
            let start_time_ms = start_time_str.parse::<u64>().unwrap_or(0);
            let interval_ms = parts[1].parse::<u64>().unwrap_or(0);
            let data = parts[2..].join(" ");
            
            if interval_ms > 0 {
                repeat_configs.push(RepeatConfig {
                    enabled: true,
                    start_time_ms,
                    interval_ms,
                    data,
                });
            }
        } else {
            // Regular config
            if parts.len() < 2 {
                continue;
            }
            let time_ms = parts[0].parse::<u64>().unwrap_or(0);
            let data = parts[1..].join(" ");
            
            configs.push(MessageConfig {
                enabled: true,
                time_ms,
                data,
            });
        }
    }
    
    Ok(ConfigFile {
        version: "1.0".to_string(),
        configs,
        repeat_configs,
    })
}

