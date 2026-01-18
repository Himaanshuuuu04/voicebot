"use client";

import { useState, useRef, useEffect } from "react";
import AudioVisualizer from "./components/AudioVisualizer";

type ConnectionStatus = "disconnected" | "connecting" | "connected" | "error";
type MediaState = "IDLE" | "LISTENING" | "PROCESSING" | "SPEAKING" | "INTERRUPTED";

export default function Home() {
  const [status, setStatus] = useState<ConnectionStatus>("disconnected");
  const [mediaState, setMediaState] = useState<MediaState>("IDLE");
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const websocketRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null); // For visualizer

  // Timer Logic
  useEffect(() => {
    let interval: NodeJS.Timeout | undefined;
    if (status === "connected") {
      interval = setInterval(() => setDuration(d => d + 1), 1000);
    } else {
      setDuration(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [status]);

  // Cleanup
  useEffect(() => {
    return () => disconnect();
  }, []);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const connect = async () => {
    try {
      setStatus("connecting");
      setError(null);

      // 1. Get User Audio
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      // 2. Setup WebRTC
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });
      
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (event) => {
        console.log("Received remote track", event.streams[0]?.id);
        
        let stream = event.streams[0];
        if (!stream) {
            stream = new MediaStream([event.track]);
        }
        remoteStreamRef.current = stream;

        // Audio Element Logic
        if (!remoteAudioRef.current) {
          remoteAudioRef.current = document.createElement("audio");
          remoteAudioRef.current.autoplay = true;
          document.body.appendChild(remoteAudioRef.current);
        }

        remoteAudioRef.current.srcObject = stream;
        
        remoteAudioRef.current.play().catch(e => {
          console.error("Autoplay failed:", e);
        });
      };

      peerConnectionRef.current = pc;

      // 3. Connect to WebSocket
      const ws = new WebSocket(process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8080");
      websocketRef.current = ws;

      ws.onopen = async () => {
        console.log("WebSocket Connected");
        setStatus("connected");
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        ws.send(JSON.stringify({ type: "offer", offer }));
      };

      ws.onclose = () => {
        setStatus("disconnected");
        setMediaState("IDLE");
      };

      ws.onmessage = async (event) => {
        const message = JSON.parse(event.data);
        if (message.type === "answer") {
          await pc.setRemoteDescription(new RTCSessionDescription(message.answer));
        } else if (message.type === "ice-candidate") {
          if (message.candidate) {
            await pc.addIceCandidate(new RTCIceCandidate(message.candidate));
          }
        } else if (message.type === "state") {
          setMediaState(message.state);
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ice-candidate", candidate: event.candidate }));
        }
      };

    } catch (err: any) {
      console.error("Connection failed:", err);
      setError(err.message);
      setStatus("error");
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
    if (remoteAudioRef.current) {
        remoteAudioRef.current.pause();
        remoteAudioRef.current.remove();
        remoteAudioRef.current = null;
    }
    setStatus("disconnected");
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-black font-sans text-white">
      {/* Header */}
      <div className="absolute top-8 w-full text-center">
        <h1 className="text-xl font-medium text-zinc-400">Voice Assistant</h1>
        {status === "connected" && (
            <p className="mt-2 text-sm font-mono text-emerald-500">{formatTime(duration)}</p>
        )}
      </div>

      {/* Main Content */}
      <div className="relative flex w-full max-w-2xl flex-col items-center gap-12 p-8">
        
        {/* Status Orb / Visualizer */}
        <div className="relative flex h-64 w-full items-center justify-center">
           {status === "connected" ? (
             <div className="absolute inset-0 flex flex-col items-center justify-center">
                {/* Bot Visualizer */}
                <div className="w-full h-32">
                    <AudioVisualizer 
                        stream={remoteStreamRef.current} 
                        isActive={mediaState === "SPEAKING"} 
                        color="#3b82f6" // Blue for Bot
                    />
                </div>
                
                {/* Status Text Overlay */}
                <div className=" flex flex-col items-center gap-2">
                    <div className={`h-4 w-4 rounded-full transition-all duration-300 ${
                        mediaState === "LISTENING" ? "bg-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.5)]" :
                        mediaState === "PROCESSING" ? "bg-amber-500 animate-pulse" :
                        mediaState === "SPEAKING" ? "bg-blue-500 shadow-[0_0_30px_rgba(59,130,246,0.6)]" :
                        "bg-zinc-700"
                    }`} />
                    <span className="text-sm font-medium tracking-wide text-zinc-300">
                        {mediaState === "LISTENING" && "Listening..."}
                        {mediaState === "PROCESSING" && "Thinking..."}
                        {mediaState === "SPEAKING" && "Speaking..."}
                        {mediaState === "INTERRUPTED" && "Interrupted!"}
                        {mediaState === "IDLE" && "Idle"}
                    </span>
                </div>
             </div>
           ) : (
                <div className="h-32 w-32 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                    <span className="text-zinc-600">Offline</span>
                </div>
           )}
        </div>

        {/* User Visualizer (Mic) */}
        {status === "connected" && (
            <div className="h-32 opacity-50">
                <AudioVisualizer 
                    stream={mediaStreamRef.current} 
                    isActive={true} 
                    color="#10b981" // Green for User
                />
            </div>
        )}

        {/* Controls */}
        <div className="flex items-center gap-6">
            {status === "disconnected" || status === "error" ? (
                <button
                    onClick={connect}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition-all hover:bg-emerald-500 hover:scale-105 active:scale-95"
                >
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                </button>
            ) : (
                <button
                    onClick={disconnect}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white shadow-lg transition-all hover:bg-red-500 hover:scale-105 active:scale-95"
                >
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
            )}
        </div>

        {error && (
             <p className="absolute bottom-8 text-xs text-red-500">{error}</p>
        )}
      </div>
    </div>
  );
}
