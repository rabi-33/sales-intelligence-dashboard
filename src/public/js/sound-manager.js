/**
 * Procedural Audio Engine - Sound Manager
 * Uses Web Audio API with Oscillators instead of MP3 files
 * Generates all sounds programmatically using code
 */

class SoundManager {
    constructor() {
        // Create a single AudioContext for all sounds
        this.audioContext = null;
        this.ambientOscillator = null;
        this.ambientGain = null;
        this.isAmbientPlaying = false;

        // Initialize on first user interaction (required by browsers)
        this.initialized = false;
    }

    /**
     * Initialize the AudioContext
     * Must be called after user interaction due to browser autoplay policies
     */
    init() {
        if (this.initialized) return;

        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.initialized = true;
            console.log('🎵 Sound Manager initialized');
        } catch (error) {
            console.warn('Web Audio API not supported:', error);
        }
    }

    /**
     * Play a short, high-frequency beep for hover effects
     * Creates a sine wave at 800Hz for 0.05 seconds
     */
    playHover() {
        if (!this.initialized) this.init();
        if (!this.audioContext) return;

        try {
            const now = this.audioContext.currentTime;

            // Create oscillator for the beep
            const oscillator = this.audioContext.createOscillator();
            const gainNode = this.audioContext.createGain();

            // Configure the sound
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(800, now); // 800Hz

            // Envelope: quick fade in and out
            gainNode.gain.setValueAtTime(0, now);
            gainNode.gain.linearRampToValueAtTime(0.1, now + 0.01); // Fade in
            gainNode.gain.linearRampToValueAtTime(0, now + 0.05); // Fade out

            // Connect and play
            oscillator.connect(gainNode);
            gainNode.connect(this.audioContext.destination);

            oscillator.start(now);
            oscillator.stop(now + 0.05);
        } catch (error) {
            console.warn('Error playing hover sound:', error);
        }
    }

    /**
     * Play a 'computing' sound - R2-D2 style thinking sound
     * Rapidly loops through random frequencies for 2 seconds
     */
    playScan() {
        if (!this.initialized) this.init();
        if (!this.audioContext) return;

        try {
            const now = this.audioContext.currentTime;
            const duration = 2.0; // 2 seconds
            const stepDuration = 0.05; // Change frequency every 50ms
            const steps = Math.floor(duration / stepDuration);

            // Create oscillator and gain
            const oscillator = this.audioContext.createOscillator();
            const gainNode = this.audioContext.createGain();

            oscillator.type = 'square'; // Square wave for more robotic sound

            // Start with a base frequency
            let currentTime = now;
            oscillator.frequency.setValueAtTime(400, currentTime);

            // Create random frequency jumps (R2-D2 effect)
            for (let i = 0; i < steps; i++) {
                currentTime += stepDuration;
                // Random frequency between 300Hz and 1200Hz
                const randomFreq = 300 + Math.random() * 900;
                oscillator.frequency.setValueAtTime(randomFreq, currentTime);
            }

            // Envelope: fade in and out
            gainNode.gain.setValueAtTime(0, now);
            gainNode.gain.linearRampToValueAtTime(0.15, now + 0.1); // Fade in
            gainNode.gain.setValueAtTime(0.15, now + duration - 0.2); // Hold
            gainNode.gain.linearRampToValueAtTime(0, now + duration); // Fade out

            // Connect and play
            oscillator.connect(gainNode);
            gainNode.connect(this.audioContext.destination);

            oscillator.start(now);
            oscillator.stop(now + duration);
        } catch (error) {
            console.warn('Error playing scan sound:', error);
        }
    }

    /**
     * Play a Major Triad chord (C-E-G) for success
     * Uses three oscillators fading out over 1 second
     */
    playSuccess() {
        if (!this.initialized) this.init();
        if (!this.audioContext) return;

        try {
            const now = this.audioContext.currentTime;
            const duration = 1.0;

            // Major triad frequencies (C4-E4-G4)
            const frequencies = [
                261.63, // C4
                329.63, // E4
                392.00  // G4
            ];

            // Create three oscillators for the chord
            frequencies.forEach((freq, index) => {
                const oscillator = this.audioContext.createOscillator();
                const gainNode = this.audioContext.createGain();

                oscillator.type = 'sine';
                oscillator.frequency.setValueAtTime(freq, now);

                // Stagger the start slightly for a more pleasant sound
                const startDelay = index * 0.05;

                // Envelope: quick attack, sustained decay
                gainNode.gain.setValueAtTime(0, now + startDelay);
                gainNode.gain.linearRampToValueAtTime(0.2, now + startDelay + 0.05); // Attack
                gainNode.gain.exponentialRampToValueAtTime(0.01, now + duration); // Decay

                // Connect and play
                oscillator.connect(gainNode);
                gainNode.connect(this.audioContext.destination);

                oscillator.start(now + startDelay);
                oscillator.stop(now + duration);
            });
        } catch (error) {
            console.warn('Error playing success sound:', error);
        }
    }

    /**
     * Start ambient background hum
     * Creates a low-frequency sine wave (50Hz) loop
     */
    startAmbient() {
        if (!this.initialized) this.init();
        if (!this.audioContext) return;
        if (this.isAmbientPlaying) return;

        try {
            // Create oscillator for ambient sound
            this.ambientOscillator = this.audioContext.createOscillator();
            this.ambientGain = this.audioContext.createGain();

            // Low frequency sine wave for deep hum
            this.ambientOscillator.type = 'sine';
            this.ambientOscillator.frequency.setValueAtTime(50, this.audioContext.currentTime);

            // Very low volume for background
            this.ambientGain.gain.setValueAtTime(0, this.audioContext.currentTime);
            this.ambientGain.gain.linearRampToValueAtTime(0.03, this.audioContext.currentTime + 2);

            // Add a second oscillator for richer ambient sound
            const oscillator2 = this.audioContext.createOscillator();
            oscillator2.type = 'sine';
            oscillator2.frequency.setValueAtTime(75, this.audioContext.currentTime); // Slightly higher

            // Connect both oscillators to the same gain
            this.ambientOscillator.connect(this.ambientGain);
            oscillator2.connect(this.ambientGain);
            this.ambientGain.connect(this.audioContext.destination);

            // Start playing
            this.ambientOscillator.start();
            oscillator2.start();

            this.isAmbientPlaying = true;
            console.log('🎵 Ambient sound started');
        } catch (error) {
            console.warn('Error starting ambient sound:', error);
        }
    }

    /**
     * Stop ambient background sound
     */
    stopAmbient() {
        if (!this.isAmbientPlaying || !this.ambientOscillator) return;

        try {
            const now = this.audioContext.currentTime;

            // Fade out before stopping
            this.ambientGain.gain.linearRampToValueAtTime(0, now + 1);

            // Stop after fade out
            setTimeout(() => {
                if (this.ambientOscillator) {
                    this.ambientOscillator.stop();
                    this.ambientOscillator = null;
                    this.ambientGain = null;
                    this.isAmbientPlaying = false;
                    console.log('🎵 Ambient sound stopped');
                }
            }, 1000);
        } catch (error) {
            console.warn('Error stopping ambient sound:', error);
        }
    }

    /**
     * Play a generic notification beep
     */
    playNotification() {
        if (!this.initialized) this.init();
        if (!this.audioContext) return;

        try {
            const now = this.audioContext.currentTime;

            // Two-tone notification
            const oscillator = this.audioContext.createOscillator();
            const gainNode = this.audioContext.createGain();

            oscillator.type = 'sine';

            // First tone
            oscillator.frequency.setValueAtTime(600, now);
            // Second tone
            oscillator.frequency.setValueAtTime(800, now + 0.1);

            // Envelope
            gainNode.gain.setValueAtTime(0, now);
            gainNode.gain.linearRampToValueAtTime(0.15, now + 0.02);
            gainNode.gain.setValueAtTime(0.15, now + 0.08);
            gainNode.gain.linearRampToValueAtTime(0, now + 0.2);

            // Connect and play
            oscillator.connect(gainNode);
            gainNode.connect(this.audioContext.destination);

            oscillator.start(now);
            oscillator.stop(now + 0.2);
        } catch (error) {
            console.warn('Error playing notification sound:', error);
        }
    }

    /**
     * Play an error sound
     */
    playError() {
        if (!this.initialized) this.init();
        if (!this.audioContext) return;

        try {
            const now = this.audioContext.currentTime;

            // Descending tone for error
            const oscillator = this.audioContext.createOscillator();
            const gainNode = this.audioContext.createGain();

            oscillator.type = 'sawtooth'; // Harsher sound for error

            // Descending frequency
            oscillator.frequency.setValueAtTime(400, now);
            oscillator.frequency.exponentialRampToValueAtTime(200, now + 0.3);

            // Envelope
            gainNode.gain.setValueAtTime(0, now);
            gainNode.gain.linearRampToValueAtTime(0.2, now + 0.02);
            gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

            // Connect and play
            oscillator.connect(gainNode);
            gainNode.connect(this.audioContext.destination);

            oscillator.start(now);
            oscillator.stop(now + 0.3);
        } catch (error) {
            console.warn('Error playing error sound:', error);
        }
    }
}

// Create and export a singleton instance
const soundManager = new SoundManager();

// Auto-initialize on first user interaction
document.addEventListener('click', () => soundManager.init(), { once: true });
document.addEventListener('keydown', () => soundManager.init(), { once: true });
