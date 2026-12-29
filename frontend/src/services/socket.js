import { io } from "socket.io-client";
import { API_BASE_URL } from "./api";

let socket = null;

export const connectSocket = (token) => {
  if (!token) {
    console.warn("Socket connection skipped: JWT token missing.");
    return null;
  }

  // Reuse an existing connection or connection attempt.
  if (socket && (socket.connected || socket.active)) {
    return socket;
  }

  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }

  socket = io(API_BASE_URL, {
    auth: { token },
    transports: ["polling"],
    upgrade: false,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 2000,
    reconnectionDelayMax: 10000,
    timeout: 20000,
  });

  socket.on("connect", () => {
    console.log("Acadlyx Socket.IO connected:", socket.id);
  });

  socket.on("connect_error", (error) => {
    console.error("Acadlyx Socket.IO connection error:", error.message);
  });

  socket.on("disconnect", (reason) => {
    console.log("Acadlyx Socket.IO disconnected:", reason);
  });

  socket.on("data_updated", (event) => {
    console.log("Acadlyx real-time update:", event);
  });

  socket.on("notification", (data) => {
    console.log("Acadlyx notification:", data);
  });

  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
};

export const getSocket = () => socket;