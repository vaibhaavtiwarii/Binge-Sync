/**
 * Binge Sync - Auth Page Controller
 * Handles Email/Password Log In, Sign Up, and Google OAuth.
 */

import { isSupabaseConfigured } from '../api/supabaseClient.js';
import {
  getCurrentUser,
  signInWithEmail,
  signUpWithEmail,
  signInWithGoogle,
} from '../api/auth.js';

const loginTab = document.getElementById('loginTab');
const signupTab = document.getElementById('signupTab');
const usernameField = document.getElementById('usernameField');
const emailLabel = document.getElementById('emailLabel');
const authUsername = document.getElementById('authUsername');
const authEmail = document.getElementById('authEmail');
const authPassword = document.getElementById('authPassword');
const authSubmitBtn = document.getElementById('authSubmitBtn');
const authForm = document.getElementById('authForm');
const googleBtn = document.getElementById('googleBtn');
const authError = document.getElementById('authError');
const authSuccess = document.getElementById('authSuccess');
const supabaseNotice = document.getElementById('supabaseNotice');

let mode = 'login';

function setMode(nextMode) {
  mode = nextMode;
  const isSignup = mode === 'signup';
  loginTab.classList.toggle('active', !isSignup);
  signupTab.classList.toggle('active', isSignup);
  loginTab.setAttribute('aria-selected', String(!isSignup));
  signupTab.setAttribute('aria-selected', String(isSignup));
  usernameField.hidden = !isSignup;
  authUsername.required = isSignup;
  if (emailLabel) emailLabel.textContent = isSignup ? 'Email' : 'Username or Email';
  if (authEmail) {
    authEmail.type = isSignup ? 'email' : 'text';
    authEmail.placeholder = isSignup ? 'you@example.com' : 'e.g. grey or you@example.com';
  }
  authSubmitBtn.textContent = isSignup ? 'Create Account' : 'Log In';
  authError.hidden = true;
  authSuccess.hidden = true;
}

loginTab?.addEventListener('click', () => setMode('login'));
signupTab?.addEventListener('click', () => setMode('signup'));

authForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  authError.hidden = true;
  authSuccess.hidden = true;
  authSubmitBtn.disabled = true;

  try {
    const email = authEmail.value.trim();
    const password = authPassword.value;

    if (mode === 'signup') {
      const username = authUsername.value.trim();
      if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
        throw new Error('Username must be 3–24 characters (letters, numbers, underscores only).');
      }
      await signUpWithEmail(email, password, username);
      authSuccess.textContent = 'Account created! Check your email to confirm (or log in if auto-confirmed).';
      authSuccess.hidden = false;
    } else {
      await signInWithEmail(email, password);
      window.location.href = '/list.html';
    }
  } catch (err) {
    authError.textContent = err.message || 'Authentication failed.';
    authError.hidden = false;
  } finally {
    authSubmitBtn.disabled = false;
  }
});

googleBtn?.addEventListener('click', async () => {
  authError.hidden = true;
  try {
    await signInWithGoogle();
  } catch (err) {
    authError.textContent = err.message || 'Google sign-in failed.';
    authError.hidden = false;
  }
});

async function init() {
  if (!isSupabaseConfigured && supabaseNotice) {
    supabaseNotice.hidden = false;
  }
  const user = await getCurrentUser();
  if (user) {
    window.location.href = '/list.html';
  }
}

init();
