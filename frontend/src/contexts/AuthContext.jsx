import axios from 'axios';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import server from '../environment';
import { AuthContext } from './auth-context';
import { getToken, saveToken } from '../utils/authStorage';

const client = axios.create({ baseURL: `${server}/api/v1/users`, timeout: 60000 });
export const AuthProvider = ({ children }) => {
  const [userData, setUserData] = useState({});
  const router = useNavigate();
  const handleRegister = async (name, username, password) => {
    const response = await client.post('/register', { name, username, password });
    return response.data.message;
  };
  const handleLogin = async (username, password, remember = false) => {
    const response = await client.post('/login', { username, password });
    saveToken(response.data.token, remember);
    router('/home', { replace: true });
  };
  const getHistoryOfUser = useCallback(async () => {
    const response = await client.get('/get_all_activity', { params: { token: getToken() } });
    return Array.isArray(response.data) ? response.data : [];
  }, []);
  const addToUserHistory = meetingCode => client.post('/add_to_activity', { token: getToken(), meeting_code: meetingCode });
  return <AuthContext.Provider value={{ userData, setUserData, handleRegister, handleLogin, getHistoryOfUser, addToUserHistory }}>{children}</AuthContext.Provider>;
};
