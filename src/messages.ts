import { getMessages } from "./state";
import type { Message } from "./types";

export function renderMessages(messagesDiv: HTMLDivElement) {
  if (!messagesDiv) {
    console.error("messagesDiv not found!");
    return;
  }
  
  const messages = getMessages();
  messagesDiv.innerHTML = "";
  messages.forEach((msg) => {
    const div = document.createElement("div");
    div.className = `message message-${msg.type}`;
    
    // Parse timestamp - handle both ISO format and custom format
    let timeStr = msg.timestamp;
    try {
      // Try to parse as Date first
      const date = new Date(msg.timestamp);
      if (!isNaN(date.getTime())) {
        const hours = date.getHours().toString().padStart(2, "0");
        const minutes = date.getMinutes().toString().padStart(2, "0");
        const seconds = date.getSeconds().toString().padStart(2, "0");
        const milliseconds = date.getMilliseconds().toString().padStart(3, "0");
        timeStr = `${hours}:${minutes}:${seconds}.${milliseconds}`;
      } else {
        // If parsing fails, use the timestamp as-is
        timeStr = msg.timestamp;
      }
    } catch (e) {
      // If error, use timestamp as-is
      timeStr = msg.timestamp;
    }
    
    div.innerHTML = `
      <span class="timestamp">${timeStr}</span>
      <span class="type">[${msg.type === "send" ? "发送" : msg.type === "receive" ? "接收" : "系统"}]</span>
      <span class="data">${msg.data}</span>
    `;
    messagesDiv.appendChild(div);
  });
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

