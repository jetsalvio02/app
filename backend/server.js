// backend/server.js
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*", // ⚠️ In production, replace with specific origin(s)
    methods: ["GET", "POST"],
  },
});

app.use(cors());
app.use(express.json()); // Parse JSON bodies

// Optional: Log all HTTP requests
app.use((req, res, next) => {
  console.log(`📥 ${req.method} ${req.url}`);
  next();
});

let clients = 0;

io.on("connection", (socket) => {
  clients++;
  console.log(`✅ Client connected (${clients} total): ${socket.id}`);

  socket.emit("notification", "👋 Welcome! You are connected to the WebSocket server.");

  const interval = setInterval(() => {
    io.emit("notification", "🔔 New update from the server!");
  }, 10000);

  socket.on("disconnect", () => {
    clients--;
    console.log(`❌ Client disconnected (${clients} remaining): ${socket.id}`);
    clearInterval(interval);
  });
});

// External trigger to send notification (e.g., from PHP, Python, etc.)
app.post("/notify", (req, res) => {
  const { message } = req.body;

  if (!message || typeof message !== "string") {
    return res.status(400).json({ success: false, error: "Invalid or missing 'message'" });
  }

  io.emit("notification", message);
  console.log("📨 Broadcast sent:", message);
  res.json({ success: true, message: "Notification sent to all clients" });
});

// Configurable host/port
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || "0.0.0.0";

// Start server
server.listen(PORT, HOST, () => {
  console.log(`🚀 WebSocket server running at http://${HOST}:${PORT}`);
});
