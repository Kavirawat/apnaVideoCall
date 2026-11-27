import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { AddRounded, VideocamRounded, ContentCopyRounded, ShareRounded, KeyboardRounded, CheckRounded, LockOutlined } from '@mui/icons-material';
import MeetingShell from '../components/MeetingShell';
import MeetingCalendar, { MeetingScheduleFields } from '../components/MeetingCalendar';
import { getToken } from '../utils/authStorage';
import server from '../environment';
import styles from '../style/meetingHub.module.css';

export default function HomeComponent() {
  const navigate = useNavigate();
  const { meetingId } = useParams();
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [created, setCreated] = useState(null);
  const [codeDraft, setCodeDraft] = useState('');
  const [wantSchedule, setWantSchedule] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() => { const date = new Date(); return date.getFullYear() + '-' + String(date.getMonth()+1).padStart(2,'0') + '-' + String(date.getDate()).padStart(2,'0'); });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const pending = useRef(false);
  const inviteRef = useRef(null);
  const copyTimer = useRef(null);
  const codePromiseRef = useRef(null);
  useEffect(() => { if (created) inviteRef.current?.focus(); }, [created]);
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  const link = created ? `${window.location.origin}/join/${created.id}` : '';
  async function createMeeting() {
    if (pending.current || !title.trim()) return;
    pending.current = true; setBusy('create'); setError(''); setNotice('');
    try {
      const { data } = await axios.post(`${server}/api/v1/meetings`, { token: getToken(), title: title.trim() }, { timeout: 60000 });
      if (data.hostKey) sessionStorage.setItem('meeting-host:' + data.id, data.hostKey);
      setWantSchedule(false);
      setTitle('');
      setCodeDraft(data.code);
      setCreated(data);
    } catch (e) { setError(e.response?.data?.message || 'Cannot reach the server. Please retry.'); }
    finally { pending.current = false; setBusy(''); }
  }
  async function joinMeeting(value, id) {
    if (pending.current) return;
    pending.current = true; setBusy('join'); setError('');
    try {
      const { data } = await axios.post(`${server}/api/v1/meetings/access`, { code: value.trim(), roomId: id, token: getToken(), hostKey: id ? sessionStorage.getItem('meeting-host:' + id) : undefined }, { timeout: 60000 });
      navigate(`/call/${data.id}`, { state: { ticket: data.ticket, code: value.trim().toLowerCase(), title: data.title } });
    } catch (e) { const when = e.response?.data?.scheduledAt; setError(when ? 'This meeting starts on ' + new Date(when).toLocaleString() : e.response?.data?.message || 'Cannot verify the meeting. Please retry.'); }
    finally { pending.current = false; setBusy(''); }
  }
  async function commitCode() {
    if (!created) return null;
    if (codePromiseRef.current) return codePromiseRef.current;
    const nextCode = codeDraft.trim().toLowerCase();
    if (nextCode === created.code) return created;
    if (!/^[a-z0-9][a-z0-9-]{2,31}$/.test(nextCode)) {
      setError('Use 3-32 letters, numbers, or hyphens for the meeting code.');
      return null;
    }
    setError('');
    const request = axios.patch(`${server}/api/v1/meetings/${created.id}/code`, {
      token: getToken(),
      hostKey: sessionStorage.getItem('meeting-host:' + created.id),
      code: nextCode,
    }, { timeout: 60000 })
      .then(({ data }) => { setCreated(data); setCodeDraft(data.code); return data; })
      .catch(err => { setError(err.response?.data?.message || 'Could not update meeting code. Please retry.'); return null; })
      .finally(() => { codePromiseRef.current = null; });
    codePromiseRef.current = request;
    return request;
  }
  async function scheduleMeeting(scheduledAt) {
    if (pending.current) return;
    const latest = await commitCode();
    if (!latest) return;
    pending.current = true; setBusy('schedule'); setError(''); setNotice('');
    try {
      const { data } = await axios.patch(server + '/api/v1/meetings/' + latest.id + '/schedule', { token: getToken(), scheduledAt }, { timeout: 60000 });
      setCodeDraft(data.code);
      setCreated(data); setNotice('Meeting scheduled. You can find it in History.');
    } catch (e) { setError(e.response?.data?.message || 'Could not save the schedule. Please retry.'); }
    finally { pending.current = false; setBusy(''); }
  }
  async function handleReadyToMeet() {
    const latest = await commitCode();
    if (!latest) return;
    if (latest.scheduledAt) navigate('/history');
    else await joinMeeting(latest.code, latest.id);
  }
  async function copy(value, key) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedKey(''), 2000);
    }
    catch { setError('Copy is unavailable. Select and copy the link or code below.'); }
  }
  async function share() {
    const latest = await commitCode();
    if (!latest) return;
    const meetingTitle = latest.title || 'Team meeting';
    const text = `Join "${meetingTitle}" on Apna Video Call. Meeting code: ${latest.code}` + (latest.scheduledAt ? '\nScheduled: ' + new Date(latest.scheduledAt).toLocaleString() : '');
    if (!navigator.share) { await copy(`${text}\n${link}`, 'share'); return; }
    try { await navigator.share({ title: meetingTitle, text, url: link }); }
    catch (e) { if (e.name !== 'AbortError') setError('Sharing failed. You can copy the invitation instead.'); }
  }
  return <MeetingShell>
    <section className={styles.intro}><h1>{meetingId ? "You've been invited." : 'Good conversations start here.'}</h1>{meetingId && <p>Enter the meeting code shared by your host to continue.</p>}</section>
    {error && <div className={styles.error} role="alert">{error}</div>}
    {notice && <div className={styles.notice} role="status"><CheckRounded />{notice}</div>}
    <div className={`${styles.cards} ${meetingId ? styles.invitedCards : ''}`}>
      {!meetingId && <section className={`${styles.card} ${styles.createCard}`}>
        <div className={styles.cardIcon}><VideocamRounded /></div><h2>A new meeting.<br />A shared moment.</h2>
        <form onSubmit={e => { e.preventDefault(); createMeeting(); }}>
          <label htmlFor="meeting-title">Meeting title</label>
          <input id="meeting-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="Enter meeting title" maxLength={80} required />
          <button className={styles.primary} disabled={!!busy || !title.trim()}><AddRounded />{busy === 'create' ? 'Creating...' : 'New meeting'}</button>
        </form>
        <div className={styles.cardFoot}><LockOutlined /> Every meeting has its own join code.</div>
      </section>}
      <section className={styles.card}>
        <div className={`${styles.cardIcon} ${styles.neutral}`}><KeyboardRounded /></div><h2>Join a meeting</h2>{meetingId && <p>This invitation needs a matching code.</p>}
        <form onSubmit={e => { e.preventDefault(); joinMeeting(code, meetingId); }}><label htmlFor="meeting-code">Meeting code</label><input id="meeting-code" autoComplete="off" value={code} onChange={e => setCode(e.target.value)} placeholder="abcd-1234-ef56" maxLength={32} required /><button className={styles.secondary} disabled={!!busy || !code.trim()}>{busy === 'join' ? 'Checking code...' : 'Continue to meeting'}</button></form>
      </section>
    </div>
    {created && (() => {
      const showSchedule = wantSchedule || !!created.scheduledAt;
      return <section ref={inviteRef} tabIndex={-1} className={styles.invitation} aria-label="New meeting invitation">
        <div>
          <h2>Your meeting is ready</h2>
          <p className={styles.meetingTitle}>{created.title || 'Team meeting'}</p>
          <label className={`${styles.scheduleToggle} ${!created.canSchedule ? styles.scheduleDisabled : ''}`}>
            <input type="checkbox" checked={showSchedule} disabled={!!busy || !created.canSchedule || !!created.scheduledAt} onChange={e => setWantSchedule(e.target.checked)} />
            <span>Schedule meeting for later</span>
          </label>
          {!created.canSchedule && <p>Sign in before creating a meeting to schedule it.</p>}
          {showSchedule && <MeetingCalendar key={created.id} selected={scheduleDate} onSelect={setScheduleDate} disabled={!!busy || !created.canSchedule} />}
        </div>
        <div className={styles.inviteFields}>
          <label htmlFor="invite-link">Meeting link</label>
          <div className={styles.copyField}><input id="invite-link" value={link} readOnly /><button type="button" aria-label={copiedKey === 'link' ? 'Meeting link copied' : 'Copy meeting link'} title={copiedKey === 'link' ? 'Copied' : 'Copy link'} onClick={() => copy(link, 'link')}>{copiedKey === 'link' ? <CheckRounded /> : <ContentCopyRounded />}</button></div>
          <label htmlFor="invite-code">Meeting code</label>
          <div className={styles.copyField}>
            <input
              id="invite-code"
              value={codeDraft}
              onChange={e => setCodeDraft(e.target.value)}
              onBlur={commitCode}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commitCode(); e.currentTarget.blur(); } }}
              maxLength={32}
              aria-label="Meeting code"
            />
            <button type="button" aria-label={copiedKey === 'code' ? 'Meeting code copied' : 'Copy meeting code'} title={copiedKey === 'code' ? 'Copied' : 'Copy code'} onClick={async () => { const latest = await commitCode(); if (latest) await copy(latest.code, 'code'); }}>{copiedKey === 'code' ? <CheckRounded /> : <ContentCopyRounded />}</button>
          </div>
          {showSchedule && <MeetingScheduleFields key={created.id} selected={scheduleDate} onSchedule={scheduleMeeting} disabled={!!busy || !created.canSchedule} scheduledAt={created.scheduledAt} />}
        </div>
        <div className={styles.inviteActions}><button className={styles.secondary} onClick={share}>{copiedKey === 'share' ? <><CheckRounded /> Copied</> : <><ShareRounded /> Share invitation</>}</button><button className={styles.primary} disabled={!!busy} onClick={handleReadyToMeet}><VideocamRounded /> {created.scheduledAt ? 'View in History' : 'Ready to meet'}</button></div>
      </section>;
    })()}
    {!getToken() && <p className={styles.guestNote}>You're using guest mode. Sign in to save meetings to your history.</p>}
  </MeetingShell>;
}
