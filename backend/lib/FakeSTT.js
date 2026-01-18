class FakeSTT {
    constructor(options = {}) {
        this.threshold = options.threshold || 0.01; // RMS threshold
        this.silenceDuration = options.silenceDuration || 500; // ms
        
        this.isSpeaking = false;
        this.silenceStartTime = null;
        this.onSpeechStart = null;
        this.onSpeechEnd = null;
    }

    process(int16Data) {
        // Calculate RMS
        let sumSquares = 0;
        for (let i = 0; i < int16Data.length; i++) {
            const normalized = int16Data[i] / 32768.0; // Normalize 16-bit int to -1.0..1.0
            sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / int16Data.length);

        if (rms > this.threshold) {
            // Voice detected
            if (!this.isSpeaking) {
                this.isSpeaking = true;
                if (this.onSpeechStart) this.onSpeechStart();
                this.startPartialEmission();
            }
            this.silenceStartTime = null;
        } else {
            // Silence
            if (this.isSpeaking) {
                if (!this.silenceStartTime) {
                    this.silenceStartTime = Date.now();
                } else if (Date.now() - this.silenceStartTime > this.silenceDuration) {
                    this.isSpeaking = false;
                    this.silenceStartTime = null;
                    this.stopPartialEmission();
                    if (this.onSpeechEnd) this.onSpeechEnd();
                    if (this.onTranscript) this.onTranscript({ type: "final", text: "Hello world" });
                }
            }
        }
    }

    startPartialEmission() {
        if (this.partialInterval) clearInterval(this.partialInterval);
        this.partialInterval = setInterval(() => {
            if (this.onTranscript) {
                this.onTranscript({ type: "partial", text: "Hello..." });
            }
        }, 200);
    }

    stopPartialEmission() {
        if (this.partialInterval) {
            clearInterval(this.partialInterval);
            this.partialInterval = null;
        }
    }
}

module.exports = { FakeSTT };
