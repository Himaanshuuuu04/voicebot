const { RTCPeerConnection, nonstandard } = require('@roamhq/wrtc');
const { FakeSTT } = require('./FakeSTT');
const { FakeTTS } = require('./FakeTTS');

const { RTCAudioSink, RTCAudioSource } = nonstandard;

const STATES = {
    IDLE: 'IDLE',
    LISTENING: 'LISTENING',
    PROCESSING: 'PROCESSING',
    SPEAKING: 'SPEAKING',
    INTERRUPTED: 'INTERRUPTED'
};

class MediaSession {
    constructor(id, ws) {
        this.id = id;
        this.ws = ws;
        this.state = STATES.IDLE;
        
        // RTCPeerConnection configuration
        this.peerConnection = new RTCPeerConnection({
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' }
            ]
        });

        // Audio Handling
        this.audioSource = new RTCAudioSource();
        this.audioTrack = this.audioSource.createTrack();
        this.peerConnection.addTrack(this.audioTrack); // Send TTS track
        
        this.stt = new FakeSTT();
        this.tts = new FakeTTS(this.audioSource);

        this.setupSTT();

        // Event Handlers
        this.peerConnection.onicecandidate = this.handleICECandidate.bind(this);
        this.peerConnection.onconnectionstatechange = this.handleConnectionStateChange.bind(this);
        this.peerConnection.ontrack = this.handleTrack.bind(this);

        // Start listening
        this.transitionTo(STATES.LISTENING);
    }

    setupSTT() {
        this.stt.onSpeechStart = () => {
            console.log(`[Session ${this.id}] Speech START detected`);
            
            if (this.state === STATES.SPEAKING) {
                this.transitionTo(STATES.INTERRUPTED);
            } else if (this.state === STATES.LISTENING) {
                this.transitionTo(STATES.PROCESSING);
            }
        };

        this.stt.onSpeechEnd = () => {
            console.log(`[Session ${this.id}] Speech END detected`);
            
            if (this.state === STATES.PROCESSING) {
                // Simulate "AI" delay then speak
                setTimeout(() => {
                    this.transitionTo(STATES.SPEAKING);
                }, 100); 
            }
        };
    }

    transitionTo(newState) {
        if (this.state === newState) return;

        console.log(`[Session ${this.id}] State Change: ${this.state} -> ${newState}`);
        this.state = newState;
        
        // Notify client of state change
        if (this.ws.readyState === 1) {
            this.ws.send(JSON.stringify({ type: 'state', state: newState }));
        }

        // State Side Effects
        switch (newState) {
            case STATES.LISTENING:
                // Ready for input
                break;
            case STATES.PROCESSING:
                // Waiting for end of query
                break;
            case STATES.SPEAKING:
                this.tts.start(() => {
                     // On Complete
                     this.transitionTo(STATES.LISTENING);
                });
                break;
            case STATES.INTERRUPTED:
                this.tts.stop();
                // Immediately go back to listening after interruption
                this.transitionTo(STATES.LISTENING);
                break;
        }
    }

    send(type, payload) {
        if (this.ws.readyState === 1) { // OPEN
            this.ws.send(JSON.stringify({ type, ...payload }));
        }
    }

    handleICECandidate(event) {
        if (event.candidate) {
            this.send('ice-candidate', { candidate: event.candidate });
        }
    }

    handleConnectionStateChange() {
        console.log(`[Session ${this.id}] Connection State: ${this.peerConnection.connectionState}`);
        if (this.peerConnection.connectionState === 'closed' || 
            this.peerConnection.connectionState === 'failed' ||
            this.peerConnection.connectionState === 'disconnected') {
            this.cleanup();
        }
    }

    handleTrack(event) {
        console.log(`[Session ${this.id}] Track received: ${event.track.kind}`);
        if (event.track.kind === 'audio') {
            const { AudioTransformer } = require('./AudioTransformer');
            const transformer = new AudioTransformer();
            
            // Pipe transformed frames to STT
            transformer.onFrame = (frame) => {
                this.stt.process(frame);
            };

            const sink = new RTCAudioSink(event.track);
            sink.ondata = (data) => {
                // pipe raw data to transformer
                transformer.process(data);
            };
        }
    }

    async handleSignalingMessage(message) {
        try {
            switch (message.type) {
                case 'offer':
                    await this.peerConnection.setRemoteDescription(message.offer);
                    const answer = await this.peerConnection.createAnswer();
                    await this.peerConnection.setLocalDescription(answer);
                    this.send('answer', { answer });
                    break;
                
                case 'answer': 
                    await this.peerConnection.setRemoteDescription(message.answer);
                    break;

                case 'ice-candidate':
                    if (message.candidate) {
                        await this.peerConnection.addIceCandidate(message.candidate);
                    }
                    break;
            }
        } catch (error) {
            console.error(`[Session ${this.id}] Signaling Error:`, error);
        }
    }

    cleanup() {
        console.log(`[Session ${this.id}] Cleaning up`);
        this.tts.stop();
        
        this.peerConnection.close();
    }
}

module.exports = { MediaSession, STATES };
