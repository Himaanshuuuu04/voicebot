class FakeTTS {
    constructor(source) {
        this.source = source;
        this.interval = null;
        this.frequency = 440; // Hz
        this.sampleRate = 48000; // WebRTC default is usually 48k
        this.phase = 0;
        this.frameDuration = 10; // ms (wrtc often enforces 10ms chunks)
    }

    start(onComplete) {
        if (this.interval) return;

        const samplesPerFrame = this.sampleRate / 100; // 10ms = 1/100th of a second (480 samples)
        const buffer = new Int16Array(samplesPerFrame);
        
        // Generate audio for 5 seconds roughly, or infinite until stop
        // Let's emulate a "response" that lasts 3 seconds
        const duration = 3000; 
        const startTime = Date.now();

        this.interval = setInterval(() => {
             // Check if done
             if (Date.now() - startTime > duration) {
                this.stop();
                if (onComplete) onComplete();
                return;
             }

            // Generate Sine Wave
            for (let i = 0; i < samplesPerFrame; i++) {
                const sample = Math.sin(2 * Math.PI * this.frequency * this.phase / this.sampleRate);
                buffer[i] = sample * 0.5 * 32767; // 50% volume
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
