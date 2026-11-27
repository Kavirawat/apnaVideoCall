import * as React from "react";
import { Navigate } from "react-router-dom";
import { getToken } from "../utils/authStorage";
import Avatar from "@mui/material/Avatar";
import Button from "@mui/material/Button";
import CssBaseline from "@mui/material/CssBaseline";
import TextField from "@mui/material/TextField";

import Box from "@mui/material/Box";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import { AuthContext } from "../contexts/auth-context";
import { Snackbar } from "@mui/material";
import "../style/authentication.css";

const defaultTheme = createTheme({
  palette: { mode: 'dark', primary: { main: '#d97500', contrastText: '#17100a' }, secondary: { main: '#d97500' }, background: { default: '#110f18', paper: '#211d29' }, text: { primary: '#eef1f1', secondary: '#a7a3b1' } },
  typography: { fontFamily: "'Segoe UI',Arial,sans-serif" },
  shape: { borderRadius: 10 },
});

export default function Authentication() {
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [name, setName] = React.useState("");
  const [error, setError] = React.useState("");
  const [message, setMessage] = React.useState("");

  const [formState, setFormState] = React.useState(0);
  const [staySignedIn, setStaySignedIn] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const { handleRegister, handleLogin } = React.useContext(AuthContext);

  let handleAuth = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    if (!username.trim() || !password || (formState === 1 && !name.trim())) {
      setError("Please fill in all required fields.");
      return;
    }
    setSubmitting(true);

    try {
      if (formState === 0) {
        await handleLogin(username.trim(), password, staySignedIn);
      }
      if (formState === 1) {
        let result = await handleRegister(name.trim(), username.trim(), password);
        setMessage(result);
        setOpen(true);
        setFormState(0);
        // Resetting states
        setUsername("");
        setPassword("");
        setName("");
        setError("");
      }
    } catch (err) {
      let msg = err.response?.data?.message || (err.code === 'ECONNABORTED' ? "Server is taking too long to respond. Please try again." : "Cannot reach the server. Check that the backend is running and try again.");
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (getToken()) return <Navigate to="/home" replace />;

  return (
    <ThemeProvider theme={defaultTheme}>
      <CssBaseline />
      <div className="auth-container">
        <Box className="auth-card">
          <Avatar
            sx={{ m: "auto", bgcolor: "secondary.main", width: 56, height: 56 }}
          >
            <LockOutlinedIcon fontSize="large" />
          </Avatar>

          <h2 style={{ marginTop: "15px", color: "var(--app-text)" }}>
            {formState === 0 ? "Welcome Back" : "Create Account"}
          </h2>

          <div className="auth-toggle-buttons">
            <Button
              disabled={submitting}
              variant={formState === 0 ? "contained" : "outlined"}
              onClick={() => {
                setFormState(0);
                setError("");
              }}
            >
              Sign In
            </Button>
            <Button
              disabled={submitting}
              variant={formState === 1 ? "contained" : "outlined"}
              onClick={() => {
                setFormState(1);
                setError("");
              }}
            >
              Sign Up
            </Button>
          </div>

          <Box component="form" onSubmit={handleAuth}>
            {formState === 1 && (
              <TextField
                margin="normal"
                required
                fullWidth
                label="Full Name"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            )}

            <TextField
              margin="normal"
              required
              fullWidth
              label="Username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />

            <TextField
              margin="normal"
              required
              fullWidth
              label="Password"
              type="password"
              autoComplete={formState === 0 ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {error && <p className="error-text" role="alert">{error}</p>}

            {formState === 0 && (
              <label className="session-checkbox">
                <input
                  type="checkbox"
                  checked={staySignedIn}
                  onChange={(e) => setStaySignedIn(e.target.checked)}
                />
                <span>Stay signed in</span>
              </label>
            )}

            <Button
              fullWidth
              variant="contained"
              sx={{ mt: 3, mb: 1, py: 1.5, fontSize: "1rem" }}
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Please wait..." : formState === 0 ? "Login" : "Register"}
            </Button>
          </Box>
        </Box>
      </div>

      <Snackbar
        open={open}
        autoHideDuration={4000}
        message={message}
        onClose={() => setOpen(false)}
      />
    </ThemeProvider>
  );
}
