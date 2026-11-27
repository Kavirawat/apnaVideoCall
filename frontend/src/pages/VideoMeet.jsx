import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import io from 'socket.io-client';
import { Mic, MicOff, Videocam, VideocamOff, ScreenShare, StopScreenShare, ChatBubbleOutline, PeopleOutline, PanToolOutlined, Close, Send, CallEnd, ContentCopy, ArrowBack } from '@mui/icons-material';
import server from '../environment';
import MeetingShell from '../components/MeetingShell';
import { getToken } from '../utils/authStorage';
import style from '../style/videoComponent.module.css';

function CameraBubble({ stream, enabled, name, local }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.srcObject = stream || null; }, [stream]);
  return <div className={style.cameraBubble} aria-label={name + ' camera preview'}>
    <video ref={ref} autoPlay playsInline muted className={local ? style.mirror : ''} style={{ opacity: enabled && stream ? 1 : 0 }} />
    {(!enabled || !stream) && <span>{name.slice(0, 2).toUpperCase()}<small>Camera off</small></span>}
  </div>;
}
function Tile({ person, stream, cameraStream, local = false }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.srcObject = stream || null; }, [stream]);
  return <article className={`${style.tile} ${person.screen ? style.presentation : ''}`}>
    <video ref={ref} autoPlay playsInline muted={local} className={`${!person.video && !person.screen ? style.hiddenVideo : ''} ${local && !person.screen ? style.mirror : ''}`} />
    {(!stream || (!person.video && !person.screen)) && <div className={style.placeholder}><span>{person.name.slice(0, 2).toUpperCase()}</span><p>{person.name}</p><small>{person.video ? 'Connecting video.' : 'Camera is off'}</small></div>}
    {person.screen && <><div className={style.sharingLabel}>Presenting</div><CameraBubble stream={cameraStream} enabled={person.video} name={person.name} local={local} /></>}
    <div className={style.tileFooter}><span>{person.name}{local ? ' (You)' : ''}</span><div>{person.hand && <PanToolOutlined className={style.hand} />}{person.audio ? <Mic /> : <MicOff className={style.muted} />}</div></div>
  </article>;
}
function Control({ icon, label, onClick, active, disabled, badge }) {
  return <button type="button" className={`${style.control} ${active ? style.active : ''}`} onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={active}><span className={style.controlIcon}>{icon}{badge > 0 && <b>{badge}</b>}</span><span>{label}</span></button>;
}

export default function VideoMeetComponent() {
  const navigate = useNavigate();
  const { meetingId: room } = useParams();
  const location = useLocation();
  const ticket = location.state?.ticket;
  const meetingCode = location.state?.code || '';
  const meetingTitle = location.state?.title || 'Team meeting';
  const meetingLink = `${window.location.origin}/join/${room}`;
  const [copyNotice, setCopyNotice] = useState('');
  const [name, setName] = useState('');
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Connecting');
  const [error, setError] = useState('');
  const [media, setMedia] = useState({ audio: false, video: false, screen: false, hand: false });
  const [localStream, setLocalStream] = useState(null);
  const [cameraStream, setCameraStream] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [streams, setStreams] = useState({});
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [panel, setPanel] = useState(() => window.innerWidth > 760 ? 'chat' : null);
  const [unread, setUnread] = useState(0);
  const socket = useRef(null);
  const peers = useRef(new Map());
  const camera = useRef(null);
  const display = useRef(null);
  const mediaRef = useRef(media);
  const panelRef = useRef(panel);
  const chatEnd = useRef(null);
  const mounted = useRef(true);
  useEffect(() => { panelRef.current = panel; }, [panel]);
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, panel]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; camera.current?.getTracks().forEach(t => t.stop()); display.current?.getTracks().forEach(t => t.stop()); };
  }, []);

  useEffect(() => {
    if (!ticket || !joined) return;
    const client = io(server);
    socket.current = client;
    const connections = peers.current;
    function clearPeers() { connections.forEach(p => p.pc.close()); connections.clear(); setStreams({}); }
    function outgoingTrack(channel) {
      if (channel === 'camera') return display.current ? camera.current?.getVideoTracks()[0] : null;
      if (channel === 'video' && display.current) return display.current.getVideoTracks()[0];
      return camera.current?.getTracks().find(t => t.kind === channel);
    }
    function peer(id) {
      if (connections.has(id)) return connections.get(id);
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      const entry = { pc, pending: [] };
      connections.set(id, entry);
      pc.onicecandidate = e => { if (e.candidate) client.emit('signal', id, JSON.stringify({ ice: e.candidate })); };
      pc.ontrack = e => {
        const channel = pc.getTransceivers().indexOf(e.transceiver) === 2 ? 'camera' : 'main';
        setStreams(previous => {
          const participant = previous[id] || {};
          const incoming = participant[channel] || new MediaStream();
          if (!incoming.getTracks().some(t => t.id === e.track.id)) incoming.addTrack(e.track);
          return { ...previous, [id]: { ...participant, [channel]: incoming } };
        });
      };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') setError('A participant connection failed. Leave and rejoin to retry.'); };
      return entry;
    }
    client.on('connect', () => { clearPeers(); client.emit('join-call', room, { name, ...mediaRef.current, ticket, authToken: getToken() }); });
    client.on('join-error', () => navigate(`/join/${room}`, { replace: true }));
    client.on('history-error', setError);
    client.on('connect_error', () => { setStatus('Reconnecting'); setError('Unable to reach the call server. Retrying automatically.'); });
    client.on('disconnect', () => { setStatus('Reconnecting'); clearPeers(); setParticipants([]); });
    client.on('user-joined', async (id, list) => {
      setStatus('Connected'); setError(''); setParticipants(list);
      try {
        for (const p of list) {
          if (p.id === client.id) continue;
          const { pc } = peer(p.id);
          if (id === client.id) {
            for (const channel of ['audio', 'video', 'camera']) {
              const kind = channel === 'audio' ? 'audio' : 'video';
              const track = outgoingTrack(channel);
              pc.addTransceiver(track || kind, { direction: 'sendrecv' });
            }
            await pc.setLocalDescription(await pc.createOffer());
            client.emit('signal', p.id, JSON.stringify({ sdp: pc.localDescription }));
          }
        }
      } catch { setError('Could not establish media. Please leave and rejoin.'); }
    });
    client.on('signal', async (id, raw) => {
      try {
        const data = JSON.parse(raw);
        const entry = peer(id);
        if (data.sdp) {
          await entry.pc.setRemoteDescription(data.sdp);
          for (const candidate of entry.pending.splice(0)) await entry.pc.addIceCandidate(candidate);
          if (data.sdp.type === 'offer') {
            for (const [index, transceiver] of entry.pc.getTransceivers().entries()) {
              const track = outgoingTrack(['audio', 'video', 'camera'][index]);
              transceiver.direction = 'sendrecv';
              await transceiver.sender.replaceTrack(track || null);
            }
            await entry.pc.setLocalDescription(await entry.pc.createAnswer());
            client.emit('signal', id, JSON.stringify({ sdp: entry.pc.localDescription }));
          }
        }
        if (data.ice) {
          if (entry.pc.remoteDescription) await entry.pc.addIceCandidate(data.ice);
          else entry.pending.push(data.ice);
        }
      } catch { setError('Media connection interrupted. Please rejoin if video does not recover.'); }
    });
    client.on('media-disabled', ({ kind }) => {
      if (!['audio', 'video'].includes(kind)) return;
      camera.current?.getTracks().filter(track => track.kind === kind).forEach(track => { track.enabled = false; });
      mediaRef.current = { ...mediaRef.current, [kind]: false };
      setMedia(mediaRef.current);
      setError(kind === 'audio' ? 'The host muted your microphone. You can unmute when ready.' : 'The host turned off your camera. You can turn it on when ready.');
    });
    client.on('participants', setParticipants);
    client.on('user-left', (id, list) => { connections.get(id)?.pc.close(); connections.delete(id); setParticipants(list); setStreams(previous => { const next = { ...previous }; delete next[id]; return next; }); });
    client.on('chat-history', setMessages);
    client.on('chat-message', message => { setMessages(previous => [...previous.slice(-99), message]); if (message.senderId !== client.id && panelRef.current !== 'chat') setUnread(n => n + 1); });
    return () => { client.disconnect(); connections.forEach(p => p.pc.close()); connections.clear(); };
  }, [joined, name, room, ticket, navigate]);

  function updateMedia(change) {
    const next = { ...mediaRef.current, ...change };
    mediaRef.current = next; setMedia(next); socket.current?.emit('participant-state', change);
  }
  async function enableDevices() {
    if (!navigator.mediaDevices?.getUserMedia) { setError('Camera access requires localhost or HTTPS. Both camera and microphone are required to join.'); return; }
    setBusy(true); setError('');
    let stream;
    try {
      try { stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); }
      catch { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      if (!mounted.current) { stream.getTracks().forEach(t => t.stop()); return; }
      camera.current?.getTracks().forEach(t => t.stop()); camera.current = stream; setCameraStream(stream); setLocalStream(stream);
      for (const track of stream.getTracks()) track.onended = () => {
        if (camera.current === stream) updateMedia({ [track.kind]: false });
      };
      updateMedia({ audio: !!stream.getAudioTracks().length, video: !!stream.getVideoTracks().length });
      if (!stream.getVideoTracks().length) setError('Camera unavailable. Enable both camera and microphone to join.');
    } catch { setError('Camera or microphone unavailable. Allow both devices in your browser, then try again.'); }
    finally { if (mounted.current) setBusy(false); }
  }
  function toggle(kind) {
    const tracks = camera.current?.getTracks().filter(t => t.kind === kind) || [];
    if (!tracks.length) { setError('This device is unavailable. Leave and enable camera/mic in the lobby to retry.'); return; }
    const enabled = !mediaRef.current[kind]; tracks.forEach(t => { t.enabled = enabled; }); updateMedia({ [kind]: enabled });
  }
  async function replaceVideo(track, presenterCamera = null) {
    await Promise.all([...peers.current.values()].flatMap(({ pc }) => [
      pc.getTransceivers()[1]?.sender.replaceTrack(track || null),
      pc.getTransceivers()[2]?.sender.replaceTrack(presenterCamera),
    ]));
  }
  async function stopShare() {
    const current = display.current; display.current = null;
    current?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    try { await replaceVideo(camera.current?.getVideoTracks()[0]); } catch { setError('Could not restore camera. Please rejoin.'); }
    setLocalStream(camera.current); updateMedia({ screen: false });
  }
  async function share() {
    if (display.current) { await stopShare(); return; }
    setBusy(true);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      if (!mounted.current) { stream.getTracks().forEach(t => t.stop()); return; }
      display.current = stream; await replaceVideo(stream.getVideoTracks()[0], camera.current?.getVideoTracks()[0] || null); setLocalStream(stream); updateMedia({ screen: true });
      stream.getVideoTracks()[0].onended = stopShare;
    } catch (e) { if (display.current) await stopShare(); if (e.name !== 'NotAllowedError') setError('Screen sharing could not start. Please try again.'); }
    finally { setBusy(false); }
  }
  async function copyInvite(value, label) {
    try { await navigator.clipboard.writeText(value); setCopyNotice(`${label} copied`); }
    catch { setCopyNotice('Select the text below and copy it manually.'); }
  }
  function leave() { socket.current?.disconnect(); camera.current?.getTracks().forEach(t => t.stop()); display.current?.getTracks().forEach(t => t.stop()); navigate('/home'); }
  function openPanel(value) { setPanel(panel === value ? null : value); if (value === 'chat') setUnread(0); }
  function send(e) { e.preventDefault(); if (!draft.trim() || !socket.current?.connected) return; socket.current.emit('chat-message', draft.trim()); setDraft(''); }
  const devicesReady = media.audio && media.video && ['audio', 'video'].every(kind => cameraStream?.getTracks().some(t => t.kind === kind && t.enabled && t.readyState === 'live'));
  function moderate(targetId, kind) {
    socket.current?.timeout(5000).emit('moderate-participant', { targetId, kind }, (error, result) => {
      if (error || !result?.ok) setError(result?.message || 'Could not update participant. Please retry.');
    });
  }
  const ownProfile = participants.find(p => p.id === socket.current?.id);
  const self = { isHost: !!ownProfile?.isHost, name: name || 'You', ...media };
  const others = participants.filter(p => p.id !== socket.current?.id);
  const people = [{ ...self, id: 'self' }, ...others];
  const participantList = <div className={style.people}>{people.map((p, i) => <div className={style.person} key={p.id}><span className={style.avatar}>{p.name.slice(0, 2).toUpperCase()}</span><span>{p.name}{i === 0 ? ' (You)' : ''}{p.isHost && <small className={style.hostBadge}>Host</small>}</span>{self.isHost && i !== 0 && <div className={style.hostControls}><button aria-label={'Mute ' + p.name} title={'Mute ' + p.name} disabled={!p.audio} onClick={() => moderate(p.id, 'audio')}><MicOff /></button><button aria-label={'Turn off camera for ' + p.name} title={'Turn off camera for ' + p.name} disabled={!p.video} onClick={() => moderate(p.id, 'video')}><VideocamOff /></button></div>}{p.hand ? <PanToolOutlined className={style.hand} /> : !p.audio ? <MicOff /> : <Mic />}</div>)}</div>;

  if (!ticket) return <Navigate to={`/join/${room}`} replace />;
  if (!joined) return <MeetingShell><div className={style.lobby}><div className={style.lobbyCard}><button type="button" className={style.backButton} onClick={() => navigate(window.history.state?.idx > 0 ? -1 : '/home')}><ArrowBack /> Back</button><h1>Ready to join?</h1><p className={style.lobbyTitle}>{meetingTitle}</p><Tile person={self} stream={localStream} cameraStream={cameraStream} local /><button className={style.deviceButton} disabled={busy} onClick={enableDevices}>{busy ? 'Checking devices.' : 'Enable camera & microphone'}</button>{error && <p role="alert" className={style.error}>{error}</p>}<form onSubmit={e => { e.preventDefault(); if (!devicesReady) { setError('Enable both camera and microphone before joining.'); return; } if (name.trim()) { setName(name.trim()); setJoined(true); } }}><label htmlFor="display-name">Your name</label><input id="display-name" value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Enter your name" required /><button className={style.joinButton} disabled={busy || !name.trim() || !devicesReady}>Join meeting</button></form><small>Camera and microphone must be on to join. You can turn them off during the call.</small></div></div></MeetingShell>;

  return <main className={`${style.meeting} ${panel ? style.withPanel : ''}`}>
    <section className={style.mainArea}>
      <header className={style.header}><h1>{meetingTitle}</h1></header>
      {error && <div className={style.error} role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss error"><Close /></button></div>}
      <div className={`${style.grid} ${people.length === 1 ? style.solo : ''} ${people.length > 4 ? style.largeGrid : ''}`}><Tile person={self} stream={localStream} cameraStream={cameraStream} local />{others.map(p => <Tile key={p.id} person={p} stream={streams[p.id]?.main} cameraStream={streams[p.id]?.camera} />)}</div>
      <footer className={style.footer}><div className={style.toolbar}>
        <Control icon={media.audio ? <Mic /> : <MicOff />} label={media.audio ? 'Mute' : 'Unmute'} onClick={() => toggle('audio')} />
        <Control icon={media.video ? <Videocam /> : <VideocamOff />} label="Camera" active={media.video} onClick={() => toggle('video')} />
        <Control icon={<PeopleOutline />} label="Participants" badge={people.length} active={panel === 'participants'} onClick={() => openPanel('participants')} />
        <Control icon={<ChatBubbleOutline />} label="Chat" badge={unread} active={panel === 'chat'} onClick={() => openPanel('chat')} />
        <Control icon={media.screen ? <StopScreenShare /> : <ScreenShare />} label={media.screen ? 'Stop share' : 'Share screen'} active={media.screen} onClick={share} disabled={busy || !navigator.mediaDevices?.getDisplayMedia || status !== 'Connected'} />
        <Control icon={<PanToolOutlined />} label={media.hand ? 'Lower hand' : 'Raise hand'} active={media.hand} onClick={() => updateMedia({ hand: !media.hand })} />
      </div><button className={style.leave} onClick={leave}><CallEnd /> Leave</button></footer>
    </section>
    {panel && <aside className={style.sidebar}><div className={style.sidebarHeader}><h2>Meeting details</h2><button aria-label="Close meeting details" onClick={() => setPanel(null)}><Close /></button></div><div className={style.tabs}><button className={panel === 'chat' ? style.selected : ''} onClick={() => { setPanel('chat'); setUnread(0); }}>Chat</button><button className={panel === 'participants' ? style.selected : ''} onClick={() => setPanel('participants')}>Participants <span>{people.length}</span></button></div>
      {panel === 'chat' ? <><div className={style.messages} role="log" aria-label="Meeting chat">{messages.length ? messages.map(m => <div className={style.message} key={m.id}><span className={style.avatar}>{m.sender.slice(0, 2).toUpperCase()}</span><div><div className={style.messageMeta}><strong>{m.sender}</strong><time>{new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div><p>{m.data}</p></div></div>) : <div className={style.empty}><ChatBubbleOutline /><p>Start the conversation</p><small>Messages are visible to everyone in this meeting.</small></div>}<div ref={chatEnd} /></div><form className={style.composer} onSubmit={send}><input aria-label="Message everyone" placeholder="Message everyone." value={draft} onChange={e => setDraft(e.target.value)} maxLength={2000} /><button aria-label="Send message" disabled={!draft.trim() || status !== 'Connected'}><Send /></button></form><div className={style.participantsSection}><h3>Participants <span>{people.length}</span></h3>{participantList}</div></> : <div className={style.fullParticipants}>{participantList}<section className={style.invitePanel}><h3>Invite someone</h3><label htmlFor="call-invite-link">Meeting link</label><div className={style.inviteField}><input id="call-invite-link" value={meetingLink} readOnly /><button aria-label="Copy meeting link" onClick={() => copyInvite(meetingLink, 'Link')}><ContentCopy /></button></div>{meetingCode && <><label htmlFor="call-invite-code">Meeting code</label><div className={style.inviteField}><input id="call-invite-code" value={meetingCode} readOnly /><button aria-label="Copy meeting code" onClick={() => copyInvite(meetingCode, 'Code')}><ContentCopy /></button></div><button className={style.deviceButton} onClick={() => copyInvite(meetingLink + '\nMeeting code: ' + meetingCode, 'Invitation')}>Copy invitation</button></>}<p>Share the link and code. Guests enter the code to join.</p><span role="status">{copyNotice}</span></section></div>}
    </aside>}
  </main>;
}
