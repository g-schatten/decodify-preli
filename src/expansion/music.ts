/** Optional MP3 soundtrack. Retry playback on real browser user gestures. */
export class CampaignMusic {
    private readonly audio = new Audio();
    private muted = false;
    private disposed = false;
    private pending = false;
    private unavailable = false;
    private track: string;
    private generation = 0;

    constructor(boss: boolean) {
        this.track = boss ? 'boss.mp3' : 'bgm.mp3';
        this.audio.loop = true;
        this.audio.preload = 'auto';
        this.audio.volume = 0.45;
        this.audio.addEventListener('error', this.onError);
        this.setTrack(this.track);
        window.addEventListener('keydown', this.onGesture, true);
        window.addEventListener('pointerdown', this.onGesture, true);
        window.addEventListener('pointerup', this.onGesture, true);
    }

    get active(): boolean {
        return !this.audio.paused && !this.audio.ended && !this.muted && !this.unavailable;
    }

    private setTrack(name: string): void {
        this.generation++;
        this.pending = false;
        this.track = name;
        this.audio.src = new URL(`${import.meta.env.BASE_URL}audio/${name}`, document.baseURI).href;
    }

    private onGesture = (event: Event): void => {
        if (event.isTrusted) this.start();
    };

    private onError = (): void => {
        if (this.disposed || this.unavailable) return;
        console.warn('[Decodify audio] Could not load:', this.audio.src, this.audio.error);
        if (this.track === 'boss.mp3') {
            this.setTrack('bgm.mp3');
            this.start();
        } else {
            this.unavailable = true;
            this.audio.pause();
        }
    };

    start(): void {
        if (this.disposed || this.muted || this.unavailable || this.pending || !this.audio.paused) return;
        this.pending = true;
        const generation = this.generation;
        void this.audio.play().catch((error: unknown) => {
            if (this.disposed || generation !== this.generation) return;
            if (error instanceof DOMException && error.name === 'NotAllowedError') {
                console.debug('[Decodify audio] Waiting for next user interaction.');
            } else if (error instanceof DOMException && error.name === 'NotSupportedError') {
                this.onError();
            } else {
                console.warn('[Decodify audio] Playback failed:', error);
            }
        }).finally(() => {
            if (generation === this.generation) this.pending = false;
        });
    }

    toggle(): boolean {
        this.muted = !this.muted;
        this.audio.muted = this.muted;
        if (this.muted) this.audio.pause();
        else this.start();
        return this.muted;
    }

    stop(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.generation++;
        window.removeEventListener('keydown', this.onGesture, true);
        window.removeEventListener('pointerdown', this.onGesture, true);
        window.removeEventListener('pointerup', this.onGesture, true);
        this.audio.removeEventListener('error', this.onError);
        this.audio.pause();
        this.audio.removeAttribute('src');
        this.audio.load();
    }
}
