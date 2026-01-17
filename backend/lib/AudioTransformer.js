class AudioTransformer {
    constructor(options = {}) {
        this.targetSampleRate = options.targetSampleRate || 16000;
        this.targetFrameMs = options.targetFrameMs || 20;
        this.onFrame = null;

        this.buffer = new Int16Array(0);
        this.targetFrameSize = (this.targetSampleRate * this.targetFrameMs) / 1000; // 320 samples
    }

    process(data) {
        const { samples, sampleRate, channelCount } = data;
        
        // 1. Downsample & Mix to Mono
        const ratio = sampleRate / this.targetSampleRate;
        const newLength = Math.floor(samples.length / channelCount / ratio);
        const resampled = new Int16Array(newLength);

        if (channelCount === 1 && ratio === 1) {
             // Optimization: Fast path
             this.appendToBuffer(samples);
             return;
        }

        for (let i = 0; i < newLength; i++) {
            const srcIndex = Math.floor(i * ratio) * channelCount;
            
            let sample = 0;
            // Mix channels (Average)
            for (let c = 0; c < channelCount; c++) {
                sample += samples[srcIndex + c];
            }
            resampled[i] = sample / channelCount;
        }

        this.appendToBuffer(resampled);
    }

    appendToBuffer(newData) {
        // Concat to existing buffer
        const newBuffer = new Int16Array(this.buffer.length + newData.length);
        newBuffer.set(this.buffer);
        newBuffer.set(newData, this.buffer.length);
        this.buffer = newBuffer;

        // Extract complete frames
        while (this.buffer.length >= this.targetFrameSize) {
            const frame = this.buffer.slice(0, this.targetFrameSize);
            this.buffer = this.buffer.slice(this.targetFrameSize);
            
            if (this.onFrame) {
                this.onFrame(frame);
            }
        }
    }
}

module.exports = { AudioTransformer };
