# Real-Time Voice Bot Documentation

## 1. System Overview
This project simulates a **Media Gateway** for a real-time voice bot. It uses **WebRTC** for low-latency audio streaming between a browser client and a Node.js server. The system features a custom state machine to handle voice activity detection (VAD), barge-in interruptions, and simulated AI processing.

## 2. Architecture

```mermaid
graph TD
    User((User)) <-->|Mic/Speaker| Browser[Browser Client]
    Browser <-->|WebRTC Audio| Server[Node.js Media Server]
    
    subgraph "Node.js Server"
        MediaSession[MediaSession Manager]
        Transformer[Audio Transformer]
        FakeSTT[Fake STT Engine]
        FakeTTS[Fake TTS Engine]
        
        MediaSession -->|Raw Audio| Transformer
        Transformer -->|16kHz PCM| FakeSTT
        FakeSTT -->|Events/Transcript| MediaSession
        MediaSession -->|Text| FakeTTS
        FakeTTS -->|Audio Stream| MediaSession
    end
```

### Key Components

| Component | Responsibility | Implementation Details |
| :--- | :--- | :--- |
| **MediaSession** | Orchestrator | Manages WebRTC PeerConnection, state transitions, and coordination between STT/TTS. |
| **AudioTransformer** | Audio Processing | Downsamples incoming audio to 16kHz mono and frames it into 20ms chunks. |
| **FakeSTT** | Simulated Ears | Performs RMS-based VAD. Emits "Partial" events during speech and "Final" events after silence. |
| **FakeTTS** | Simulated Voice | Generates raw PCM sine waves to simulate synthesized speech. Streaming, cancelable. |

## 3. Data Flow

1.  **Ingest**: Browser captures audio -> WebRTC -> Node.js `RTCAudioSink`.
2.  **Processing**: `AudioTransformer` converts raw frames to 16kHz mono.
3.  **Listening**: `FakeSTT` calculates RMS.
    *   If `RMS > Threshold`: Emit `Speech START`. State -> `PROCESSING` (or `INTERRUPTED`).
    *   If `Silence > 500ms`: Emit `Speech END` and `Final Transcript`.
4.  **Thinking**: `MediaSession` consumes `Final Transcript`. State -> `PROCESSING`.
5.  **Speaking**: `MediaSession` triggers `FakeTTS`. State -> `SPEAKING`.
    *   `FakeTTS` generates PCM frames -> `MediaSession` -> `RTCAudioSource` -> WebRTC -> Browser.

## 4. Barge-In Logic (Mandatory Feature)

The system supports **immediate interruption** of playback when the user speaks.

**Mechanism:**
1.  User starts speaking while system is in `SPEAKING` state.
2.  `FakeSTT` detects high RMS -> emits `Speech START`.
3.  `MediaSession` detects `state === SPEAKING`.
4.  **Action**:
    *   Call `tts.stop()`: Stops the audio generation interval immediately.
    *   Transition to `INTERRUPTED` state.
    *   Immediately transition to `PROCESSING` to ensure the interrupting command is captured and processed.
5.  **Result**: The bot stops talking instantly and listens to the user's new command.

## 5. State Machine

The session moves through explicit states:

-   `IDLE`: Connection established, waiting.
-   `LISTENING`: Actively analyzing input audio.
-   `PROCESSING`: Speech detected, waiting for final transcript.
-   `SPEAKING`: Bot is currently streaming audio to the user.
-   `INTERRUPTED`: Transient state during barge-in.

## 6. Performance Metrics

Real-time performance is logged to the server console:

*   **WebRTC Connection Time**: Latency from handshake to `connected` state.
*   **STT Final Latency**: Time from "Speech End" (silence) to "Final Transcript".
*   **TTS Streaming Latency**: Time from "Bot Trigger" to "First Audio Byte".
*   **Barge-In Latency**: Time from "User Speech Start" to "Interruption Logic Executed" (typically < 10ms).

## 7. Configuration

*   **Sample Rate**: 16000Hz (Internal processing) / 48000Hz (WebRTC default).
*   **Frame Size**: 20ms (320 samples at 16k).
*   **VAD Threshold**: 0.01 RMS.
*   **Silence Duration**: 500ms.
