// Voice chat. Everyone in a room is linked straight to everyone else, and you hear people from where they stand.
import { audio } from './sound.js';
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
export class Voice {
  constructor(net) { this.net = net; this.on = false; this.mic = null; this.links = new Map(); this.state = ''; }
  get can() { return !!this.net.api?.signal && !!window.RTCPeerConnection && !!navigator.mediaDevices?.getUserMedia; }
  listen() { if (this.hooked === this.net.api || !this.net.api?.onSignal) return; this.hooked = this.net.api; this.net.api.onSignal((from, d) => { this.hear(from, d).catch(() => {}); }); }
  async toggle() { if (this.on) { this.on = false; this.mic?.getTracks().forEach(t => t.stop()); this.mic = null; this.state = ''; } else { if (!this.can) return; try { this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); this.on = true; this.state = ''; } catch (e) { this.state = 'mic is blocked'; return; } } for (const l of this.links.values()) l.tx?.sender.replaceTrack(this.track).catch(() => {}); }
  get track() { return this.mic?.getAudioTracks()[0] || null; }
  link(id) { let l = this.links.get(id); if (l) return l; const pc = new RTCPeerConnection({ iceServers: ICE }); l = { pc, q: [], at: performance.now() }; this.links.set(id, l);
    pc.onicecandidate = e => { if (e.candidate) this.net.api.signal(id, { c: e.candidate.toJSON() }); };
    pc.ontrack = e => { const st = l.st = e.streams[0] || new MediaStream([e.track]); l.el = new Audio(); l.el.srcObject = st; l.el.muted = true; l.el.play().catch(() => {}); };
    l.place = ctx => { const src = ctx.createMediaStreamSource(l.st), pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 2.5; pan.rolloffFactor = 1.3; pan.maxDistance = 60; src.connect(pan); pan.connect(ctx.destination); l.pan = pan; l.src = src; };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this.cut(id); }; return l; }
  cut(id) { const l = this.links.get(id); if (!l) return; this.links.delete(id); l.src?.disconnect(); l.pan?.disconnect(); if (l.el) l.el.srcObject = null; l.pc.onconnectionstatechange = null; l.pc.close(); }
  async hear(id, d) { if (!this.net.others.has(id) || !d) return; if (d.o) { if (this.links.has(id)) this.cut(id); const l = this.link(id); await l.pc.setRemoteDescription(d.o); l.tx = l.pc.getTransceivers()[0]; l.tx.direction = 'sendrecv'; await l.tx.sender.replaceTrack(this.track); await l.pc.setLocalDescription(); this.net.api.signal(id, { a: l.pc.localDescription.toJSON() }); for (const c of l.q.splice(0)) await l.pc.addIceCandidate(c); return; }
    const l = this.links.get(id); if (!l) return; if (d.a) { await l.pc.setRemoteDescription(d.a); for (const c of l.q.splice(0)) await l.pc.addIceCandidate(c); } else if (d.c) { if (l.pc.remoteDescription) await l.pc.addIceCandidate(d.c); else l.q.push(d.c); } }
  // called every frame: link up with whoever needs it, and move everyone's voice to their head
  tick(head, look, pals) { this.listen(); if (!this.can) return; const { others, me } = this.net; for (const id of [...this.links.keys()]) if (!others.has(id)) this.cut(id);
    for (const [id, o] of others) if (!this.links.has(id) && (this.on || o.talk) && me < id && (!o.tried || performance.now() - o.tried > 5000)) { o.tried = performance.now(); const l = this.link(id); l.tx = l.pc.addTransceiver('audio', { direction: 'sendrecv' }); (async () => { await l.tx.sender.replaceTrack(this.track); await l.pc.setLocalDescription(); this.net.api.signal(id, { o: l.pc.localDescription.toJSON() }); })().catch(() => this.cut(id)); }
    const ctx = this.links.size && audio(); if (!ctx) return; const L = ctx.listener; if (L.positionX) { L.positionX.value = head.x; L.positionY.value = head.y; L.positionZ.value = head.z; L.forwardX.value = look.x; L.forwardY.value = look.y; L.forwardZ.value = look.z; } else { L.setPosition(head.x, head.y, head.z); L.setOrientation(look.x, look.y, look.z, 0, 1, 0); }
    for (const [id, l] of this.links) { const p = pals.get(id); if (l.st && !l.pan) l.place(ctx); if (p && l.pan) { l.pan.positionX.value = p.head.x; l.pan.positionY.value = p.head.y; l.pan.positionZ.value = p.head.z; } } }
}
