import type { ClientMessage, ServerMessage } from "./types";
import { addMessage } from "./state";
import { listen } from "@tauri-apps/api/event";

let ws: WebSocket | null = null;
let pendingRequests = new Map<string, { resolve: (value: any) => void; reject: (error: any) => void }>();
let requestIdCounter = 0;
let websocketPort: number = 8765; // Default port

// Listen for WebSocket port from backend
if (typeof window !== "undefined") {
  listen<number>("websocket-port", (event) => {
    websocketPort = event.payload;
    console.log(`WebSocket port set to: ${websocketPort}`);
    // If WebSocket is not connected, try to connect with the new port
    if (!ws || ws.readyState === WebSocket.CLOSED) {
      connectWebSocket().catch(console.error);
    }
  }).catch(console.error);
}

export function connectWebSocket(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      resolve();
      return;
    }

    // Close existing connection if any
    if (ws) {
      ws.close();
      ws = null;
    }

    ws = new WebSocket(`ws://127.0.0.1:${websocketPort}`);

    ws.onopen = () => {
      console.log("WebSocket connected");
      resolve();
    };

    ws.onmessage = (event) => {
      try {
        const msg: ServerMessage = JSON.parse(event.data);
        handleServerMessage(msg);
      } catch (e) {
        console.error("Failed to parse server message:", e);
      }
    };

    ws.onerror = (error) => {
      console.error("WebSocket error:", error);
      reject(error);
    };

    ws.onclose = () => {
      console.log("WebSocket closed, reconnecting...");
      ws = null;
      setTimeout(() => {
        connectWebSocket().catch(console.error);
      }, 1000);
    };
  });
}

function handleServerMessage(msg: ServerMessage) {
  if (msg.id && pendingRequests.has(msg.id)) {
    // This is a response to a request
    const { resolve, reject } = pendingRequests.get(msg.id)!;
    pendingRequests.delete(msg.id);

    if (msg.type === "response") {
      if (msg.success) {
        resolve(msg.data);
      } else {
        reject(new Error(msg.error || "Unknown error"));
      }
    }
  } else if (msg.type === "serial-receive" || msg.type === "serial-send") {
    // This is an event
    addMessage({
      timestamp: msg.timestamp || new Date().toISOString(),
      type: msg.type === "serial-send" ? "send" : "receive",
      data: msg.data || "",
    });
  }
}

export function sendRequest(message: ClientMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      connectWebSocket()
        .then(() => sendRequest(message))
        .then(resolve)
        .catch(reject);
      return;
    }

    const id = `req_${++requestIdCounter}_${Date.now()}`;
    message.id = id;

    pendingRequests.set(id, { resolve, reject });

    try {
      ws.send(JSON.stringify(message));
    } catch (e) {
      pendingRequests.delete(id);
      reject(e);
    }
  });
}

