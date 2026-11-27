export function getToken() {
  return sessionStorage.getItem('token') || localStorage.getItem('token');
}

export function initializeSession() {
  // Remembered tokens remain in localStorage; tab-only tokens stay in sessionStorage.
}

export function clearToken() {
  sessionStorage.removeItem('token');
  localStorage.removeItem('token');
}

export function saveToken(token, remember = false) {
  clearToken();
  if (remember) localStorage.setItem('token', token);
  else sessionStorage.setItem('token', token);
}
