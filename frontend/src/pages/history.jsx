import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { HistoryRounded, VideocamOutlined, SearchRounded, RefreshRounded, DeleteOutlineRounded } from '@mui/icons-material';
import MeetingShell from '../components/MeetingShell';
import { getToken } from '../utils/authStorage';
import server from '../environment';
import styles from '../style/meetingHub.module.css';
export default function History() {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [canRetryLoad, setCanRetryLoad] = useState(false);
  const [query, setQuery] = useState('');
  const [retry, setRetry] = useState(0);
  const [confirmId, setConfirmId] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [now, setNow] = useState(Date.now);
  const token = getToken();
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 10000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    axios.get(`${server}/api/v1/users/get_all_activity`, { params: { token }, signal: controller.signal, timeout: 60000 })
      .then(({ data }) => { setCanRetryLoad(false); setMeetings(Array.isArray(data) ? data : []); })
      .catch(e => { if (!controller.signal.aborted) { setCanRetryLoad(true); setError(e.response?.data?.message || 'Could not load history. Please retry.'); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, retry]);
  async function cancelMeeting(id) {
    if (cancelling) return;
    setCancelling(true); setError('');
    try {
      await axios.patch(`${server}/api/v1/meetings/${id}/cancel`, { token }, { timeout: 60000 });
      setMeetings(previous => previous.map(m => m.roomId === id ? { ...m, status:'cancelled', canCancel:false } : m));
      setConfirmId(null);
    } catch (e) { setCanRetryLoad(false); setError(e.response?.data?.message || 'Cancellation failed. Please retry.'); }
    finally { setCancelling(false); }
  }
  async function deleteHistoryItem(id) {
    if (deletingId) return;
    setDeletingId(id); setError(''); setCanRetryLoad(false);
    try {
      await axios.delete(`${server}/api/v1/users/activity/${id}`, { params: { token }, timeout: 60000 });
      setMeetings(previous => previous.filter(m => m._id !== id));
      if (confirmId === id) setConfirmId(null);
    } catch (e) { setCanRetryLoad(false); setError(e.response?.data?.message || 'Could not delete history entry. Please retry.'); }
    finally { setDeletingId(null); }
  }
  const filtered = meetings.filter(m => m.meetingCode?.toLowerCase().includes(query.toLowerCase()) || m.title?.toLowerCase().includes(query.toLowerCase()));
  return <MeetingShell>
    <section className={styles.intro}><h1>Meeting history</h1></section>
    {!token ? <div className={styles.empty}><HistoryRounded /><h2>Your meetings, remembered.</h2><p>Sign in to view and save your meeting history.</p><Link className={styles.primary} to="/auth">Sign in</Link></div> : <section className={styles.historyCard}>
      <div className={styles.historyHeader}><h2>Recent meetings <span>{meetings.length}</span></h2><div className={styles.search}><SearchRounded /><input aria-label="Search meeting history" placeholder="Search by code" value={query} onChange={e => setQuery(e.target.value)} /></div></div>
      {error && <div className={styles.error} role="alert"><span>{error}</span>{canRetryLoad ? <button className={styles.secondary} onClick={() => { setError(''); setCanRetryLoad(false); setRetry(n => n+1); }}><RefreshRounded /> Retry</button> : <button className={styles.secondary} onClick={() => setError('')}>Dismiss</button>}</div>}
      {loading ? <p className={styles.empty} role="status">Loading your meetings...</p> : filtered.length ? <div className={styles.historyList}>{filtered.map(m => {
        const upcoming = m.scheduledAt && new Date(m.scheduledAt).getTime() > now;
        const status = m.status === 'cancelled' ? 'Cancelled' : m.status === 'live' ? 'Live' : m.status === 'ended' ? 'Ended' : upcoming ? 'Upcoming' : 'Ready';
        const date = m.scheduledAt || m.date;
        return <article className={styles.historyRow} key={m._id}>
          <span className={styles.historyIcon}><VideocamOutlined /></span><div><h3>{m.title || 'Team meeting'}</h3><p>{m.meetingCode}</p><small className={styles.legacy}>{m.activity || 'Joined'}</small></div>
          <span className={styles.activity}>{status}</span><time dateTime={date}>{new Date(date).toLocaleDateString([], {month:'short',day:'numeric',year:'numeric'})}<small>{new Date(date).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}{m.scheduledAt ? ' (scheduled)' : ''}</small></time>
          <div className={styles.historyActions}>{['Ready','Live'].includes(status) && m.roomId && <Link className={styles.rejoin} to={`/join/${m.roomId}`}>Join meeting</Link>}
            {m.canCancel && <button className={styles.cancelButton} onClick={() => setConfirmId(m._id)}>Cancel meeting</button>}
            <button type="button" className={styles.deleteButton} aria-label="Delete meeting from history" title="Delete" disabled={deletingId === m._id} onClick={() => deleteHistoryItem(m._id)}><DeleteOutlineRounded /></button>
          </div>
          {confirmId === m._id && <div className={styles.cancelConfirm} role="group" aria-label="Confirm meeting cancellation"><span>Cancel this meeting for everyone?</span><button className={styles.secondary} disabled={cancelling} onClick={() => setConfirmId(null)}>Keep meeting</button><button className={styles.cancelButton} disabled={cancelling} onClick={() => cancelMeeting(m.roomId)}>{cancelling ? 'Cancelling...' : 'Confirm cancel'}</button></div>}
        </article>;
      })}</div> : !error && <div className={styles.empty}><HistoryRounded /><h2>{query ? 'No matching meetings' : 'Your next conversation starts here.'}</h2><p>{query ? 'Try a different meeting code.' : 'Create or join a meeting to see it in your history.'}</p>{!query && <Link className={styles.secondary} to="/home">Go to meetings</Link>}</div>}
    </section>}
  </MeetingShell>;
}
