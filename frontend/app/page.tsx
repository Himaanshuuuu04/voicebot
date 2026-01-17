"use client";

import { useState, useRef, useEffect } from "react";
import Image from "next/image";

type ConnectionStatus = "disconnected" | "connecting" | "connected" | "error";
type MediaState = "IDLE" | "LISTENING" | "PROCESSING" | "SPEAKING" | "INTERRUPTED";
export default function Home() {
  const [status, setStatus] = useState<ConnectionStatus>("disconnected");
  const [error, setError] = useState<string | null>(null);
  const [isMicReady, setIsMicReady] = useState(false);
  const [state, setState] = useState<MediaState>("IDLE");
  
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const websocketRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, []);

  const connect = async () => {
    try {
      setStatus("connecting");
      setError(null);

      // 1. Get User Audio
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;
      setIsMicReady(true);
      console.log("Microphone access granted");

      // 2. Setup WebRTC
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });
      
      // Add local tracks to PeerConnection
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      // Handle incoming remote audio (Fake TTS)
      pc.ontrack = (event) => {
        console.log("Received remote track");
        const audioEl = document.createElement("audio");
        audioEl.srcObject = event.streams[0] || new MediaStream([event.track]);
        audioEl.autoplay = true;
        // audioEl.style.display = "none"; // Debug: Let's keep it in DOM just in case, but hidden
      };

      peerConnectionRef.current = pc;

      // 3. Connect to WebSocket
      const ws = new WebSocket("ws://localhost:8080");
      websocketRef.current = ws;

      ws.onopen = async () => {
        console.log("WebSocket Connected");
        setStatus("connected");

        // Create Offer
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        ws.send(JSON.stringify({ type: "offer", offer }));
      };

      ws.onclose = () => {
        console.log("WebSocket Disconnected");
        setStatus("disconnected");
        setState("IDLE");
        setIsMicReady(false);
      };

      ws.onerror = (event) => {
        console.error("WebSocket Error", event);
        setError("Connection failed. Is the backend running?");
        setStatus("error");
      };

      ws.onmessage = async (event) => {
        const message = JSON.parse(event.data);
        console.log("Signal received:", message.type);

        if (message.type === "answer") {
          await pc.setRemoteDescription(new RTCSessionDescription(message.answer));
        } else if (message.type === "ice-candidate") {
          if (message.candidate) {
            await pc.addIceCandidate(new RTCIceCandidate(message.candidate));
          }
        }else if (message.type === "state") {
          setState(message.state);
        }
      };

      

      pc.onicecandidate = (event) => {
        if (event.candidate && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ice-candidate", candidate: event.candidate }));
        }
      };

    } catch (err: any) {
      console.error("Connection failed:", err);
      setError(err.message || "Failed to access microphone or connect to server");
      setStatus("error");
      setIsMicReady(false);
    }
  };

  const disconnect = () => {
    if (websocketRef.current) {
      websocketRef.current.close();
      websocketRef.current = null;
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    setIsMicReady(false);
    setStatus("disconnected");
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-4 font-sans text-zinc-100">
      <div className="w-full max-w-md space-y-8 rounded-2xl bg-zinc-900/50 p-8 ring-1 ring-white/10 backdrop-blur-xl">
        <div className="text-center">
          <h1 className="text-3xl font-bold tracking-tight text-white">Voice Bot</h1>
          <p className="mt-2 text-sm text-zinc-400">Real-time WebRTC Audio Pipeline</p>
        </div>
        <div className="flex flex-col items-center justify-center py-12">
          <div className={`h-32 w-32 rounded-full border-4 flex items-center justify-center transition-all duration-500`}>
           {state === "LISTENING" && <p className="text-sm text-zinc-400">Listening...</p>}
           {state === "PROCESSING" && <p className="text-sm text-zinc-400">Processing...</p>}
           {state === "SPEAKING" && <p className="text-sm text-zinc-400">Speaking...</p>}
           {state === "INTERRUPTED" && <p className="text-sm text-zinc-400">Interrupted...</p>} 
           {state === "IDLE" && <p className="text-sm text-zinc-400">Idle...</p>}
          </div>
        </div>  
        {/* Status Display */}
        <div className="flex justify-center">
          <div className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            status === "connected" 
              ? "bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20" 
              : status === "connecting"
              ? "bg-amber-500/10 text-amber-400 ring-1 ring-amber-500/20"
              : status === "error"
              ? "bg-red-500/10 text-red-400 ring-1 ring-red-500/20"
              : "bg-zinc-800 text-zinc-400 ring-1 ring-zinc-700"
          }`}>
            <div className={`h-2 w-2 rounded-full ${
              status === "connected" ? "bg-emerald-400 animate-pulse" : 
              status === "connecting" ? "bg-amber-400 animate-pulse" :
              status === "error" ? "bg-red-400" : "bg-zinc-500"
            }`} />
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="rounded-lg bg-red-500/10 p-3 text-center text-xs text-red-400 ring-1 ring-red-500/20">
            {error}
          </div>
        )}

        {/* Controls */}
        <div className="space-y-4">
          {status === "disconnected" || status === "error" ? (
            <button
              onClick={connect}
              className="group relative flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-zinc-900 transition-all hover:bg-zinc-200 active:scale-95"
            >
              Start Connection
            </button>
          ) : (
            <button
              onClick={disconnect}
              disabled={status === "connecting"}
              className="group relative flex w-full items-center justify-center gap-2 rounded-xl bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-400 transition-all hover:bg-red-500/20 hover:text-red-300 ring-1 ring-red-500/20 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Disconnect
            </button>
          )}
        </div>

        {/* Info Area */}
        <div className="grid grid-cols-2 gap-4 text-xs text-zinc-500">
          <div className="flex flex-col items-center gap-1 rounded-lg bg-white/5 p-3">
            <span className={isMicReady ? "text-emerald-400" : "text-zinc-600"}>●</span>
            <span>Microphone</span>
            <span className="text-zinc-600">{isMicReady ? "Active" : "Inactive"}</span>
          </div>
          <div className="flex flex-col items-center gap-1 rounded-lg bg-white/5 p-3">
            <span className={status === "connected" ? "text-blue-400" : "text-zinc-600"}>●</span>
            <span>WebSocket</span>
            <span className="text-zinc-600">{status === "connected" ? "ws://localhost:8080" : "Not Connected"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
