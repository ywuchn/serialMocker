import type { Message, MessageConfig } from "./types";

let messages: Message[] = [];
let isPortOpen = false;
let isSending = false;
let configs: MessageConfig[] = [];

let messagesUpdateCallback: (() => void) | null = null;

export function setMessagesUpdateCallback(callback: () => void) {
  messagesUpdateCallback = callback;
}

export function getMessages(): Message[] {
  return messages;
}

export function addMessage(message: Message) {
  messages.push(message);
  if (messagesUpdateCallback) {
    messagesUpdateCallback();
  }
}

export function clearMessages() {
  messages = [];
  if (messagesUpdateCallback) {
    messagesUpdateCallback();
  }
}

export function isPortOpenState(): boolean {
  return isPortOpen;
}

export function setPortOpen(open: boolean) {
  isPortOpen = open;
}

export function isSendingState(): boolean {
  return isSending;
}

export function setSending(sending: boolean) {
  isSending = sending;
}

export function getConfigs(): MessageConfig[] {
  return configs;
}

export function setConfigs(newConfigs: MessageConfig[]) {
  configs = newConfigs;
}

