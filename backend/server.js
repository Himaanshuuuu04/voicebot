const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');
const { MediaSession } = require('./lib/MediaSession');
const {cors} = require('cors');
// WebSocket Server for Signaling
const wss = new WebSocket.Server({ port: 8080, cors: { origin: "*" } });

const sessions = new Map();

console.log('Signaling Server running on ws://localhost:8080');

wss.on('connection', (ws) => {
    const sessionId = uuidv4();
    console.log(`[Server] New connection: ${sessionId}`);

    const session = new MediaSession(sessionId, ws);
    sessions.set(sessionId, session);

    ws.on('message', async (data) => {
        try {
            const message = JSON.parse(data);
            await session.handleSignalingMessage(message);
        } catch (error) {
            console.error(`[Server] Error processing message from ${sessionId}:`, error);
        }
    });

    ws.on('close', () => {
        console.log(`[Server] Connection closed: ${sessionId}`);
        session.cleanup();
        sessions.delete(sessionId);
    });
});
