import type { VoiceSignalType } from './types.ts';

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  polite: boolean;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class VoiceChatManager {
  private localStream: MediaStream | null = null;
  private micEnabled = false;
  private localId = '';
  private peers: Map<string, PeerEntry> = new Map();
  private sendSignal: (targetId: string, signalType: VoiceSignalType, data: string) => void;
  private onStatusChange: (micEnabled: boolean, voicePeers: number) => void;
  private onToast: (msg: string) => void;

  constructor(opts: {
    sendSignal: (targetId: string, signalType: VoiceSignalType, data: string) => void;
    onStatusChange: (micEnabled: boolean, voicePeers: number) => void;
    onToast: (msg: string) => void;
  }) {
    this.sendSignal = opts.sendSignal;
    this.onStatusChange = opts.onStatusChange;
    this.onToast = opts.onToast;
  }

  public setLocalId(id: string) {
    this.localId = id;
  }

  public isMicEnabled(): boolean {
    return this.micEnabled;
  }

  public getActivePeerCount(): number {
    let count = 0;
    this.peers.forEach((p) => {
      if (p.pc.connectionState === 'connected' || p.pc.iceConnectionState === 'connected') {
        count++;
      }
    });
    return count;
  }

  public async toggleMic(): Promise<boolean> {
    if (this.micEnabled) {
      this.disableMic();
      return false;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.onToast('ഈ ബ്രൗസറിൽ മൈക്ക് വോയ്‌സ് ചാറ്റ് ലഭ്യമല്ല. ടെക്സ്റ്റ് ചാറ്റ് ഉപയോഗിക്കാം.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.localStream = stream;
      this.micEnabled = true;

      // Attach local audio tracks to existing peer connections and negotiate
      this.peers.forEach((entry, peerId) => {
        const senders = entry.pc.getSenders();
        stream.getTracks().forEach((track) => {
          const already = senders.some((s) => s.track && s.track.kind === 'audio');
          if (!already) {
            entry.pc.addTrack(track, stream);
          } else {
            const audioSender = senders.find((s) => s.track?.kind === 'audio');
            audioSender?.replaceTrack(track).catch(() => {});
          }
        });
        this.createAndSendOffer(peerId, entry.pc).catch(() => {});
      });

      this.onStatusChange(true, this.getActivePeerCount());
      this.onToast('മൈക്ക് ഓൺ ചെയ്തു! കൂട്ടുകാരോട് സംസാരിക്കാം.');
      return true;
    } catch {
      this.micEnabled = false;
      this.onStatusChange(false, this.getActivePeerCount());
      this.onToast('മൈക്ക് അനുമതി ലഭിച്ചില്ല. ബ്രൗസർ സെറ്റിംഗ്സ് പരിശോധിക്കുക.');
      return false;
    }
  }

  public disableMic() {
    this.micEnabled = false;
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.peers.forEach((entry) => {
      entry.pc.getSenders().forEach((s) => {
        if (s.track) {
          try {
            entry.pc.removeTrack(s);
          } catch {
            // ignore
          }
        }
      });
    });
    this.onStatusChange(false, this.getActivePeerCount());
  }

  public ensurePeer(peerId: string, remoteMicOn: boolean) {
    if (!peerId || !this.localId || peerId === this.localId) return;
    if (!this.micEnabled && !remoteMicOn) return;

    if (!this.peers.has(peerId)) {
      const entry = this.createPeer(peerId);
      // Deterministic offer initiator so both sides don't collide
      if (this.localId < peerId || this.micEnabled) {
        this.createAndSendOffer(peerId, entry.pc).catch(() => {});
      }
    }
  }

  public removePeer(peerId: string) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    try {
      entry.pc.close();
    } catch {
      // ignore
    }
    try {
      entry.audioEl.srcObject = null;
      entry.audioEl.remove();
    } catch {
      // ignore
    }
    this.peers.delete(peerId);
    this.onStatusChange(this.micEnabled, this.getActivePeerCount());
  }

  public async handleSignal(fromId: string, signalType: VoiceSignalType, data: unknown) {
    if (!fromId || fromId === this.localId || data == null) return;
    let entry = this.peers.get(fromId);
    if (!entry) {
      entry = this.createPeer(fromId);
    }

    const parsed = typeof data === 'string' ? JSON.parse(data) : data;

    try {
      if (signalType === 'offer') {
        const desc = parsed as RTCSessionDescriptionInit;
        if (entry.pc.signalingState !== 'stable') {
          if (!entry.polite) return;
          await Promise.all([
            entry.pc.setLocalDescription({ type: 'rollback' }),
            entry.pc.setRemoteDescription(desc),
          ]);
        } else {
          await entry.pc.setRemoteDescription(desc);
        }
        if (this.localStream) {
          const senders = entry.pc.getSenders();
          this.localStream.getTracks().forEach((track) => {
            if (!senders.some((s) => s.track?.kind === 'audio')) {
              entry!.pc.addTrack(track, this.localStream!);
            }
          });
        }
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        if (entry.pc.localDescription) {
          this.sendSignal(fromId, 'answer', JSON.stringify(entry.pc.localDescription));
        }
      } else if (signalType === 'answer') {
        const desc = parsed as RTCSessionDescriptionInit;
        if (entry.pc.signalingState === 'have-local-offer') {
          await entry.pc.setRemoteDescription(desc);
        }
      } else if (signalType === 'ice') {
        const candidate = parsed as RTCIceCandidateInit;
        if (candidate && entry.pc.remoteDescription) {
          await entry.pc.addIceCandidate(candidate);
        }
      }
    } catch {
      // Ignore transient negotiation race
    }
  }

  private createPeer(peerId: string): PeerEntry {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');
    audioEl.style.display = 'none';
    document.body.appendChild(audioEl);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => pc.addTrack(track, this.localStream!));
    } else {
      // Receive-only transceiver so we can hear teammates even before turning our mic on
      try {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      } catch {
        // ignore
      }
    }

    pc.ontrack = (ev) => {
      const [stream] = ev.streams;
      if (stream) {
        audioEl.srcObject = stream;
        audioEl.play().catch(() => {});
      }
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(peerId, 'ice', JSON.stringify(ev.candidate));
      }
    };

    pc.onconnectionstatechange = () => {
      this.onStatusChange(this.micEnabled, this.getActivePeerCount());
    };

    const entry: PeerEntry = {
      pc,
      audioEl,
      polite: this.localId > peerId,
    };
    this.peers.set(peerId, entry);
    return entry;
  }

  private async createAndSendOffer(peerId: string, pc: RTCPeerConnection) {
    if (pc.signalingState !== 'stable') return;
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (pc.localDescription) {
      this.sendSignal(peerId, 'offer', JSON.stringify(pc.localDescription));
    }
  }

  public dispose() {
    this.disableMic();
    Array.from(this.peers.keys()).forEach((id) => this.removePeer(id));
  }
}
