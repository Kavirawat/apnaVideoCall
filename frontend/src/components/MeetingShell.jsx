import { NavLink, Link, useNavigate } from 'react-router-dom';
import { VideocamRounded, LogoutRounded, GridViewRounded, HistoryRounded } from '@mui/icons-material';
import { clearToken, getToken } from '../utils/authStorage';
import styles from '../style/meetingHub.module.css';
export default function MeetingShell({ children }) {
  const navigate = useNavigate();
  return <div className={styles.hub}>
    <header className={styles.nav}>
      <Link className={styles.brand} to="/" aria-label="Apna Video Call home"><span><VideocamRounded /></span></Link>
      <nav aria-label="Main navigation"><NavLink to="/home" className={({ isActive }) => isActive ? styles.current : ''}><GridViewRounded /> Meetings</NavLink><NavLink to="/history" className={({ isActive }) => isActive ? styles.current : ''}><HistoryRounded /> History</NavLink></nav>
      {getToken() ? <button className={styles.logout} onClick={() => { clearToken(); navigate('/auth'); }}><LogoutRounded /> Logout</button> : <Link className={styles.logout} to="/auth">Sign in</Link>}
    </header>
    <main className={styles.content}>{children}</main>
    <footer className={styles.bottom}>Apna Video Call <span>A little closer, wherever you are.</span></footer>
  </div>;
}
