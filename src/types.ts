export interface Message {
  timestamp: string;
  type: "send" | "receive" | "system";
  data: string;
}

export interface MessageConfig {
  enabled: boolean;
  time_ms: number;
  is_repeat: boolean;
  interval_ms: number;
  data: string;
}

export interface ClientMessage {
  type: string;
  id: string;
  [key: string]: any;
}

export interface ServerMessage {
  id?: string;
  type: string;
  success?: boolean;
  data?: any;
  error?: string;
  timestamp?: string;
  raw?: number[];
}

