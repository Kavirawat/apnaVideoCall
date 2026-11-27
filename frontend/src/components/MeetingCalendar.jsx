import { useState } from 'react';
import { ChevronLeft, ChevronRight } from '@mui/icons-material';
import styles from '../style/meetingHub.module.css';
const dateKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export default function MeetingCalendar({ selected, onSelect, disabled }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const today = dateKey(new Date());
  const days = new Date(month.getFullYear(), month.getMonth()+1, 0).getDate();
  return <div className={styles.calendar}>
    <div className={styles.calendarHeading}><strong>{month.toLocaleDateString([], { month:'long', year:'numeric' })}</strong><div><button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}><ChevronLeft /></button><button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}><ChevronRight /></button></div></div>
    <div className={styles.calendarGrid}>{['Su','Mo','Tu','We','Th','Fr','Sa'].map(day => <span key={day}>{day}</span>)}{Array.from({length:month.getDay()},(_,i)=><span key={`empty-${i}`} />)}{Array.from({length:days},(_,i)=>{const key=dateKey(new Date(month.getFullYear(),month.getMonth(),i+1));return <button type="button" key={key} aria-label={key} aria-pressed={selected===key} disabled={key<today || disabled} className={selected===key ? styles.selectedDate : ''} onClick={()=>onSelect(key)}>{i+1}</button>;})}</div>
  </div>;
}
export function MeetingScheduleFields({ selected, onSchedule, disabled, scheduledAt }) {
  const [hour, setHour] = useState('8');
  const [minute, setMinute] = useState('00');
  const [period, setPeriod] = useState('PM');
  function submit(event) {
    event.preventDefault();
    const hour24 = Number(hour) % 12 + (period === 'PM' ? 12 : 0);
    onSchedule(new Date(`${selected}T${String(hour24).padStart(2,'0')}:${minute}`).toISOString());
  }
  return <form className={styles.scheduleFields} onSubmit={submit}>
    <label>Start time <small>({Intl.DateTimeFormat().resolvedOptions().timeZone})</small></label>
    <div className={styles.timeControls}>
      <select id="meeting-hour" aria-label="Hour" value={hour} onChange={e=>setHour(e.target.value)} disabled={disabled}>{Array.from({length:12},(_,i)=><option key={i+1} value={String(i+1)}>{String(i+1).padStart(2,'0')}</option>)}</select><span>:</span>
      <select id="meeting-minute" aria-label="Minute" value={minute} onChange={e=>setMinute(e.target.value)} disabled={disabled}>{Array.from({length:60},(_,i)=><option key={i} value={String(i).padStart(2,'0')}>{String(i).padStart(2,'0')}</option>)}</select>
      <select id="meeting-period" aria-label="AM or PM" value={period} onChange={e=>setPeriod(e.target.value)} disabled={disabled}><option>AM</option><option>PM</option></select>
    </div>
    <small className={styles.selectedDay}>Selected date: {new Date(selected+'T12:00').toLocaleDateString([], {dateStyle:'medium'})}</small>
    <button className={styles.primary} disabled={disabled} type="submit">{scheduledAt ? 'Update schedule' : 'Schedule meeting'}</button>
    {scheduledAt && <p role="status">Scheduled: {new Date(scheduledAt).toLocaleString([], {dateStyle:'medium',timeStyle:'short',hour12:true})}</p>}
  </form>;
}
