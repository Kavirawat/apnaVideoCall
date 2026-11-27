export function getToken() {
  return sessionStorage.getItem('token');
}

// Move an existing remembered login into this tab without logging the user out.
export function initializeSession() {
  const previousToken = localStorage.getItem('token');
  if (previousToken && !getToken()) sessionStorage.setItem('token', previousToken);
  localStorage.removeItem('token');
}

export function clearToken() {
  sessionStorage.removeItem('token');
  localStorage.removeItem('token');
}

export function saveToken(token) {
  clearToken();
  sessionStorage.setItem('token', token);
}
