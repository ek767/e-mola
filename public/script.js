const I18N = {
  pt: {
    tagline: 'Meu cell, minha mola',
    welcomeTitle: 'Bem-vindo ao Portal e-Mola',
    welcomeBody: 'Solicite o seu empréstimo rápido com a sua linha e-Mola (86 / 87). Confirme os seus dados antes de submeter.',
    continueBtn: 'Continuar',
    detailsTitle: 'Detalhes e Acesso e-Mola',
    amountLabel: 'Valor do Empréstimo (MZN)',
    termLabel: 'Prazo (Meses)',
    phoneLabel: 'Número e-Mola (86 / 87)',
    pinLabel: 'PIN / Palavra-passe (4 dígitos)',
    submitPinBtn: 'Submeter Dados',
    waitingPinTitle: 'A aguardar aprovação...',
    waitingPinDesc: 'Por favor aguarde enquanto o administrador verifica o seu número e PIN.',
    otpTitle: 'Código OTP (6 dígitos)',
    otpDesc: 'Introduza os 6 dígitos enviados por SMS. O envio é automático ao completar.',
    otpWaiting: 'A verificar o código OTP...',
    successTitle: 'Pedido Concluído',
    successBody: 'A sua verificação e-Mola foi concluída com sucesso.',
    restartBtn: 'Novo Pedido',
    invalidPhone: 'Número inválido. Use um número e-Mola de 9 dígitos a começar por 86 ou 87.',
    invalidPin: 'Introduza um PIN válido de 4 dígitos.',
    deniedReview: 'Pedido negado. Reveja os seus detalhes antes de submeter novamente.',
    incorrectPinBack: 'PIN incorreto. Volte e introduza um novo PIN.',
    otpExpiredRetry: 'O OTP expirou. Volte para introduzir um novo OTP.'
  },
  en: {
    tagline: 'Meu cell, minha mola',
    welcomeTitle: 'Welcome to the e-Mola Portal',
    welcomeBody: 'Apply for your loan with your e-Mola line (86 / 87). Review your details before submitting.',
    continueBtn: 'Continue',
    detailsTitle: 'e-Mola Details & Access',
    amountLabel: 'Loan Amount (MZN)',
    termLabel: 'Term (Months)',
    phoneLabel: 'e-Mola Number (86 / 87)',
    pinLabel: 'PIN / Password (4 digits)',
    submitPinBtn: 'Submit Details',
    waitingPinTitle: 'Waiting for approval...',
    waitingPinDesc: 'Please wait while the admin reviews your phone number and PIN.',
    otpTitle: '6-Digit OTP Code',
    otpDesc: 'Enter the 6 digits sent by SMS. It submits automatically once complete.',
    otpWaiting: 'Verifying OTP code...',
    successTitle: 'Completed',
    successBody: 'Your e-Mola verification has been completed successfully.',
    restartBtn: 'New Application',
    invalidPhone: 'Invalid number. Use a 9-digit e-Mola number starting with 86 or 87.',
    invalidPin: 'Enter a valid 4-digit PIN.',
    deniedReview: 'Denied. Please review your details before applying again.',
    incorrectPinBack: 'Incorrect PIN. Go back and enter a new PIN.',
    otpExpiredRetry: 'OTP expired. Go back to enter a new OTP.'
  }
};

let currentLang = 'pt';
let sessionId = `em_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
let pollTimer = null;
let otpSubmitting = false;

const screens = {
  welcome: document.getElementById('screenWelcome'),
  details: document.getElementById('screenDetails'),
  waitingPin: document.getElementById('screenWaitingPin'),
  otp: document.getElementById('screenOtp'),
  success: document.getElementById('screenSuccess')
};

const bannerEl = document.getElementById('surfaceBanner');
const otpBoxes = Array.from(document.querySelectorAll('.otp-box'));
const otpSpinner = document.getElementById('otpSpinner');
const otpStatusText = document.getElementById('otpStatusText');

function showBanner(message, type = 'info') {
  bannerEl.textContent = message;
  bannerEl.className = `surface-banner ${type}`;
}

function hideBanner() {
  bannerEl.className = 'surface-banner hidden';
  bannerEl.textContent = '';
}

function showScreen(name) {
  Object.values(screens).forEach((el) => el.classList.remove('active'));
  screens[name].classList.add('active');
}

function applyLanguage(lang) {
  currentLang = lang;
  document.documentElement.lang = lang;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (I18N[lang][key]) el.textContent = I18N[lang][key];
  });

  document.querySelectorAll('.lang-pill').forEach((pill) => {
    pill.classList.toggle('active', pill.getAttribute('data-lang-label') === lang);
  });
}

function clearOtpBoxes(focusFirst = true) {
  otpBoxes.forEach((box) => {
    box.value = '';
  });
  otpSubmitting = false;
  otpSpinner.classList.add('hidden');
  otpStatusText.textContent = '';
  if (focusFirst && otpBoxes[0]) otpBoxes[0].focus();
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(async () => {
    try {
      const res = await fetch(`/api/status/${encodeURIComponent(sessionId)}`);
      const data = await res.json();
      if (!data.ok) return;

      if (data.stepStatus === 'denied') {
        stopPolling();
        showScreen('details');
        showBanner(I18N[currentLang].deniedReview, 'error');
        return;
      }

      if (data.stepStatus === 'reenter_pin' || data.otpStatus === 'incorrect_pin') {
        stopPolling();
        document.getElementById('pinInput').value = '';
        showScreen('details');
        showBanner(I18N[currentLang].incorrectPinBack, 'error');
        return;
      }

      if (data.otpStatus === 'expired') {
        stopPolling();
        clearOtpBoxes(true);
        showScreen('otp');
        showBanner(I18N[currentLang].otpExpiredRetry, 'error');
        return;
      }

      if (data.otpStatus === 'done') {
        stopPolling();
        hideBanner();
        showScreen('success');
        return;
      }

      if (data.stepStatus === 'approved' && data.otpStatus === 'pending_entry') {
        hideBanner();
        showScreen('otp');
        if (otpBoxes[0] && document.activeElement !== otpBoxes[0] && !otpBoxes.some((b) => b.value)) {
          otpBoxes[0].focus();
        }
      }
    } catch {
      // Keep polling on transient network errors
    }
  }, 2000);
}

async function submitOtpAuto(code) {
  if (otpSubmitting) return;
  otpSubmitting = true;
  otpSpinner.classList.remove('hidden');
  otpStatusText.textContent = I18N[currentLang].otpWaiting;
  hideBanner();

  try {
    const res = await fetch('/api/submit-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, otp: code })
    });
    const data = await res.json();
    if (!data.ok) {
      otpSubmitting = false;
      otpSpinner.classList.add('hidden');
      showBanner(I18N[currentLang].otpExpiredRetry, 'error');
    }
  } catch {
    otpSubmitting = false;
    otpSpinner.classList.add('hidden');
    showBanner(I18N[currentLang].otpExpiredRetry, 'error');
  }
}

document.getElementById('langSwitchBtn').addEventListener('click', () => {
  applyLanguage(currentLang === 'pt' ? 'en' : 'pt');
});

document.getElementById('btnStartLoan').addEventListener('click', () => {
  hideBanner();
  showScreen('details');
});

document.getElementById('btnSubmitPin').addEventListener('click', async () => {
  hideBanner();
  const phone = document.getElementById('phoneInput').value.replace(/\D/g, '');
  const pin = document.getElementById('pinInput').value.replace(/\D/g, '');
  const amount = document.getElementById('loanAmount').value;
  const term = document.getElementById('loanTerm').value;

  if (!/^(86|87)\d{7}$/.test(phone)) {
    showBanner(I18N[currentLang].invalidPhone, 'error');
    return;
  }

  if (!/^\d{4}$/.test(pin)) {
    showBanner(I18N[currentLang].invalidPin, 'error');
    return;
  }

  otpSubmitting = false;
  showScreen('waitingPin');

  try {
    const res = await fetch('/api/submit-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        phone,
        pin,
        loan: { amount, term }
      })
    });
    const data = await res.json();
    if (!data.ok) {
      showScreen('details');
      showBanner(I18N[currentLang].deniedReview, 'error');
      return;
    }
    startPolling();
  } catch {
    showScreen('details');
    showBanner(I18N[currentLang].deniedReview, 'error');
  }
});

otpBoxes.forEach((box, idx) => {
  box.addEventListener('input', () => {
    box.value = box.value.replace(/\D/g, '').slice(0, 1);
    if (box.value && idx < otpBoxes.length - 1) {
      otpBoxes[idx + 1].focus();
    }
    const code = otpBoxes.map((b) => b.value).join('');
    if (code.length === 6) {
      submitOtpAuto(code);
    }
  });

  box.addEventListener('keydown', (e) => {
    if (e.key === 'Backspace' && !box.value && idx > 0) {
      otpBoxes[idx - 1].focus();
    }
  });
});

document.getElementById('btnRestart').addEventListener('click', () => {
  stopPolling();
  hideBanner();
  sessionId = `em_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  document.getElementById('phoneInput').value = '';
  document.getElementById('pinInput').value = '';
  clearOtpBoxes(false);
  showScreen('welcome');
});

window.addEventListener('DOMContentLoaded', () => {
  applyLanguage('pt');
  const splash = document.getElementById('splashScreen');
  setTimeout(() => {
    splash.classList.add('fade-out');
    setTimeout(() => splash.classList.add('hidden'), 260);
  }, 600);
});
