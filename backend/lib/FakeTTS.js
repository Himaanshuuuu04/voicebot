class FakeTTS {
    constructor(source) {
        this.source = source;
        this.interval = null;
        this.frequency = 440; // Hz
        this.sampleRate = 48000; // WebRTC default is usually 48k
        this.phase = 0;
        this.frameDuration = 10; // ms (wrtc often enforces 10ms chunks)
    }

    start(optionsOrCallback) {
        if (this.interval) return;

        let onStart, onComplete;
        if (typeof optionsOrCallback === 'function') {
            onComplete = optionsOrCallback;
        } else if (typeof optionsOrCallback === 'object') {
            onStart = optionsOrCallback.onStart;
            onComplete = optionsOrCallback.onComplete;
        }

        const samplesPerFrame = this.sampleRate / 100; // 10ms = 1/100th of a second (480 samples)
        const buffer = new Int16Array(samplesPerFrame);
        
        // Generate audio for 5 seconds roughly, or infinite until stop
        // Let's emulate a "response" that lasts 3 seconds
        const duration = 3000; 
        const startTime = Date.now();

        // 1. Emit START event (Simulate "Time to First Byte" / Streaming Start)
        if (onStart) onStart();

        this.interval = setInterval(() => {
             // Check if done
             if (Date.now() - startTime > duration) {
                this.stop();
                if (onComplete) onComplete();
                return;
             }

            // Generate Square Wave (Maximum Loudness)
            for (let i = 0; i < samplesPerFrame; i++) {
                const sineValue = Math.sin(2 * Math.PI * this.frequency * this.phase / this.sampleRate);
                // Math.sign returns 1 or -1 (or 0). Multiply by max amplitude.
                const sample = Math.sign(sineValue) * 0.05 * 32767; 
                buffer[i] = sample;
                this.phase++;
            }

            // Push to WebRTC Source
            try {
                this.source.onData({
                    samples: buffer,
                    sampleRate: this.sampleRate,
                    bitsPerSample: 16,
                    channelCount: 1,
                    numberOfFrames: samplesPerFrame
                });
            } catch (e) {
                console.error("TTS push failed", e);
                this.stop();
            }

        }, this.frameDuration);
    }

    stop() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
            this.phase = 0;
        }
    }
}

module.exports = { FakeTTS };
