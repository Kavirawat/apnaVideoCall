import React from "react";
import { clearToken, getToken } from "../utils/authStorage";
import "../App.css";
import { Link } from "react-router-dom";
import { useNavigate } from "react-router-dom";

function LandingPage() {
  const router = useNavigate();
  const signedIn = !!getToken();

  return (
    <div className="landingPageContainer">
      <nav>
        <div className="navlogo">
          <h2
            onClick={() => {
              router("/");
            }}
          >
            Apna Video Call
          </h2>
        </div>
        <div className="navlist">
          <Link to="/home">{signedIn ? 'My meetings' : 'Join as Guest'}</Link>
          {signedIn ? <button onClick={() => { clearToken(); router('/auth'); }}>Logout</button> : <><Link to="/auth">Register</Link><Link to="/auth">Login</Link></>}
        </div>
      </nav>

      <div className="landingMainContainer">
        <div>
          <h1>
            <span style={{ color: "#d97500" }}>Connect</span> with your loved
            Ones
          </h1>
          <p>Cover distance by Apna Video Call</p>
          <div role="button">
            <Link style={{ color: "black" }} to={signedIn ? "/home" : "/auth"}>
              Get Started
            </Link>
          </div>
        </div>
        <div>
          <img src="/mobile.png" alt="mobile image"></img>
        </div>
      </div>
    </div>
  );
}

export default LandingPage;
