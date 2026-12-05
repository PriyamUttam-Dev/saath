import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import Face from './Face.jsx'
import { socket } from './live.js'
import { Icon } from './parts.jsx'
import s from './app.module.css'

// Calls run browser to browser (WebRTC), so the server never hears them and nobody sees a phone number.
// The server says how to find each other: a public STUN server, plus a relay (TURN) for strict networks when set up.
const STUN = [{ urls: 'stun:stun.l.google.com:19302' }]
const RING_MS = 30e3
const SAYS = {
  offline: (name) => `${name} isn’t on Saath right now. We told them you called.`,
  'not-allowed': () => 'You can call people you’re connected with or going somewhere with.',
  busy: (name) => `${name} is on another call.`,
  declined: (name) => `${name} can’t talk right now.`,
  missed: (name) => `${name} didn’t answer.`,
  failed: () => 'The call couldn’t connect. Your network may be blocking it.',
  microphone: () => 'Allow the microphone for this site to call.',
}

const CallContext = createContext(null)
export const useCall = () => useContext(CallContext)

export function CallButton({ person, className = `${s.button} ${s.plain}` }) {
  const call = useCall()
  if (!person?._id || person.isDemo) return null
  return <button type="button" className={className} onClick={() => call.start(person)} disabled={call.busy}><Icon name="phone" />Call</button>
}

export function Calls({ children }) {
  // phase: idle, calling (ringing them), ringing (they're calling you), connecting, live, ended
  const [call, setCall] = useState({ phase: 'idle' })
  const [muted, setMuted] = useState(false)
  const [now, setNow] = useState(Date.now)
  const peer = useRef(null)
  const stream = useRef(null)
  const waiting = useRef([])
  const offer = useRef(null)
  const timer = useRef(null)
  const audio = useRef(null)
  const phase = useRef('idle')
  phase.current = call.phase
  const callRef = useRef(call)
  callRef.current = call

  const tidy = useCallback(() => {
    clearTimeout(timer.current)
    peer.current?.close()
    stream.current?.getTracks().forEach((track) => track.stop())
    peer.current = stream.current = offer.current = null
    waiting.current = []
    navigator.vibrate?.(0)
    setMuted(false)
  }, [])
  const finish = useCallback((person, reason) => {
    tidy()
    const says = SAYS[reason]?.(person?.name)
    if (!says) return setCall({ phase: 'idle' })
    setCall({ phase: 'ended', person, says })
    timer.current = setTimeout(() => setCall({ phase: 'idle' }), 4000)
  }, [tidy])
  const send = (message) => socket.emit('call', message)

  const connect = useCallback(async (person) => {
    const [media, ice] = await Promise.all([
      navigator.mediaDevices.getUserMedia({ audio: true }),
      api('/calls/ice').then((reply) => reply.iceServers, () => STUN),
    ])
    stream.current = media
    const pc = new RTCPeerConnection({ iceServers: ice })
    peer.current = pc
    stream.current.getTracks().forEach((track) => pc.addTrack(track, stream.current))
    pc.onicecandidate = ({ candidate }) => candidate && send({ type: 'ice', to: person._id, candidate: candidate.toJSON() })
    pc.ontrack = ({ streams: [remote] }) => { audio.current.srcObject = remote }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        clearTimeout(timer.current)
        setCall((now) => ({ ...now, phase: 'live', since: Date.now() }))
      }
      if (pc.connectionState === 'failed') {
        send({ type: 'end', to: person._id, reason: 'failed' })
        finish(person, 'failed')
      }
    }
    return pc
  }, [finish])
  const flush = async () => {
    for (const candidate of waiting.current) await peer.current.addIceCandidate(candidate).catch(() => {})
    waiting.current = []
  }

  const start = useCallback(async (person) => {
    if (phase.current !== 'idle' && phase.current !== 'ended') return
    clearTimeout(timer.current)
    setCall({ phase: 'calling', person })
    try {
      const pc = await connect(person)
      await pc.setLocalDescription(await pc.createOffer())
      send({ type: 'offer', to: person._id, sdp: pc.localDescription.toJSON() })
      timer.current = setTimeout(() => {
        send({ type: 'end', to: person._id, reason: 'missed' })
        finish(person, 'missed')
      }, RING_MS)
    } catch {
      finish(person, 'microphone')
    }
  }, [connect, finish])

  const answer = async () => {
    const { person } = call
    setCall({ ...call, phase: 'connecting' })
    navigator.vibrate?.(0)
    try {
      const pc = await connect(person)
      await pc.setRemoteDescription(offer.current)
      await pc.setLocalDescription(await pc.createAnswer())
      send({ type: 'answer', to: person._id, sdp: pc.localDescription.toJSON() })
      await flush()
    } catch {
      send({ type: 'end', to: person._id, reason: 'declined' })
      finish(person, 'microphone')
    }
  }
  const hangUp = (reason = 'hangup') => {
    if (call.person) send({ type: 'end', to: call.person._id, reason })
    finish(call.person, null)
  }
  const mute = () => {
    stream.current?.getAudioTracks().forEach((track) => { track.enabled = muted })
    setMuted(!muted)
  }

  useEffect(() => {
    const heard = async (message) => {
      const from = message.from
      const current = callRef.current
      if (message.type === 'offer') {
        if (phase.current !== 'idle' && phase.current !== 'ended') return send({ type: 'end', to: from._id, reason: 'busy' })
        clearTimeout(timer.current)
        offer.current = message.sdp
        setCall({ phase: 'ringing', person: from })
        navigator.vibrate?.([400, 300, 400, 300, 400, 300, 400])
        return
      }
      if (from._id !== current.person?._id) return
      if (message.type === 'answer' && peer.current) {
        setCall((now) => ({ ...now, phase: 'connecting' }))
        await peer.current.setRemoteDescription(message.sdp)
        await flush()
      }
      if (message.type === 'ice') {
        if (peer.current?.remoteDescription) await peer.current.addIceCandidate(message.candidate).catch(() => {})
        else waiting.current.push(message.candidate)
      }
      if (message.type === 'end') finish(current.person, message.reason === 'hangup' || message.reason === 'answered-elsewhere' ? null : message.reason)
    }
    socket.on('call', heard)
    return () => socket.off('call', heard)
  }, [finish])

  // Hang up if the page closes mid-call, so the other person isn't left waiting.
  useEffect(() => {
    const leave = () => callRef.current.person && phase.current !== 'idle' && send({ type: 'end', to: callRef.current.person._id, reason: 'hangup' })
    window.addEventListener('pagehide', leave)
    return () => window.removeEventListener('pagehide', leave)
  }, [])
  useEffect(() => {
    if (call.phase !== 'live') return
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [call.phase])

  const { phase: at, person } = call
  const seconds = at === 'live' ? Math.max(0, Math.floor((now - call.since) / 1000)) : 0
  const status = {
    calling: 'Calling…', ringing: 'is calling you', connecting: 'Connecting…',
    live: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, ended: call.says,
  }[at]

  return (
    <CallContext.Provider value={{ start, busy: at !== 'idle' && at !== 'ended' }}>
      {children}
      <audio ref={audio} autoPlay />
      {at !== 'idle' && (
        <aside className={s.call} data-phase={at} role="dialog" aria-label={`Call with ${person.name}`} aria-live="polite">
          <span className={s.callFace}><Face person={person} size={52} /></span>
          <div>
            <strong>{person.name}</strong>
            <p>{status}</p>
          </div>
          <div className={s.callActions}>
            {at === 'ringing' && <>
              <button type="button" className={s.plain} onClick={() => hangUp('declined')}>Decline</button>
              <button type="button" onClick={answer}><Icon name="phone" />Answer</button>
            </>}
            {at === 'live' && <button type="button" className={s.plain} aria-pressed={muted} onClick={mute}>{muted ? 'Unmute' : 'Mute'}</button>}
            {['calling', 'connecting', 'live'].includes(at) && <button type="button" className={s.hang} onClick={() => hangUp()}>End</button>}
            {at === 'ended' && <button type="button" className={s.plain} onClick={() => finish(null, null)}>Close</button>}
          </div>
        </aside>
      )}
    </CallContext.Provider>
  )
}
