const screenSplash = document.getElementById('screenSplash');
const screenLogin = document.getElementById('screenLogin');
const screenSignup = document.getElementById('screenSignup');
const screenHome = document.getElementById('screenHome');
const dust = document.getElementById('dust');
const reticleLite = document.getElementById('reticleLite');

function spawnDust() {
  dust.innerHTML = '';
  const positions = [
    [30, 68], [70, 62], [22, 40], [78, 45], [50, 78], [40, 30], [60, 82]
  ];
  positions.forEach(([x, y], i) => {
    const m = document.createElement('span');
    m.className = 'mote';
    m.style.left = x + '%';
    m.style.top = y + '%';
    m.style.setProperty('--md', (0.7 + i * 0.32) + 's');
    dust.appendChild(m);
  });
}

let timers = [];
function clearTimers() { timers.forEach(clearTimeout); timers = []; }
function at(ms, fn) { timers.push(setTimeout(fn, ms)); }

function playSplash() {
  clearTimers();

  screenSplash.classList.remove('exit');
  screenSplash.classList.add('active');
  screenLogin.classList.remove('active', 'enter', 'enter-left', 'enter-right');
  screenSignup.classList.remove('active', 'enter', 'enter-right');

  reticleLite.classList.remove('settle');
  void reticleLite.offsetWidth; // restart CSS animations

  spawnDust();

  at(1500, () => reticleLite.classList.add('settle'));

  at(2300, () => screenSplash.classList.add('exit'));
  at(2700, () => {
    screenSplash.classList.remove('active');
    resetLoginScreen();
    screenLogin.classList.add('active', 'enter');
  });
}

document.getElementById('replayBtn').addEventListener('click', playSplash);

// ---- Generic MPIN digit-box helpers (4-digit auto-advance + group show/hide toggle) ----
function wireMpinDigits(containerId, onComplete) {
  const digits = [...document.querySelectorAll(`#${containerId} .mpin-digit`)];
  digits.forEach((digit, i) => {
    digit.addEventListener('input', () => {
      digit.value = digit.value.replace(/[^0-9]/g, '').slice(0, 1);
      digit.classList.toggle('filled', digit.value !== '');
      if (digit.value && digits[i + 1]) digits[i + 1].focus();
      if (onComplete && digits.every((d) => d.value)) onComplete();
    });
    digit.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !digit.value && digits[i - 1]) digits[i - 1].focus();
    });
  });
  return digits;
}
function getMpinValue(containerId) {
  return [...document.querySelectorAll(`#${containerId} .mpin-digit`)].map((d) => d.value).join('');
}
function clearMpinDigits(containerId) {
  document.querySelectorAll(`#${containerId} .mpin-digit`).forEach((d) => { d.value = ''; d.classList.remove('filled'); });
}
function wireMpinEyeToggle(buttonId, containerId) {
  const btn = document.getElementById(buttonId);
  const digits = document.querySelectorAll(`#${containerId} .mpin-digit`);
  btn.addEventListener('click', () => {
    const showing = btn.classList.toggle('showing');
    digits.forEach((d) => { d.type = showing ? 'text' : 'password'; });
    btn.setAttribute('aria-label', showing ? 'Hide MPIN' : 'Show MPIN');
  });
}

// ---- MPIN login -> home ----
const TEST_MPIN = '1111';
const loginErrorMsg = document.getElementById('loginErrorMsg');
const loginMpinField = document.getElementById('loginMpinDigits').closest('.field');

wireMpinDigits('loginMpinDigits');
wireMpinEyeToggle('toggleLoginMpin', 'loginMpinDigits');

document.querySelectorAll('#loginMpinDigits .mpin-digit').forEach((input) => {
  input.addEventListener('input', () => {
    loginMpinField.classList.remove('invalid');
    loginErrorMsg.classList.remove('show');
  });
});

document.getElementById('loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const ok = getMpinValue('loginMpinDigits') === TEST_MPIN;
  if (!ok) {
    loginMpinField.classList.add('invalid');
    loginErrorMsg.classList.add('show');
    const wrap = loginMpinField.querySelector('.mpin-row');
    wrap.classList.remove('shake');
    void wrap.offsetWidth;
    wrap.classList.add('shake');
    return;
  }
  loginMpinField.classList.remove('invalid');
  loginErrorMsg.classList.remove('show');
  screenLogin.classList.remove('active');
  screenHome.classList.remove('exit-right');
  screenHome.classList.add('active', 'enter-right');
  updateNavForScreen(screenHome);
  resetLoginScreen();
});

// ---- signup form refs + per-field validation ----
const signupName = document.getElementById('signupName');
const phoneInput = document.getElementById('signupPhone');
const signupSubmitBtn = document.getElementById('signupSubmitBtn');

function setInvalid(fieldEl, invalid) {
  fieldEl.classList.toggle('invalid', invalid);
}

function shakeField(fieldEl) {
  const target = fieldEl.querySelector('.input-wrap') || fieldEl;
  target.classList.remove('shake');
  void target.offsetWidth;
  target.classList.add('shake');
}

const fieldChecks = {
  name: () => signupName.value.trim().length > 0,
  phone: () => phoneInput.value.trim().length > 0,
};

function wireLiveValidation(input, kind) {
  const fieldEl = input.closest('.field');
  input.addEventListener('blur', () => setInvalid(fieldEl, !fieldChecks[kind]()));
  input.addEventListener('input', () => setInvalid(fieldEl, false));
}
wireLiveValidation(signupName, 'name');
wireLiveValidation(phoneInput, 'phone');

function validateSignupFields() {
  let firstInvalid = null;
  Object.entries(fieldChecks).forEach(([kind, check]) => {
    const input = { name: signupName, phone: phoneInput }[kind];
    const fieldEl = input.closest('.field');
    const ok = check();
    setInvalid(fieldEl, !ok);
    if (!ok && !firstInvalid) firstInvalid = fieldEl;
  });
  if (firstInvalid) {
    firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
    shakeField(firstInvalid);
    return false;
  }
  return true;
}

// ---- reusable OTP controller: 6-digit auto-advance + auto-verify + resend timer ----
// Used for the signup phone OTP, and reused as-is for login, Forgot MPIN and Edit Profile.
function createOtpController({ collapseId, digitsContainerId, timerTextId, timerValId, resendLinkId, onComplete }) {
  const collapse = document.getElementById(collapseId);
  const digits = [...document.querySelectorAll(`#${digitsContainerId} .otp-digit`)];
  const timerText = document.getElementById(timerTextId);
  const timerVal = document.getElementById(timerValId);
  const resendLink = document.getElementById(resendLinkId);
  let interval = null;

  function clear() {
    digits.forEach((d) => { d.value = ''; d.classList.remove('filled'); });
  }

  function startTimer(seconds) {
    clearInterval(interval);
    resendLink.classList.remove('active');
    timerText.style.display = '';
    let remaining = seconds;
    const render = () => {
      const m = Math.floor(remaining / 60);
      const s = String(remaining % 60).padStart(2, '0');
      timerVal.textContent = `${m}:${s}`;
    };
    render();
    interval = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(interval);
        timerText.style.display = 'none';
        resendLink.classList.add('active');
        return;
      }
      render();
    }, 1000);
  }

  function maybeAutoVerify() {
    const code = digits.map((d) => d.value).join('');
    if (code.length < 6) return;
    clearInterval(interval);
    digits.forEach((d) => d.setAttribute('disabled', 'true'));
    setTimeout(onComplete, 450);
  }

  digits.forEach((digit, i) => {
    digit.addEventListener('input', () => {
      digit.value = digit.value.replace(/[^0-9]/g, '').slice(0, 1);
      digit.classList.toggle('filled', digit.value !== '');
      if (digit.value && digits[i + 1]) digits[i + 1].focus();
      maybeAutoVerify();
    });
    digit.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !digit.value && digits[i - 1]) digits[i - 1].focus();
    });
    digit.addEventListener('paste', (e) => {
      const text = (e.clipboardData || window.clipboardData).getData('text').replace(/[^0-9]/g, '');
      if (!text) return;
      e.preventDefault();
      text.slice(0, 6).split('').forEach((ch, j) => {
        if (digits[j]) { digits[j].value = ch; digits[j].classList.add('filled'); }
      });
      const next = digits[Math.min(text.length, 5)];
      if (next) next.focus();
      maybeAutoVerify();
    });
  });

  resendLink.addEventListener('click', (e) => {
    e.preventDefault();
    clear();
    digits[0].focus();
    startTimer(30);
  });

  function send() {
    collapse.classList.add('open');
    clear();
    digits.forEach((d) => d.removeAttribute('disabled'));
    startTimer(30);
  }

  function reset() {
    clearInterval(interval);
    collapse.classList.remove('open');
    clear();
    digits.forEach((d) => d.removeAttribute('disabled'));
  }

  return { digits, send, reset };
}

const otpCollapse = document.getElementById('otpCollapse');
const otpBox = document.getElementById('otpBox');
const gstSectionCollapse = document.getElementById('gstSectionCollapse');
const signupOtp = createOtpController({
  collapseId: 'otpCollapse',
  digitsContainerId: 'otpDigits',
  timerTextId: 'otpTimerText',
  timerValId: 'otpTimerVal',
  resendLinkId: 'resendOtpLink',
  onComplete: () => {
    signupSubmitBtn.textContent = 'Verified';
    gstSectionCollapse.classList.add('open');
    setTimeout(() => {
      gstSectionCollapse.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => document.getElementById('gstInput').focus(), 400);
    }, 300);
  },
});

// ---- Submit: validate -> auto-send OTP -> OTP auto-verifies -> reveal GST section ----
document.getElementById('signupForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validateSignupFields()) return;

  signupSubmitBtn.disabled = true;
  signupSubmitBtn.textContent = 'Sending OTP…';
  signupOtp.send();
  setTimeout(() => {
    signupOtp.digits[0].focus();
    otpBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 380);
});

function backToScreenFrom(screenEl, targetScreen) {
  screenEl.classList.add('exit-right');
  setTimeout(() => {
    screenEl.classList.remove('active', 'enter-right', 'exit-right');
    targetScreen.classList.add('active', 'enter-left');
  }, 320);
}

const gstInput = document.getElementById('gstInput');
const verifyGstBtn = document.getElementById('verifyGstBtn');
const gstCollapse = document.getElementById('gstCollapse');
const gstResultCard = document.getElementById('gstResultCard');
const gstBizName = document.getElementById('gstBizName');
const gstAddress = document.getElementById('gstAddress');
const mpinSectionCollapse = document.getElementById('mpinSectionCollapse');

verifyGstBtn.addEventListener('click', () => {
  if (!gstInput.value.trim()) { gstInput.focus(); return; }
  gstInput.readOnly = true;
  verifyGstBtn.disabled = true;
  verifyGstBtn.textContent = 'Verifying…';

  setTimeout(() => {
    // mock API response
    gstBizName.textContent = 'Gupta Jewellers Pvt. Ltd.';
    gstAddress.textContent = 'MG Road, Jaipur, Rajasthan';
    verifyGstBtn.textContent = 'Verified';
    gstCollapse.classList.add('open');

    setTimeout(() => gstResultCard.scrollIntoView({ behavior: 'smooth', block: 'center' }), 420);
    setTimeout(() => {
      mpinSectionCollapse.classList.add('open');
      mpinSectionCollapse.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => document.querySelector('#createMpinDigits .mpin-digit').focus(), 400);
    }, 1200);
  }, 900);
});

// ---- Create MPIN (end of signup flow) -> popup -> home ----
wireMpinDigits('createMpinDigits');
wireMpinDigits('confirmMpinDigits');
wireMpinEyeToggle('toggleCreateMpin', 'createMpinDigits');
wireMpinEyeToggle('toggleConfirmMpin', 'confirmMpinDigits');

const createMpinField = document.getElementById('createMpinDigits').closest('.field');
const confirmMpinField = document.getElementById('confirmMpinDigits').closest('.field');
const accountCreatedToast = document.getElementById('accountCreatedToast');
const accountCreatedMpin = document.getElementById('accountCreatedMpin');
const accountPopupBackdrop = document.getElementById('accountPopupBackdrop');

[...document.querySelectorAll('#createMpinDigits .mpin-digit, #confirmMpinDigits .mpin-digit')].forEach((input) => {
  input.addEventListener('input', () => {
    setInvalid(createMpinField, false);
    setInvalid(confirmMpinField, false);
  });
});

document.getElementById('createMpinSubmitBtn').addEventListener('click', () => {
  const mpin1 = getMpinValue('createMpinDigits');
  const mpin2 = getMpinValue('confirmMpinDigits');
  const mpin1Valid = mpin1.length === 4;
  const mpin2Valid = mpin1Valid && mpin2 === mpin1;

  setInvalid(createMpinField, !mpin1Valid);
  setInvalid(confirmMpinField, !mpin2Valid);

  if (!mpin1Valid) { createMpinField.scrollIntoView({ behavior: 'smooth', block: 'center' }); shakeField(createMpinField); return; }
  if (!mpin2Valid) { confirmMpinField.scrollIntoView({ behavior: 'smooth', block: 'center' }); shakeField(confirmMpinField); return; }

  accountCreatedMpin.textContent = mpin1;
  accountCreatedToast.classList.add('show');
  accountPopupBackdrop.classList.add('show');

  setTimeout(() => {
    accountCreatedToast.classList.remove('show');
    accountPopupBackdrop.classList.remove('show');
    screenSignup.classList.remove('active');
    screenHome.classList.remove('exit-right');
    screenHome.classList.add('active', 'enter-right');
    updateNavForScreen(screenHome);
    clearMpinDigits('createMpinDigits');
    clearMpinDigits('confirmMpinDigits');
  }, 1500);
});

// ---- Forgot MPIN (reached from Login only) — recovers and displays the existing MPIN ----
const screenForgotMpin = document.getElementById('screenForgotMpin');
const forgotMpinPhone = document.getElementById('forgotMpinPhone');
const forgotMpinPhoneField = forgotMpinPhone.closest('.field');
const sendCodeForgotMpin = document.getElementById('sendCodeForgotMpin');
const mpinRevealCollapse = document.getElementById('mpinRevealCollapse');
const recoveredMpin = document.getElementById('recoveredMpin');

const forgotMpinOtp = createOtpController({
  collapseId: 'otpCollapseForgotMpin',
  digitsContainerId: 'otpDigitsForgotMpin',
  timerTextId: 'otpTimerTextForgotMpin',
  timerValId: 'otpTimerValForgotMpin',
  resendLinkId: 'resendOtpForgotMpin',
  onComplete: () => {
    recoveredMpin.textContent = TEST_MPIN;
    mpinRevealCollapse.classList.add('open');
    setTimeout(() => mpinRevealCollapse.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
  },
});

sendCodeForgotMpin.addEventListener('click', () => {
  if (!forgotMpinPhone.value.trim()) {
    setInvalid(forgotMpinPhoneField, true);
    shakeField(forgotMpinPhoneField);
    forgotMpinPhone.focus();
    return;
  }
  setInvalid(forgotMpinPhoneField, false);
  forgotMpinPhone.readOnly = true;
  sendCodeForgotMpin.disabled = true;
  sendCodeForgotMpin.textContent = 'Sent';
  forgotMpinOtp.send();
  setTimeout(() => {
    forgotMpinOtp.digits[0].focus();
    document.getElementById('otpBoxForgotMpin').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 380);
});
forgotMpinPhone.addEventListener('input', () => setInvalid(forgotMpinPhoneField, false));

function resetForgotMpinScreen() {
  forgotMpinOtp.reset();
  mpinRevealCollapse.classList.remove('open');
  forgotMpinPhone.value = '';
  forgotMpinPhone.readOnly = false;
  sendCodeForgotMpin.disabled = false;
  sendCodeForgotMpin.textContent = 'Send code';
  setInvalid(forgotMpinPhoneField, false);
}

let forgotMpinReturn = { screen: screenLogin, label: 'Back to Log In' };

function openForgotMpinFrom(fromScreen, label) {
  forgotMpinReturn = { screen: fromScreen, label };
  document.getElementById('forgotMpinDoneBtn').textContent = label;
  resetForgotMpinScreen();
  fromScreen.classList.remove('active');
  screenForgotMpin.classList.remove('exit-right');
  screenForgotMpin.classList.add('active', 'enter-right');
}

document.getElementById('goForgotMpin').addEventListener('click', (e) => {
  e.preventDefault();
  openForgotMpinFrom(screenLogin, 'Back to Log In');
});

// Returning from Forgot MPIN deliberately does NOT reset the login screen — phone/OTP
// were already verified to get there, so the user resumes right at the MPIN step.
document.getElementById('backFromForgotMpin').addEventListener('click', () => backToScreenFrom(screenForgotMpin, forgotMpinReturn.screen));
document.getElementById('forgotMpinDoneBtn').addEventListener('click', () => backToScreenFrom(screenForgotMpin, forgotMpinReturn.screen));

// ---- Login: phone -> OTP -> MPIN (single scroll, same pattern as Create Account: sections
// reveal downward and the page scrolls to the new section, nothing collapses away) ----
const loginPhone = document.getElementById('loginPhone');
const loginPhoneField = loginPhone.closest('.field');
const sendCodeLogin = document.getElementById('sendCodeLogin');
const loginPhoneCollapse = document.getElementById('loginPhoneCollapse');
const loginMpinCollapse = document.getElementById('loginMpinCollapse');

const loginOtp = createOtpController({
  collapseId: 'otpCollapseLogin',
  digitsContainerId: 'otpDigitsLogin',
  timerTextId: 'otpTimerTextLogin',
  timerValId: 'otpTimerValLogin',
  resendLinkId: 'resendOtpLogin',
  onComplete: () => {
    loginMpinCollapse.classList.add('open');
    setTimeout(() => {
      loginMpinCollapse.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => document.querySelector('#loginMpinDigits .mpin-digit').focus(), 400);
    }, 300);
  },
});

sendCodeLogin.addEventListener('click', () => {
  if (!loginPhone.value.trim()) {
    setInvalid(loginPhoneField, true);
    shakeField(loginPhoneField);
    loginPhone.focus();
    return;
  }
  setInvalid(loginPhoneField, false);
  loginPhone.readOnly = true;
  sendCodeLogin.disabled = true;
  sendCodeLogin.textContent = 'Sent';
  loginOtp.send();
  setTimeout(() => {
    loginOtp.digits[0].focus();
    document.getElementById('otpBoxLogin').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 380);
});
loginPhone.addEventListener('input', () => setInvalid(loginPhoneField, false));

// Returning user: phone is remembered, so Login opens straight on the MPIN step.
function resetLoginScreen() {
  loginOtp.reset();
  document.getElementById('loginKnown').hidden = false;
  loginPhoneCollapse.classList.remove('open');
  loginMpinCollapse.classList.add('open');
  loginPhone.value = '';
  loginPhone.readOnly = false;
  sendCodeLogin.disabled = false;
  sendCodeLogin.textContent = 'Send code';
  setInvalid(loginPhoneField, false);
  clearMpinDigits('loginMpinDigits');
  loginMpinField.classList.remove('invalid');
  loginErrorMsg.classList.remove('show');
}

document.getElementById('loginChangeNumber').addEventListener('click', (e) => {
  e.preventDefault();
  document.getElementById('loginKnown').hidden = true;
  clearMpinDigits('loginMpinDigits');
  loginMpinCollapse.classList.remove('open');
  loginPhoneCollapse.classList.add('open');
  setTimeout(() => loginPhone.focus(), 300);
});
document.getElementById('goSignupFromLogin').addEventListener('click', (e) => {
  e.preventDefault();
  goForward(screenLogin, screenSignup);
});

document.getElementById('goLoginFromSignup').addEventListener('click', (e) => {
  e.preventDefault();
  resetLoginScreen();
  goForward(screenSignup, screenLogin);
});

// ---- Dashboard <-> Scanner flow (Home -> Capture -> Processing -> Review -> Final) ----
const screenSettings = document.getElementById('screenSettings');
const screenDashSettingsMenu = document.getElementById('screenDashSettingsMenu');
const screenDashSettings = document.getElementById('screenDashSettings');
const screenGoldRateView = document.getElementById('screenGoldRateView');
const screenMasterRates = document.getElementById('screenMasterRates');
const screenWastageMaster = document.getElementById('screenWastageMaster');
const screenItemCode = document.getElementById('screenItemCode');
const screenGoldRates = document.getElementById('screenGoldRates');
const screenGoldRateSettings = document.getElementById('screenGoldRateSettings');
const screenGoldKaratSettings = document.getElementById('screenGoldKaratSettings');
const screenSalesInvoice = document.getElementById('screenSalesInvoice');
const screenBizProfile = document.getElementById('screenBizProfile');
const screenProfileVerify = document.getElementById('screenProfileVerify');
const screenEditProfile = document.getElementById('screenEditProfile');
const screenWishlist = document.getElementById('screenWishlist');
const screenNotifications = document.getElementById('screenNotifications');
const screenSubscription = document.getElementById('screenSubscription');
const screenMpinManager = document.getElementById('screenMpinManager');
const screenEarnInvite = document.getElementById('screenEarnInvite');
const screenContactUs = document.getElementById('screenContactUs');
const screenFaqs = document.getElementById('screenFaqs');
const screenEmpList = document.getElementById('screenEmpList');
const screenEmpAdd = document.getElementById('screenEmpAdd');
const screenEmpCredentials = document.getElementById('screenEmpCredentials');
const screenEmpPermissions = document.getElementById('screenEmpPermissions');
const screenEmpMpin = document.getElementById('screenEmpMpin');
const screenEmpDetail = document.getElementById('screenEmpDetail');
const screenScanCapture = document.getElementById('screenScanCapture');
const screenScanProcessing = document.getElementById('screenScanProcessing');
const screenScanReview = document.getElementById('screenScanReview');
const screenInvoiceGen = document.getElementById('screenInvoiceGen');
const screenInvoicePreview = document.getElementById('screenInvoicePreview');

function goForward(fromScreen, toScreen) {
  fromScreen.classList.remove('active');
  toScreen.classList.remove('exit-right');
  toScreen.classList.add('active', 'enter-right');
}
function goBackward(fromScreen, toScreen) {
  fromScreen.classList.add('exit-right');
  setTimeout(() => {
    fromScreen.classList.remove('active', 'enter-right', 'exit-right');
    toScreen.classList.add('active', 'enter-left');
  }, 320);
}

// -- Capture screen state --
const capInstruction = document.getElementById('capInstruction');
const capControlsStep1 = document.getElementById('capControlsStep1');
const capControlsStep2 = document.getElementById('capControlsStep2');
const capFirstPreview = document.getElementById('capFirstPreview');
const capSideIconBtn = document.getElementById('capSideIconBtn');
const capSideIconGallery = document.getElementById('capSideIconGallery');
const capSideIconBin = document.getElementById('capSideIconBin');
let hasFirstCapture = false;

function setCaptureStep(step) {
  hasFirstCapture = step === 'second';
  capControlsStep1.hidden = hasFirstCapture;
  capControlsStep2.hidden = !hasFirstCapture;
  capSideIconGallery.style.display = hasFirstCapture ? 'none' : '';
  capSideIconBin.style.display = hasFirstCapture ? '' : 'none';
  capSideIconBtn.setAttribute('aria-label', hasFirstCapture ? 'Delete captured image' : 'Upload from gallery');
  capFirstPreview.classList.toggle('show', hasFirstCapture);
  capInstruction.textContent = hasFirstCapture ? 'Align back side of tag inside frame' : 'Align jewellery tag inside frame';
}
function resetCaptureScreen() {
  setCaptureStep('first');
}

document.getElementById('capBackBtn').addEventListener('click', () => goBackward(screenScanCapture, screenHome));

document.getElementById('capShutterBtn').addEventListener('click', () => {
  setCaptureStep('second');
});
capSideIconBtn.addEventListener('click', () => {
  setCaptureStep(hasFirstCapture ? 'first' : 'second');
});
document.getElementById('capSecondSideBtn').addEventListener('click', () => {
  capInstruction.textContent = 'Back side captured — tap Calculate to continue';
});
document.getElementById('capCalcBtn').addEventListener('click', () => {
  startProcessing();
});

// -- Processing screen: a ring that fills as the scan progresses (no text), then the scanned result --
const procArc = document.getElementById('procArc');
const procCubeBox = document.getElementById('procCubeBox');
const procCubeFront = document.getElementById('procCubeFront');
const procCubeNext = document.getElementById('procCubeNext');
const PROC_CIRC = 251.33;
const PROC_MSGS = ['Uploading Tags...', 'Processing Tag Details...', 'Calculating MRP...', 'Loading Scanned Results...'];
let procInterval = null;
let procStageIdx = 0;
let procRollTimer = null;

function setProcProgress(percent) {
  procArc.style.strokeDashoffset = String(PROC_CIRC * (1 - percent / 100));
}
function procStageFor(value) {
  return value < 25 ? 0 : value < 55 ? 1 : value < 85 ? 2 : 3;
}
function rollProcText(index) {
  procStageIdx = index;
  procCubeNext.textContent = PROC_MSGS[index];
  procCubeBox.classList.add('roll');
  clearTimeout(procRollTimer);
  procRollTimer = setTimeout(() => {
    procCubeBox.style.transition = 'none';
    procCubeFront.textContent = PROC_MSGS[index];
    procCubeBox.classList.remove('roll');
    void procCubeBox.offsetWidth;
    procCubeBox.style.transition = '';
  }, 600);
}

function startProcessing() {
  goForward(screenScanCapture, screenScanProcessing);
  let value = 0;
  clearInterval(procInterval);
  clearTimeout(procRollTimer);
  procArc.style.transition = 'none';
  procCubeBox.style.transition = 'none';
  setProcProgress(0);
  procStageIdx = 0;
  procCubeFront.textContent = PROC_MSGS[0];
  procCubeBox.classList.remove('roll');
  void procArc.getBoundingClientRect();
  procArc.style.transition = '';
  procCubeBox.style.transition = '';
  procInterval = setInterval(() => {
    value += Math.random() < 0.3 ? 2 : 1;
    if (value > 100) value = 100;
    setProcProgress(value);
    const stage = procStageFor(value);
    if (stage !== procStageIdx) rollProcText(stage);
    if (value >= 100) {
      clearInterval(procInterval);
      setTimeout(() => openNewScan(screenScanProcessing), 700);
    }
  }, 45);
}

// -- Review screen --
document.getElementById('revBackBtn').addEventListener('click', () => goBackward(screenScanReview, reviewReturnScreen));
document.getElementById('revRescanBtn').addEventListener('click', () => {
  resetCaptureScreen();
  goBackward(screenScanReview, screenScanCapture);
});
let invoiceSource = 'single';
let invoiceReturnScreen = screenScanReview;
document.getElementById('revContinueBtn').addEventListener('click', () => {
  invoiceSource = 'single';
  invoiceReturnScreen = screenScanReview;
  openInvoiceGen(screenScanReview);
});

// -- "+ Add Other Charges" tile: reveal an amount row on click --
const chargesTile = document.getElementById('chargesTile');
const addChargeBtn = document.getElementById('addChargeBtn');
addChargeBtn.addEventListener('click', () => {
  if (chargesTile.querySelector('.charge-row')) return;
  const row = document.createElement('div');
  row.className = 'charge-row';
  row.innerHTML = '<div class="input-icon"><span>₹</span><input placeholder="Amount" value=""></div>';
  chargesTile.appendChild(row);
  addChargeBtn.textContent = '+ Add Another';
  row.querySelector('input').focus();
});

// -- Tax (3%) radio + Discount (₹): both change the MRP shown at the top (design only) --
let revTaxOn = false;
function revBaseMrp() { return currentTagId && hc.tags[currentTagId] ? hc.tags[currentTagId].mrp : 0; }
function currentDiscount() { return Math.min(numFrom(document.getElementById('revDiscount').value), revBaseMrp()); }
function currentTax() { return revTaxOn ? Math.round(revBaseMrp() * (parseFloat(document.getElementById('revTaxPct').value) || 0) / 100) : 0; }
function updateRevMrp() {
  const base = revBaseMrp();
  const taxAmt = document.getElementById('revTaxAmt');
  taxAmt.hidden = !revTaxOn;
  taxAmt.textContent = '₹ ' + fmtINR(currentTax());
  document.getElementById('revMrpAmount').textContent = fmtINR(base - currentDiscount() + currentTax());
}
function setTaxOn(on) {
  revTaxOn = on;
  const btn = document.getElementById('revTaxToggle');
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-checked', String(on));
  document.getElementById('taxTile').classList.toggle('on', on);
}
document.getElementById('revTaxToggle').addEventListener('click', () => { setTaxOn(!revTaxOn); updateRevMrp(); });
document.getElementById('revTaxPct').addEventListener('input', (e) => {
  // digits with one decimal point, up to 2 places
  const m = e.target.value.replace(/[^0-9.]/g, '').match(/^\d{0,2}(\.\d{0,2})?/);
  e.target.value = m ? m[0] : '';
  updateRevMrp();
});
document.getElementById('revDiscount').addEventListener('input', (e) => {
  const digits = e.target.value.replace(/[^0-9]/g, '');
  e.target.value = digits ? fmtINR(Number(digits)) : '';
  updateRevMrp();
});

// -- Invoice Generation (customer details) -> Invoice Preview --
document.getElementById('invGenBackBtn').addEventListener('click', () => {
  goBackward(screenInvoiceGen, invoiceReturnScreen);
});
function openInvoicePreview(isEInvoice) {
  const name = document.getElementById('invCustName').value.trim() || 'Garg Jewellers';
  const address = document.getElementById('invCustAddress').value.trim() || '11- Upper Bazar, Police Station, Modinagar, Ghaziabad, Uttar Pradesh 201204';
  const gst = document.getElementById('invCustGst').value.trim();
  const pan = document.getElementById('invCustPan').value.trim();

  document.getElementById('invBilledName').textContent = name;
  document.getElementById('invBilledAddress').textContent = address;
  const idLine = document.getElementById('invBilledGst');
  if (gst) {
    idLine.textContent = 'GSTIN: ' + gst;
    idLine.style.display = '';
  } else if (pan) {
    idLine.textContent = 'PAN: ' + pan;
    idLine.style.display = '';
  } else {
    idLine.style.display = 'none';
  }

  document.getElementById('invIrnDivider').classList.toggle('show', isEInvoice);
  document.getElementById('invIrnBlock').classList.toggle('show', isEInvoice);
  document.querySelector('#screenInvoicePreview .set-header-title').textContent = isEInvoice ? 'E-Invoice' : 'Invoice Preview';

  buildInvoice();
  setInvZoom(1);
  goForward(screenInvoiceGen, screenInvoicePreview);
}

document.getElementById('invGenContinueBtn').addEventListener('click', () => openInvoicePreview(false));
document.getElementById('invGenEInvoiceBtn').addEventListener('click', () => document.getElementById('eInvPopup').classList.add('show'));

// -- Invoice Preview: back, share, download --
document.getElementById('invPreviewBackBtn').addEventListener('click', () => {
  goBackward(screenInvoicePreview, screenInvoiceGen);
});
document.getElementById('invShareBtn').addEventListener('click', () => {
  const name = document.getElementById('invBilledName').textContent;
  const total = document.getElementById('invGrandTotal').textContent;
  const text = encodeURIComponent(`Invoice for ${name}\nGrand Total: ${total}\n— Pratham International (MRPscan)`);
  window.open('https://wa.me/?text=' + text, '_blank');
});
document.getElementById('invDownloadBtn').addEventListener('click', () => {
  setInvZoom(1);
  window.print();
});

// -- Invoice Preview: pinch / wheel / double-tap / button zoom (uses CSS `zoom` so the
//    page-wrap's native scroll can pan around the zoomed sheet, no extra pan logic needed) --
const invSheetEl = document.getElementById('invSheet');
const invPageWrapEl = document.getElementById('invPageWrap');
let invZoomLevel = 1;

function setInvZoom(z) {
  invZoomLevel = Math.min(3, Math.max(1, z));
  invSheetEl.style.zoom = invZoomLevel;
}

document.getElementById('invZoomIn').addEventListener('click', () => setInvZoom(invZoomLevel + 0.25));
document.getElementById('invZoomOut').addEventListener('click', () => setInvZoom(invZoomLevel - 0.25));

invPageWrapEl.addEventListener('wheel', (e) => {
  if (!e.ctrlKey) return; // trackpad pinch sends wheel events with ctrlKey
  e.preventDefault();
  setInvZoom(invZoomLevel - e.deltaY * 0.01);
}, { passive: false });

invPageWrapEl.addEventListener('dblclick', () => {
  setInvZoom(invZoomLevel > 1 ? 1 : 2);
});

function touchDistance(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}
let pinchStartDist = null;
let pinchStartZoom = 1;
invPageWrapEl.addEventListener('touchstart', (e) => {
  if (e.touches.length === 2) {
    pinchStartDist = touchDistance(e.touches);
    pinchStartZoom = invZoomLevel;
  }
});
invPageWrapEl.addEventListener('touchmove', (e) => {
  if (e.touches.length === 2 && pinchStartDist) {
    e.preventDefault();
    setInvZoom(pinchStartZoom * (touchDistance(e.touches) / pinchStartDist));
  }
}, { passive: false });
invPageWrapEl.addEventListener('touchend', () => { pinchStartDist = null; });

// -- Live date / day / time on the home trial tile --
const dashDayEl = document.getElementById('dashDay');
const dashDateEl = document.getElementById('dashDate');
const dashMonthEl = document.getElementById('dashMonth');
const dashTimeEl = document.getElementById('dashTime');
function renderDashClock() {
  const now = new Date();
  if (dashDayEl) dashDayEl.textContent = now.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  if (dashDateEl) dashDateEl.textContent = String(now.getDate());
  if (dashMonthEl) dashMonthEl.textContent = now.toLocaleDateString('en-US', { month: 'short' });
  if (dashTimeEl) dashTimeEl.textContent = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
renderDashClock();
setInterval(renderDashClock, 30000);

// -- Floating bottom nav: global element, shown on Home / Review / Final only --
const floatingNav = document.getElementById('floatingNav');
const navHomeBtn = document.getElementById('navHomeBtn');
const navScanBtn = document.getElementById('navScanBtn');
const screenSettingsGroup = document.getElementById('screenSettingsGroup');
const NAV_VISIBLE_SCREENS = [screenSettingsGroup, screenHome, screenScanReview, screenInvoiceGen, screenInvoicePreview, screenSettings, screenDashSettingsMenu, screenDashSettings, screenGoldRateView, screenMasterRates, screenWastageMaster, screenItemCode, screenGoldRates, screenGoldRateSettings, screenGoldKaratSettings, screenSalesInvoice, screenBizProfile, screenEditProfile, screenWishlist, screenNotifications, screenSubscription, screenMpinManager, screenEarnInvite, screenContactUs, screenFaqs, screenEmpList, screenEmpAdd, screenEmpCredentials, screenEmpPermissions, screenEmpMpin, screenEmpDetail];
let currentScreen = screenSplash;

function updateNavForScreen(screen) {
  currentScreen = screen;
  const visible = NAV_VISIBLE_SCREENS.includes(screen);
  floatingNav.classList.toggle('show', visible);
  navHomeBtn.classList.toggle('active', screen === screenHome);
  navScanBtn.classList.toggle('active', screen === screenScanCapture);
}

const _goForward = goForward;
goForward = function (fromScreen, toScreen) {
  _goForward(fromScreen, toScreen);
  updateNavForScreen(toScreen);
};
const _goBackward = goBackward;
goBackward = function (fromScreen, toScreen) {
  _goBackward(fromScreen, toScreen);
  setTimeout(() => updateNavForScreen(toScreen), 330);
};

navHomeBtn.addEventListener('click', () => {
  if (currentScreen === screenHome) return;
  goBackward(currentScreen, screenHome);
});
navScanBtn.addEventListener('click', () => {
  if (currentScreen === screenScanCapture) return;
  resetCaptureScreen();
  goForward(currentScreen, screenScanCapture);
});

// -- Settings / menu screen (hamburger on Home) --
document.getElementById('dashMenuBtn').addEventListener('click', () => {
  goForward(screenHome, screenSettings);
});
document.getElementById('setBackBtn').addEventListener('click', () => {
  goBackward(screenSettings, screenHome);
});
document.getElementById('setLogoutBtn').addEventListener('click', () => {
  goBackward(screenSettings, screenLogin);
  resetLoginScreen();
});
document.getElementById('setMenuSettingsGroup').addEventListener('click', () => goForward(screenSettings, screenSettingsGroup));
document.getElementById('setGroupBackBtn').addEventListener('click', () => goBackward(screenSettingsGroup, screenSettings));
document.getElementById('setMenuDashboard').addEventListener('click', () => {
  goForward(screenSettingsGroup, screenDashSettingsMenu);
});
document.getElementById('dashSetMenuBackBtn').addEventListener('click', () => {
  goBackward(screenDashSettingsMenu, screenSettingsGroup);
});
document.getElementById('mstChooseBullionRow').addEventListener('click', () => {
  goForward(screenGoldRates, screenDashSettings);
});
document.getElementById('mstChooseGoldRateViewRow').addEventListener('click', () => {
  goForward(screenDashSettingsMenu, screenGoldRateView);
});
document.getElementById('goldRateViewBackBtn').addEventListener('click', () => {
  goBackward(screenGoldRateView, screenDashSettingsMenu);
});
document.getElementById('setMenuSubscription').addEventListener('click', () => {
  goForward(screenSettings, screenSubscription);
});

// -- Earn & Invite --
document.getElementById('setMenuEarnInvite').addEventListener('click', () => {
  goForward(screenSettings, screenEarnInvite);
});
document.getElementById('earnInviteBackBtn').addEventListener('click', () => {
  goBackward(screenEarnInvite, screenSettings);
});

// -- Share Sheet (global overlay, reused by Earn & Invite and Employee Credentials) --
const shareSheetBackdrop = document.getElementById('shareSheetBackdrop');
const shareOptCopyLabel = document.getElementById('shareOptCopyLabel');
let shareSheetMessage = '';

function openShareSheet(message) {
  shareSheetMessage = message;
  shareSheetBackdrop.classList.add('show');
}
function closeShareSheet() {
  shareSheetBackdrop.classList.remove('show');
}
document.getElementById('earnInviteSendBtn').addEventListener('click', function () {
  openShareSheet('Install MRPscan using my referral link and we both earn credits! https://play.google.com/store/apps/details?id=com.mrpscan.app&referrer=utm_source%3Dinvite_demo123');
});
document.getElementById('earnPurchaseSendBtn').addEventListener('click', function () {
  openShareSheet('Install MRPscan using my referral link and we both earn credits! https://play.google.com/store/apps/details?id=com.mrpscan.app&referrer=utm_source%3Dpurchase_demo123');
});
shareSheetBackdrop.addEventListener('click', (e) => {
  if (e.target === shareSheetBackdrop) closeShareSheet();
});
document.getElementById('shareSheetCancel').addEventListener('click', closeShareSheet);
document.querySelectorAll('.share-opt').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const app = btn.dataset.app;
    if (app === 'whatsapp') {
      window.open('https://wa.me/?text=' + encodeURIComponent(shareSheetMessage), '_blank');
      closeShareSheet();
    } else if (app === 'sms') {
      window.location.href = 'sms:?body=' + encodeURIComponent(shareSheetMessage);
      closeShareSheet();
    } else if (app === 'instagram' || app === 'copy') {
      try {
        await navigator.clipboard.writeText(shareSheetMessage);
      } catch (e) {
        console.error('Clipboard write failed', e);
      }
      if (app === 'copy') {
        const original = shareOptCopyLabel.textContent;
        shareOptCopyLabel.textContent = 'Copied!';
        setTimeout(() => { shareOptCopyLabel.textContent = original; }, 1200);
      }
      setTimeout(closeShareSheet, 500);
    }
  });
});

// -- Contact Us --
document.getElementById('setMenuContactUs').addEventListener('click', () => {
  goForward(screenSettings, screenContactUs);
});
document.getElementById('contactUsBackBtn').addEventListener('click', () => {
  goBackward(screenContactUs, screenSettings);
});
document.getElementById('contactWhatsappBtn').addEventListener('click', () => {
  window.open('https://wa.me/919876543210?text=' + encodeURIComponent('Hi, I need help with MRPscan.'), '_blank');
});

// -- FAQs -- (transcribed from voice notes, grouped by section; en/hi text pairs)
const FAQ_SECTIONS = [
  {
    section: { en: 'Login & MPIN', hi: 'लॉगिन और MPIN' },
    items: [
      { q: { en: 'How do I log in to the app?', hi: 'मैं app में login कैसे करूं?' }, a: { en: 'Enter your registered phone number → verify the 6-digit OTP → enter your 4-digit MPIN. No username or password is needed.', hi: 'अपना registered phone number डालें → 6-digit OTP से verify करें → अपना 4-digit MPIN डालें। Username या password की जरूरत नहीं है।' } },
      { q: { en: 'I forgot my MPIN. What should I do?', hi: 'मैं अपना MPIN भूल गया, क्या करूं?' }, a: { en: 'On the login screen tap Forgot MPIN? → enter your phone number → verify the OTP. Your existing MPIN will be shown. Tap Back to Log In and enter it. You won’t be asked for your phone number again.', hi: 'Login screen पर Forgot MPIN? दबाएं → phone number डालें → OTP verify करें। आपका existing MPIN screen पर दिख जाएगा। Back to Log In दबाकर उसे डालें। Phone number दोबारा नहीं पूछा जाएगा।' } },
      { q: { en: 'I didn’t receive the OTP. What now?', hi: 'मुझे OTP नहीं आया, अब क्या करूं?' }, a: { en: 'Wait for the 30-second timer to finish, then tap Resend code. Also check that the phone number is correct and your network is working.', hi: '30 second का timer खत्म होने दें, फिर Resend code दबाएं। साथ ही phone number सही है और network चल रहा है, यह भी जांच लें।' } },
      { q: { en: 'Can I change my phone number or GST number?', hi: 'क्या मैं अपना phone number या GST number बदल सकता हूं?' }, a: { en: 'Yes. Home screen → ☰ Menu → Settings → tap your business name at the top (Profile) → Edit Profile → Change Phone number or Change GST no. For your security you first re-enter your MPIN. Then the new number is verified by OTP, or the GST number is verified and your business details update.', hi: 'हां। Home screen → ☰ Menu → Settings → ऊपर अपने business name पर tap करें (Profile) → Edit Profile → Change Phone number या Change GST no. सुरक्षा के लिए पहले MPIN दोबारा डालना होता है। फिर नया number OTP से verify होता है, या GST number verify होकर business details update हो जाती हैं।' } },
    ],
  },
  {
    section: { en: 'Pricing & Payment', hi: 'कीमत और भुगतान' },
    items: [
      { q: { en: 'How much does MRPscan cost?', hi: 'MRPscan की कीमत कितनी है?' }, a: { en: '₹15,000 + GST, paid one time for each GST-registered business. You get lifetime access with 1000 free credits, and all your users are included. Home screen → ☰ Menu → Settings → Credits & Subscription → Purchase Now.', hi: 'हर GST-registered business के लिए एक बार ₹15,000 + GST। इसमें lifetime access और 1000 free credits मिलते हैं, और आपके सारे users शामिल हैं। Home screen → ☰ Menu → Settings → Credits & Subscription → Purchase Now।' } },
      { q: { en: 'Do I have to pay extra when I add employees?', hi: 'Employee add करने पर क्या मुझे अलग से पैसे देने होंगे?' }, a: { en: 'No. The cost is paid once by the company for its GST license. Any employees you add under that license cost nothing extra.', hi: 'नहीं। Company को अपने GST license के लिए कीमत सिर्फ एक बार देनी होती है। उस license के तहत आप जो भी employees add करें, उनके लिए कोई अलग charge नहीं है।' } },
      { q: { en: 'How do I make the payment?', hi: 'Payment कैसे करूं?' }, a: { en: 'Payment is made online through Razorpay. Home screen → ☰ Menu → Settings → Credits & Subscription → Purchase Now → complete the payment on Razorpay.', hi: 'Payment Razorpay के जरिए online होती है। Home screen → ☰ Menu → Settings → Credits & Subscription → Purchase Now → Razorpay पर payment पूरी करें।' } },
      { q: { en: 'Which payment methods can I use, and what if my payment fails?', hi: 'मैं कौन-से payment तरीके इस्तेमाल कर सकता हूं, और payment fail हो जाए तो क्या करूं?' }, a: { en: 'Razorpay supports UPI, cards and net banking, so you can pay whichever way suits you. If a payment fails, wait for some time and try again: Home screen → ☰ Menu → Settings → Credits & Subscription → Purchase Now.', hi: 'Razorpay पर UPI, card और net banking, सब चलते हैं, तो जो तरीका आपको ठीक लगे उससे pay करें। Payment fail हो जाए तो थोड़ी देर रुककर दोबारा try करें: Home screen → ☰ Menu → Settings → Credits & Subscription → Purchase Now।' } },
      { q: { en: 'Will I get a GST invoice for my purchase?', hi: 'क्या मुझे अपनी purchase का GST invoice मिलेगा?' }, a: { en: 'Yes. Home screen → ☰ Menu → Settings → Credits & Subscription → Purchase Now → enter your email when asked, then pay. After the payment, your GST invoice is sent to that email, so make sure the email you enter is correct.', hi: 'हां। Home screen → ☰ Menu → Settings → Credits & Subscription → Purchase Now → पूछे जाने पर अपना email डालें, फिर payment करें। Payment होने के बाद आपका GST invoice उसी email पर आ जाएगा, इसलिए सही email ही डालें।' } },
      { q: { en: 'Is this a yearly or recurring charge?', hi: 'क्या यह हर साल या बार-बार लगने वाला charge है?' }, a: { en: 'No. It is a one-time payment with no recurring charges, and your access is activated instantly after payment.', hi: 'नहीं। यह एक बार का payment है, कोई recurring charge नहीं है, और payment के तुरंत बाद आपका access activate हो जाता है।' } },
      { q: { en: 'Can I try the app before paying?', hi: 'क्या मैं payment से पहले app try कर सकता हूं?' }, a: { en: 'Yes. You get a 10-day free trial with 10 free credits for your GST. During the trial you pay per scan, and you can recharge credits whenever they run low.', hi: 'हां। आपको अपने GST के लिए 10 दिन का free trial और 10 free credits मिलते हैं। Trial में आप हर scan के हिसाब से pay करते हैं, और credits कम होने पर कभी भी recharge कर सकते हैं।' } },
      { q: { en: 'How do I recharge my credits?', hi: 'मैं अपने credits कैसे recharge करूं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Credits & Subscription → Recharge Credits → enter the credit amount (minimum ₹50) and pay.', hi: 'Home screen → ☰ Menu → Settings → Credits & Subscription → Recharge Credits → credit amount डालें (कम से कम ₹50) और payment करें।' } },
    ],
  },
  {
    section: { en: 'Gold', hi: 'सोना' },
    items: [
      { q: { en: 'Can I choose my preferred Bullion source?', hi: 'क्या मैं अपना पसंदीदा Bullion source चुन सकता हूं?' }, a: { en: 'Yes. Home screen → ☰ Menu → Settings → Dashboard Settings → Choose a Bullion → tick the bullion whose rates you want to show on your Home screen.', hi: 'हां। Home screen → ☰ Menu → Settings → Dashboard Settings → Choose a Bullion → जिस bullion की rates Home screen पर दिखानी हैं, उस पर tick करें।' } },
      { q: { en: 'Can I add my preferred Bullion source?', hi: 'क्या मैं अपना पसंदीदा Bullion source जोड़ सकता हूं?' }, a: { en: 'Yes. Home screen → ☰ Menu → Settings → Dashboard Settings → Choose a Bullion → tap + Add Bullion. We’ll get the required information and update you once it’s done.', hi: 'हां। Home screen → ☰ Menu → Settings → Dashboard Settings → Choose a Bullion → + Add Bullion दबाएं। जरूरी जानकारी लेकर हमारी टीम आपको अपडेट कर देगी।' } },
      { q: { en: 'How can I choose which rates are shown on my dashboard?', hi: 'मैं अपने dashboard पर कौन-सी rates दिखानी हैं, यह कैसे चुनूं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Dashboard Settings → Choose Gold Rate View → tick the MCX, RTGS1, RTGS2 and Retail rates you want for 24K, 22K, 20K, 18K, 14K and 9K gold in the table. You can tick any boxes or none. Only the ticked rates will show on your Home dashboard.', hi: 'Home screen → ☰ Menu → Settings → Dashboard Settings → Choose Gold Rate View → table में 24K, 22K, 20K, 18K, 14K और 9K सोने की जो MCX, RTGS1, RTGS2 और Retail rates चाहिए, उन पर tick करें। कोई भी box चुन सकते हैं या कोई नहीं। सिर्फ tick की हुई rates ही आपके Home dashboard पर दिखेंगी।' } },
      { q: { en: 'Can I change the MCX, Retail and RTGS rates that are shown by default?', hi: 'क्या मैं default दिखने वाली MCX, Retail और RTGS rates बदल सकता हूं?' }, a: { en: 'Yes. Home screen → ☰ Menu → Settings → Masters → Gold → Gold Rate Settings → in each rate card choose + or − under Change By and enter the amount. The Final rate updates right there and is shown on your dashboard from then on.', hi: 'हां। Home screen → ☰ Menu → Settings → Masters → Gold → Gold Rate Settings → हर rate card में Change By के नीचे + या − चुनकर amount डालें। Final rate वहीं तुरंत update हो जाती है और तब से आपके dashboard पर दिखती है।' } },
      { q: { en: 'Can I change the purity percentage of gold?', hi: 'क्या मैं सोने की purity percentage बदल सकता हूं?' }, a: { en: 'Yes, for 22K, 18K, 14K and 9K gold. Home screen → ☰ Menu → Settings → Masters → Gold → Gold Karat Settings → edit the purity percentage for each karat. This percentage will be used every time you calculate MRP.', hi: 'हां, 22K, 18K, 14K और 9K सोने के लिए। Home screen → ☰ Menu → Settings → Masters → Gold → Gold Karat Settings → हर karat की purity percentage edit करें। यह percentage हर बार MRP calculate करते समय इस्तेमाल होगी।' } },
      { q: { en: 'How can I choose RTGS or Cash rate while calculating MRP?', hi: 'MRP calculate करते समय RTGS या Cash rate कैसे चुनूं?' }, a: { en: 'After scanning the tag, go to the Gold section → tap RTGS or Cash rate. The MRP will be calculated using that rate automatically.', hi: 'Tag scan करने के बाद, Gold section में जाकर RTGS या Cash rate पर tap करें। MRP उसी rate से automatically calculate हो जाएगी।' } },
      { q: { en: 'What is the difference between Retail Rate and RTGS Retail Rate?', hi: 'Retail Rate और RTGS Retail Rate में क्या फर्क है?' }, a: { en: 'Both start from the live MCX rate. Retail Rate is MCX plus or minus the amount you set. RTGS Retail Rate is the RTGS-based rate you choose in Gold Rate Settings.', hi: 'दोनों live MCX rate से शुरू होते हैं। Retail Rate में MCX के ऊपर आपका जोड़ा या घटाया हुआ amount लगता है। RTGS Retail Rate वो RTGS-based rate है जो आप Gold Rate Settings में चुनते हैं।' } },
      { q: { en: 'What are RTGS Rate 1 and RTGS Rate 2, and which one is used?', hi: 'RTGS Rate 1 और RTGS Rate 2 क्या हैं, और कौन-सा use होगा?' }, a: { en: 'Home screen → ☰ Menu → Settings → Masters → Gold → Gold Rate Settings. RTGS Rate 1 includes tax (3%). RTGS Rate 2 is RTGS Rate 1 minus the tax % you enter, so it is the rate without tax. Tick the radio button next to the one you want. Only one can be selected at a time.', hi: 'Home screen → ☰ Menu → Settings → Masters → Gold → Gold Rate Settings। RTGS Rate 1 में tax (3%) शामिल है। RTGS Rate 2, RTGS Rate 1 में से आपके डाले हुए tax % घटाकर बनता है, यानी बिना tax वाला rate। जो चाहिए उसके सामने का radio button select करें। एक समय पर एक ही select होता है।' } },
      { q: { en: 'How do I show more than one Bullion rate on my Home screen?', hi: 'मैं Home screen पर एक से ज्यादा Bullion rate कैसे दिखाऊं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Dashboard Settings → Choose a Bullion. Tick the bullions you want and they show on Home. If yours isn’t listed, tap + Add Bullion and we’ll set it up. Rates refresh automatically every 30 seconds.', hi: 'Home screen → ☰ Menu → Settings → Dashboard Settings → Choose a Bullion। जो bullion चाहिए उन पर tick करें, वे Home पर दिखेंगे। आपका bullion list में न हो तो + Add Bullion दबाएं, हम उसे जोड़ देंगे। Rates हर 30 second में अपने आप refresh होते हैं।' } },
      { q: { en: 'Which karat rates can I show on my Home screen?', hi: 'मैं Home screen पर कौन-से karat की rates दिखा सकता हूं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Dashboard Settings → Choose Gold Rate View → tick the rates you want for 24K, 22K, 20K, 18K, 14K and 9K. To change the purity % of a karat, use Masters → Gold → Gold Karat Settings instead.', hi: 'Home screen → ☰ Menu → Settings → Dashboard Settings → Choose Gold Rate View → 24K, 22K, 20K, 18K, 14K और 9K में से जो rates चाहिए उन पर tick करें। किसी karat की purity % बदलनी हो तो Masters → Gold → Gold Karat Settings में जाएं।' } },
    ],
  },
  {
    section: { en: 'Diamond', hi: 'हीरा' },
    items: [
      { q: { en: 'How can I add predefined diamond rates for a particular shape, sieve, color or clarity?', hi: 'किसी particular shape, sieve, color या clarity के लिए predefined diamond rates कैसे add करूं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Masters → Diamond → Add Diamond Rates → fill in the required columns to add rates.', hi: 'Home screen → ☰ Menu → Settings → Masters → Diamond → Add Diamond Rates → जरूरी columns भरकर rates add करें।' } },
      { q: { en: 'If I have a diamond packet code written on my tag, can I add it?', hi: 'अगर मेरे tag पर diamond packet code लिखा है, तो क्या मैं उसे add कर सकता हूं?' }, a: { en: 'Yes. Home screen → ☰ Menu → Settings → Masters → Diamond → Add Diamond Rates → enter the packet code and its rate in the Packet Code column. This rate will be applied automatically whenever the scanner detects this packet code.', hi: 'हां। Home screen → ☰ Menu → Settings → Masters → Diamond → Add Diamond Rates → Packet Code column में packet code और उसकी rate डालें। जब भी scanner यह packet code scan करेगा, यह rate automatically लग जाएगी।' } },
      { q: { en: 'What if I have two diamond packet codes on a single piece of jewellery?', hi: 'अगर एक ही जूलरी पर दो diamond packet codes हों तो क्या होगा?' }, a: { en: 'The scanner will automatically detect both diamonds. While calculating MRP, it will show both weights and rates separately.', hi: 'Scanner दोनों diamonds को automatically detect कर लेगा। MRP calculate करते समय दोनों का weight और rate अलग-अलग दिखेगा।' } },
      { q: { en: 'What if I have a predefined rate in my diamond masters, but I want to edit it while calculating MRP for a customer?', hi: 'अगर मेरे diamond masters में predefined rate है, पर मैं customer के हिसाब से MRP calculate करते समय rate बदलना चाहूं तो?' }, a: { en: 'You can always edit the rate while calculating MRP. The scanner fetches the predefined rate from Masters first, but you can change it at that time.', hi: 'MRP calculate करते समय आप हमेशा rate edit कर सकते हैं। Scanner पहले Masters से predefined rate उठाएगा, पर आप उस समय उसे बदल सकते हैं।' } },
    ],
  },
  {
    section: { en: 'Colorstone', hi: 'कलरस्टोन' },
    items: [
      { q: { en: 'What if I have a colorstone on my tag?', hi: 'अगर मेरे tag पर colorstone है तो क्या होगा?' }, a: { en: 'The scanner will automatically detect the colorstone and its weight on scanning. If the rate is written on the tag, it will fetch that — otherwise, the rate will be taken from the backend.', hi: 'Scan करते ही scanner colorstone और उसका weight automatically detect कर लेगा। अगर rate tag पर लिखी है तो वो ले लेगा — नहीं तो rate backend से आएगी।' } },
      { q: { en: 'How do I add predefined colorstone rates?', hi: 'Predefined colorstone rates कैसे add करूं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Masters → Colorstone → add your predefined rates there.', hi: 'Home screen → ☰ Menu → Settings → Masters → Colorstone → अपनी predefined rates यहां add करें।' } },
      { q: { en: 'How can I edit colorstone rates while calculating MRP?', hi: 'MRP calculate करते समय colorstone rate कैसे edit करूं?' }, a: { en: 'Just change the colorstone rate while calculating MRP — it updates automatically.', hi: 'बस MRP calculate करते समय colorstone rate बदल दें — यह automatically update हो जाएगी।' } },
      { q: { en: 'What if I don’t put a colorstone rate on my tag, and it’s also not in my Masters column?', hi: 'अगर मैं tag पर colorstone rate नहीं डालता, और वो मेरे Masters column में भी नहीं है, तो क्या होगा?' }, a: { en: 'The colorstone will still be detected by the scanner, but the rate column will be empty. Just enter your desired rate, and the MRP will be calculated automatically.', hi: 'Scanner फिर भी colorstone detect कर लेगा, पर rate column खाली रहेगा। बस अपनी मनचाही rate डाल दें, MRP automatically calculate हो जाएगी।' } },
    ],
  },
  {
    section: { en: 'Labour Charge', hi: 'लेबर चार्ज' },
    items: [
      { q: { en: 'What if there is no labour charge written on my tag?', hi: 'अगर मेरे tag पर labour charge नहीं लिखा है तो क्या होगा?' }, a: { en: 'After scanning the tag, the labour charge field will show blank. Just enter your labour rate and select Gross Weight or Net Weight — the labour charge will be calculated automatically.', hi: 'Tag scan करने के बाद labour charge field खाली दिखेगा। बस अपनी labour rate डालें और Gross Weight या Net Weight चुनें — labour charge automatically calculate हो जाएगा।' } },
      { q: { en: 'Can I predefine labour charges for my tags?', hi: 'क्या मैं अपने tags के लिए labour charges predefine कर सकता हूं?' }, a: { en: 'Yes. Home screen → ☰ Menu → Settings → Masters → Labour Charges → add your desired labour rate and select Gross Weight or Net Weight. This will be saved in your Masters and used every time you calculate MRP.', hi: 'हां। Home screen → ☰ Menu → Settings → Masters → Labour Charges → अपनी मनचाही labour rate डालें और Gross Weight या Net Weight चुनें। यह Masters में save हो जाएगा और हर बार MRP calculate करते समय इस्तेमाल होगा।' } },
    ],
  },
  {
    section: { en: 'Wastage', hi: 'वेस्टेज' },
    items: [
      { q: { en: 'How do I add wastage codes?', hi: 'Wastage code कैसे add करूं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Masters → Wastage → add a Wastage Code (for example WS-08) and its Wastage %, then tap Save. It is saved in your Masters.', hi: 'Home screen → ☰ Menu → Settings → Masters → Wastage → Wastage Code (जैसे WS-08) और उसका Wastage % डालें, फिर Save दबाएं। यह आपके Masters में save हो जाएगा।' } },
      { q: { en: 'How do I edit or delete a saved wastage code?', hi: 'Save किया हुआ wastage code कैसे edit या delete करूं?' }, a: { en: 'After you tap Save, the button turns into Edit. Tap Edit, make your changes, then Save again. To remove a code, tap the bin icon.', hi: 'Save दबाने के बाद वह button Edit बन जाता है। Edit दबाएं, बदलाव करें, फिर दोबारा Save करें। Code हटाने के लिए bin icon दबाएं।' } },
      { q: { en: 'How do I use a wastage code while calculating MRP?', hi: 'MRP calculate करते समय wastage code कैसे use करूं?' }, a: { en: 'After scanning a tag, on the Scan Review screen pick your code from the Wastage Code dropdown. It lists the codes you saved in Masters → Wastage. The Wastage and Labour amount fields below can also be edited.', hi: 'Tag scan करने के बाद Scan Review screen पर Wastage Code dropdown से अपना code चुनें। इसमें वही codes दिखते हैं जो आपने Masters → Wastage में save किए हैं। नीचे Wastage और Labour के amount भी edit किए जा सकते हैं।' } },
    ],
  },
  {
    section: { en: 'Item Code', hi: 'आइटम कोड' },
    items: [
      { q: { en: 'How do I add an item code?', hi: 'Item code कैसे add करूं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Masters → Item Code → add your item name and item code. Whenever the scanner scans a matching tag, it will automatically fetch the item name and code and show them on the calculation page.', hi: 'Home screen → ☰ Menu → Settings → Masters → Item Code → अपना item name और item code add करें। जब भी scanner matching tag scan करेगा, item name और code automatically calculation page पर दिख जाएंगे।' } },
    ],
  },
  {
    section: { en: 'Generate Invoice', hi: 'इनवॉइस जनरेट करना' },
    items: [
      { q: { en: 'Can I generate an e-invoice from this app?', hi: 'क्या मैं इस app से e-invoice generate कर सकता हूं?' }, a: { en: 'Yes, but you’ll need to submit a few documents required on the GST portal. Email info@mrpscan.com mentioning that you want the e-invoice facility, and our team will connect with you to set it up.', hi: 'हां, पर उसके लिए आपको GST portal पर जरूरी कुछ documents submit करने होंगे। info@mrpscan.com पर email करें कि आपको e-invoice facility चाहिए, हमारी टीम आपसे contact करके इसे शुरू कर देगी।' } },
      { q: { en: 'Can I send my invoice to another person?', hi: 'क्या मैं अपना invoice किसी और को भेज सकता हूं?' }, a: { en: 'Yes. Generate Invoice → Preview → use the sharing option there to send the invoice to your customer.', hi: 'हां। Generate Invoice → Preview → वहां दिए गए sharing option से customer को invoice भेज सकते हैं।' } },
    ],
  },
  {
    section: { en: 'Wishlist', hi: 'विशलिस्ट' },
    items: [
      { q: { en: 'After calculating the MRP, can I add it to my wishlist?', hi: 'MRP calculate करने के बाद, क्या मैं उसे wishlist में add कर सकता हूं?' }, a: { en: 'Yes. Scan your tag, calculate the MRP, and tap Add to Wishlist at the bottom. It will be saved in your wishlist, shown on the Home page — and you can clear it out anytime.', hi: 'हां। Tag scan करें, MRP calculate करें, और नीचे दिए Add to Wishlist पर tap करें। यह आपकी wishlist में save हो जाएगा, जो Home page पर दिखती है — और आप इसे कभी भी clear कर सकते हैं।' } },
    ],
  },
  {
    section: { en: 'MPIN Manager', hi: 'MPIN मैनेजर' },
    items: [
      { q: { en: 'Can I change my MPIN?', hi: 'क्या मैं अपना MPIN बदल सकता हूं?' }, a: { en: 'Yes, anytime. Home screen → ☰ Menu → Settings → MPIN Manager → enter your current MPIN, then your new 4-digit MPIN and confirm it → Update MPIN. Use the new MPIN the next time you log in.', hi: 'हां, कभी भी। Home screen → ☰ Menu → Settings → MPIN Manager → अपना current MPIN डालें, फिर नया 4-digit MPIN डालकर confirm करें → Update MPIN। अगली बार login पर यही नया MPIN इस्तेमाल करें।' } },
      { q: { en: 'I don’t remember my current MPIN while changing it. What now?', hi: 'MPIN बदलते समय मुझे अपना current MPIN याद नहीं है, अब क्या करूं?' }, a: { en: 'In MPIN Manager tap Forgot MPIN? under the Current MPIN box → enter your phone number → verify the OTP. Your existing MPIN will be shown. Tap Back to MPIN Manager and continue.', hi: 'MPIN Manager में Current MPIN box के नीचे Forgot MPIN? दबाएं → phone number डालें → OTP verify करें। आपका existing MPIN दिख जाएगा। Back to MPIN Manager दबाकर आगे बढ़ें।' } },
    ],
  },
  {
    section: { en: 'Employee Management', hi: 'एम्प्लॉई मैनेजमेंट' },
    items: [
      { q: { en: 'How can I add an employee to my app?', hi: 'मैं अपने app में employee कैसे add करूं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Employee Manager → + Add New Employee → fill in their name, phone number and designation → Continue. A 4-digit login MPIN is generated for them — share it directly from the Credentials screen. They sign in with their phone number, an OTP and this MPIN.', hi: 'Home screen → ☰ Menu → Settings → Employee Manager → + Add New Employee → उनका नाम, phone number और designation भरें → Continue। उनके लिए 4-digit login MPIN बन जाएगा — इसे Credentials screen से ही share कर दें। वे अपने phone number, OTP और इस MPIN से sign in करेंगे।' } },
      { q: { en: 'How can I change my employee’s MPIN?', hi: 'मैं अपने employee का MPIN कैसे बदलूं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Employee Manager → tap the employee’s card → in the MPIN Manager card tap the pencil icon → enter the new 4-digit MPIN twice → Update MPIN. Share the new MPIN with your employee.', hi: 'Home screen → ☰ Menu → Settings → Employee Manager → employee के card पर tap करें → MPIN Manager card में pencil icon दबाएं → नया 4-digit MPIN दो बार डालें → Update MPIN। नया MPIN अपने employee को बता दें।' } },
      { q: { en: 'Can my employee use two different IDs on this app?', hi: 'क्या मेरा employee इस app पर दो अलग-अलग IDs इस्तेमाल कर सकता है?' }, a: { en: 'No — only one login is allowed per employee, tied to one mobile number under your GST license.', hi: 'नहीं — हर employee का सिर्फ एक ही login होगा, जो आपके GST license के तहत एक mobile number से जुड़ा होगा।' } },
      { q: { en: 'How can I control which gold rate tiles are shown to my employee?', hi: 'मैं अपने employee को दिखने वाली gold rate tiles कैसे control करूं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Employee Manager → select the employee → Set Permission → Dashboard Matrices → select the gold rates you want them to see. Only the rates you select will show up in their app.', hi: 'Home screen → ☰ Menu → Settings → Employee Manager → employee चुनें → Set Permission → Dashboard Matrices → जो gold rates उन्हें दिखानी हैं वो select करें। सिर्फ selected rates ही उनके app में दिखेंगी।' } },
      { q: { en: 'How can I make sure my employee cannot change the gold rates?', hi: 'मैं कैसे पक्का करूं कि मेरा employee gold rates ना बदल सके?' }, a: { en: 'Home screen → ☰ Menu → Settings → Employee Manager → select the employee → Set Permission → Give Rate Edit Access → leave Gold unchecked. If it’s unchecked, they won’t be able to edit gold rates.', hi: 'Home screen → ☰ Menu → Settings → Employee Manager → employee चुनें → Set Permission → Give Rate Edit Access → Gold को unchecked रहने दें। Unchecked रहने पर वो gold rates edit नहीं कर पाएंगे।' } },
      { q: { en: 'How can I make sure my employee cannot change the diamond rates?', hi: 'मैं कैसे पक्का करूं कि मेरा employee diamond rates ना बदल सके?' }, a: { en: 'Home screen → ☰ Menu → Settings → Employee Manager → select the employee → Set Permission → Give Rate Edit Access → leave Diamond unchecked. If it’s checked, they can edit diamond rates — if not, they can’t.', hi: 'Home screen → ☰ Menu → Settings → Employee Manager → employee चुनें → Set Permission → Give Rate Edit Access → Diamond को unchecked रहने दें। Checked होने पर वो diamond rates edit कर सकते हैं — नहीं तो नहीं।' } },
      { q: { en: 'How can I make sure my employee cannot change the labour rates?', hi: 'मैं कैसे पक्का करूं कि मेरा employee labour rates ना बदल सके?' }, a: { en: 'Home screen → ☰ Menu → Settings → Employee Manager → select the employee → Set Permission → Give Rate Edit Access → leave Labour Charges unchecked to stop them from editing labour rates while calculating MRP.', hi: 'Home screen → ☰ Menu → Settings → Employee Manager → employee चुनें → Set Permission → Give Rate Edit Access → Labour Charges को unchecked रखें ताकि वो MRP calculate करते समय labour rates edit ना कर सकें।' } },
      { q: { en: 'How can I make sure my employee sees only RTGS rate, only Cash rate, or both?', hi: 'मैं कैसे पक्का करूं कि मेरा employee सिर्फ RTGS rate, सिर्फ Cash rate, या दोनों देख सके?' }, a: { en: 'Home screen → ☰ Menu → Settings → Employee Manager → select the employee → Set Permission → Gold Rate Options While Calculating → choose RTGS Rate Only, Cash Rate Only, or Both. This controls what’s shown in their app.', hi: 'Home screen → ☰ Menu → Settings → Employee Manager → employee चुनें → Set Permission → Gold Rate Options While Calculating → RTGS Rate Only, Cash Rate Only, या Both में से चुनें। इससे तय होगा कि उनके app में क्या दिखेगा।' } },
      { q: { en: 'How can I make sure my employee cannot edit the purity percentage while calculating MRP?', hi: 'मैं कैसे पक्का करूं कि मेरा employee MRP calculate करते समय purity percentage edit ना कर सके?' }, a: { en: 'Home screen → ☰ Menu → Settings → Employee Manager → select the employee → Set Permission → leave Edit Purity (%) unchecked to stop them from changing the purity percentage while calculating MRP.', hi: 'Home screen → ☰ Menu → Settings → Employee Manager → employee चुनें → Set Permission → Edit Purity (%) को unchecked रखें ताकि वो MRP calculate करते समय purity percentage ना बदल सकें।' } },
      { q: { en: 'What if my employee leaves my company?', hi: 'अगर मेरा employee कंपनी छोड़ दे तो क्या करूं?' }, a: { en: 'Home screen → ☰ Menu → Settings → Employee Manager → tap the employee’s card → turn off Active Account. All app features will be disabled for that employee’s number.', hi: 'Home screen → ☰ Menu → Settings → Employee Manager → employee के card पर tap करें → Active Account को off कर दें। उस employee के number पर app के सारे features disable हो जाएंगे।' } },
    ],
  },
];

const setMenuFaqsBtn = document.getElementById('setMenuFaqs');
const faqList = document.getElementById('faqList');
const faqEmpty = document.getElementById('faqEmpty');
const faqSearchInput = document.getElementById('faqSearchInput');
const faqSearchClear = document.getElementById('faqSearchClear');
const faqLangBtn = document.getElementById('faqLangBtn');
const faqLangMenu = document.getElementById('faqLangMenu');
let faqLang = 'en';

const FAQ_STRINGS = {
  searchPlaceholder: { en: 'Search FAQs', hi: 'सवाल खोजें' },
  emptyState: { en: 'No matching questions found.', hi: 'कोई मिलता-जुलता सवाल नहीं मिला।' },
};

function renderFaqs(sections, opts = {}) {
  faqList.innerHTML = '';
  const hasResults = sections.some((s) => s.items.length > 0);
  faqEmpty.hidden = hasResults;
  faqList.hidden = !hasResults;
  sections.forEach((section) => {
    if (section.items.length === 0) return;
    const card = document.createElement('div');
    card.className = 'faq-section-card';
    card.innerHTML = `
      <button type="button" class="faq-section-head">
        <span class="faq-section-title">${section.section[faqLang]}</span>
        <svg class="faq-section-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <div class="faq-section-body"></div>
    `;
    const sectionHead = card.querySelector('.faq-section-head');
    const sectionBody = card.querySelector('.faq-section-body');
    section.items.forEach((item, i) => {
      const row = document.createElement('div');
      row.className = 'faq-item';
      row.innerHTML = `
        <button type="button" class="faq-q-head">
          <span class="faq-q-num">${i + 1}.</span>
          <span class="faq-q-text">${item.q[faqLang]}</span>
          <svg class="faq-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <div class="faq-a-body"><p class="faq-a-text">${item.a[faqLang]}</p></div>
      `;
      const qHead = row.querySelector('.faq-q-head');
      const qBody = row.querySelector('.faq-a-body');
      qHead.addEventListener('click', () => {
        const isOpen = qBody.classList.toggle('show');
        qHead.classList.toggle('open', isOpen);
      });
      sectionBody.appendChild(row);
    });
    sectionHead.addEventListener('click', () => {
      const isOpen = sectionBody.classList.toggle('show');
      sectionHead.classList.toggle('open', isOpen);
    });
    if (opts.expandSections) {
      sectionBody.classList.add('show');
      sectionHead.classList.add('open');
    }
    faqList.appendChild(card);
  });
}
renderFaqs(FAQ_SECTIONS);

function filterFaqs() {
  const term = faqSearchInput.value.trim().toLowerCase();
  faqSearchClear.hidden = term.length === 0;
  if (!term) {
    renderFaqs(FAQ_SECTIONS);
    return;
  }
  const filtered = FAQ_SECTIONS.map((section) => ({
    section: section.section,
    items: section.items.filter((item) => item.q[faqLang].toLowerCase().includes(term) || item.a[faqLang].toLowerCase().includes(term)),
  }));
  renderFaqs(filtered, { expandSections: true });
}
faqSearchInput.addEventListener('input', filterFaqs);
faqSearchClear.addEventListener('click', () => {
  faqSearchInput.value = '';
  filterFaqs();
  faqSearchInput.focus();
});

faqLangBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  faqLangMenu.hidden = !faqLangMenu.hidden;
});
document.querySelectorAll('.faq-lang-opt').forEach((opt) => {
  opt.addEventListener('click', () => {
    faqLang = opt.dataset.lang;
    document.querySelectorAll('.faq-lang-opt').forEach((o) => o.classList.toggle('active', o === opt));
    faqLangMenu.hidden = true;
    faqSearchInput.placeholder = FAQ_STRINGS.searchPlaceholder[faqLang];
    faqEmpty.textContent = FAQ_STRINGS.emptyState[faqLang];
    filterFaqs();
  });
});
document.addEventListener('click', (e) => {
  if (!faqLangMenu.hidden && !faqLangMenu.contains(e.target) && e.target !== faqLangBtn) {
    faqLangMenu.hidden = true;
  }
});

setMenuFaqsBtn.addEventListener('click', () => {
  goForward(screenSettings, screenFaqs);
});
document.getElementById('faqsBackBtn').addEventListener('click', () => {
  goBackward(screenFaqs, screenSettings);
});
document.getElementById('mpinMgrBackBtn').addEventListener('click', () => {
  goBackward(screenMpinManager, screenSettings);
});
document.getElementById('mpinMgrForgotLink').addEventListener('click', (e) => {
  e.preventDefault();
  openForgotMpinFrom(screenMpinManager, 'Back to MPIN Manager');
});
['Current', 'New', 'Confirm'].forEach((k) => {
  wireMpinDigits('mpinMgr' + k + 'Digits');
  wireMpinEyeToggle('toggleMpinMgr' + k, 'mpinMgr' + k + 'Digits');
  document.querySelectorAll('#mpinMgr' + k + 'Digits .mpin-digit').forEach((input) => {
    input.addEventListener('input', () => input.closest('.field').classList.remove('invalid'));
  });
});
function mpinFieldFail(containerId) {
  const field = document.getElementById(containerId).closest('.field');
  field.classList.add('invalid');
  field.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const wrap = field.querySelector('.mpin-row');
  wrap.classList.remove('shake');
  void wrap.offsetWidth;
  wrap.classList.add('shake');
}
document.getElementById('mpinMgrUpdateBtn').addEventListener('click', () => {
  const current = getMpinValue('mpinMgrCurrentDigits');
  const next = getMpinValue('mpinMgrNewDigits');
  const confirm = getMpinValue('mpinMgrConfirmDigits');
  if (current !== TEST_MPIN) { mpinFieldFail('mpinMgrCurrentDigits'); return; }
  if (next.length !== 4) { mpinFieldFail('mpinMgrNewDigits'); return; }
  if (confirm !== next) { mpinFieldFail('mpinMgrConfirmDigits'); return; }

  const btn = document.getElementById('mpinMgrUpdateBtn');
  btn.textContent = 'MPIN Updated ✓';
  setTimeout(() => {
    btn.textContent = 'Update MPIN';
    ['Current', 'New', 'Confirm'].forEach((k) => clearMpinDigits('mpinMgr' + k + 'Digits'));
    goBackward(screenMpinManager, screenSettings);
  }, 1000);
});
document.getElementById('dashSetBackBtn').addEventListener('click', () => {
  goBackward(screenDashSettings, screenGoldRates);
});

// -- Live rate cards: JMD Patil / Mega Bullion / Shri Sai / Shri Ganesh, from the gold-rate-tracker API --
// Same feed as the admin dashboard (https://d2r9p5yl881cyw.cloudfront.net):
//   GET https://17gdivfex7.execute-api.ap-south-1.amazonaws.com/
//   -> [{ source, name, timestamp, rows:[{label,buy,sell}], diff1 (cash badla), diff2 (rtgs badla) }, ...]
// Dashboard Settings lists all cards with a checkbox each; the ticked ones are shown on Home.
// Refreshed every 30s, exactly like the dashboard.
const RATES_API_URL = 'https://17gdivfex7.execute-api.ap-south-1.amazonaws.com/';
const dsRateCards = document.getElementById('dsRateCards');
const homeMcxValue = document.getElementById('homeMcxValue');
const homeRateSources = document.getElementById('homeRateSources');
const HOME_MCX_FALLBACK = homeMcxValue.textContent;
let rateSources = null; // null = still loading, [] = failed
const selectedRateSources = new Set(['jmd_patil']);
const customBullionSources = []; // added via "+ Add Bullion"; merged in on every render so the 30s refresh doesn't wipe them
let customBullionCounter = 0;

function escHtml(v) {
  return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmtRate(v) {
  if (v === null || v === undefined || v === '-' || v === '') return '<span class="rc-na">—</span>';
  const n = Number(v);
  return Number.isNaN(n) ? escHtml(v) : n.toLocaleString('en-IN');
}
function fmtSigned(v) {
  if (v === null || v === undefined || v === '-' || v === '') return '<span class="rc-na">—</span>';
  const n = Number(v);
  if (Number.isNaN(n)) return escHtml(v);
  return (n > 0 ? '+' : '') + n.toLocaleString('en-IN');
}
function fmtUpdated(ts) {
  const d = new Date(String(ts).replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  return Number.isNaN(d.getTime()) ? '' : 'Updated ' + d.toLocaleTimeString('en-IN');
}

function rateCardHtml(src, selectable) {
  const rows = src.rows.map((r) => `<tr><td class="rc-label">${escHtml(r.label)}</td><td class="rc-sell">${fmtRate(r.sell)}</td></tr>`).join('');
  const check = selectable
    ? `<input type="checkbox" class="ds-check" data-source="${escHtml(src.source)}" ${selectedRateSources.has(src.source) ? 'checked' : ''} aria-label="Show ${escHtml(src.name)} on Home">`
    : '';
  const tag = selectable ? 'label' : 'div';
  return `<${tag} class="rc-card">
    <div class="rc-head">
      <div><h4 class="rc-name">${escHtml(src.name)}</h4><span class="rc-sub">${fmtUpdated(src.timestamp)}</span></div>
      ${check}
    </div>
    <table class="rc-table">
      <thead><tr><th>Product</th><th>Sell</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="rc-badla">
      <div class="rc-badla-title">Badla Bhaw</div>
      <div class="rc-badla-items">
        <div><small>Cash</small><b>${fmtSigned(src.diff1)}</b></div>
        <div><small>RTGS</small><b>${fmtSigned(src.diff2)}</b></div>
      </div>
    </div>
  </${tag}>`;
}

function mcxSell(src) {
  const row = src.rows.find((r) => /MCX/i.test(r.label));
  const n = row ? Number(row.sell) : NaN;
  return Number.isNaN(n) ? null : n;
}

// Cash / RTGS rate = the source's MCX sell + its badla; "—" when either is missing
function fmtRateFromBadla(src, badla) {
  const mcx = mcxSell(src);
  const b = badla === null || badla === undefined || badla === '' || badla === '-' ? NaN : Number(badla);
  if (mcx === null || Number.isNaN(b)) return '<span class="rc-na">—</span>';
  return (mcx + b).toLocaleString('en-IN');
}

function renderRateCards() {
  const sources = [...(rateSources || []), ...customBullionSources];
  dsRateCards.innerHTML = sources.map((s) => rateCardHtml(s, true)).join('');
  const chosen = sources.filter((s) => selectedRateSources.has(s.source));
  const mcx = (chosen.length ? chosen : sources).map(mcxSell).find((n) => n !== null);
  homeMcxValue.textContent = mcx ? mcx.toLocaleString('en-IN') : HOME_MCX_FALLBACK;
  homeRateSources.innerHTML = chosen.map((s) => `<div class="dash-src">
    <div class="dash-src-badla">
      <div class="dash-badge"><b>${fmtRateFromBadla(s, s.diff1)}</b><small>Retail Rate</small></div>
      <div class="dash-badge"><b>${fmtRateFromBadla(s, s.diff2)}</b><small>RTGS Retail Rate</small></div>
    </div>
    <span class="dash-src-by">rate by ${escHtml(s.name)}</span>
  </div>`).join('');
}

async function loadRates() {
  try {
    const res = await fetch(RATES_API_URL);
    if (!res.ok) throw new Error('Rates API returned ' + res.status);
    rateSources = await res.json();
  } catch (e) {
    console.error('Live rates refresh failed', e);
    if (rateSources === null) rateSources = [];
  }
  renderRateCards();
}

dsRateCards.addEventListener('change', (e) => {
  const box = e.target.closest('.ds-check');
  if (!box) return;
  if (box.checked) selectedRateSources.add(box.dataset.source);
  else selectedRateSources.delete(box.dataset.source);
  renderRateCards();
});

document.getElementById('dsAddBullionBtn').addEventListener('click', () => {
  customBullionCounter += 1;
  const source = 'custom_' + customBullionCounter;
  customBullionSources.push({
    source,
    name: 'New Bullion ' + customBullionCounter,
    timestamp: new Date().toISOString(),
    rows: [
      { label: 'Gold Future MCX', buy: null, sell: null },
      { label: '99.50 Gold Cash', buy: null, sell: null },
      { label: '99.50 Gold RTGS', buy: null, sell: null },
    ],
    diff1: null,
    diff2: null,
  });
  selectedRateSources.add(source);
  renderRateCards();
});

renderRateCards();
loadRates();
setInterval(loadRates, 30000);
document.getElementById('setMenuMasters').addEventListener('click', () => {
  goForward(screenSettingsGroup, screenMasterRates);
});
document.getElementById('mstRatesBackBtn').addEventListener('click', () => {
  goBackward(screenMasterRates, screenSettingsGroup);
});

// -- Masters -> Item Code --
document.getElementById('mstItemCodeRow').addEventListener('click', () => {
  goForward(screenMasterRates, screenItemCode);
});
document.getElementById('itemCodeBackBtn').addEventListener('click', () => {
  goBackward(screenItemCode, screenMasterRates);
});

const ITC_SAVE_ICON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ITC_EDIT_ICON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M12 20h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ITC_DELETE_ICON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2m-8 0 1 13a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-13" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const itcList = document.getElementById('itcList');

function renumberItcRows() {
  [...itcList.querySelectorAll('.itc-row')].forEach((row, i) => {
    row.querySelector('.itc-num').textContent = (i + 1) + '.';
  });
}

function wireItcRow(row) {
  const saveBtn = row.querySelector('.itc-icon-btn-save');
  const editBtn = row.querySelector('.itc-icon-btn-edit');
  const deleteBtn = row.querySelector('.itc-icon-btn-danger');
  const inputs = [...row.querySelectorAll('input')];

  function setEditing(editing) {
    inputs.forEach((input) => { input.readOnly = !editing; });
    row.classList.toggle('editing', editing);
    editBtn.disabled = editing;
    saveBtn.disabled = !editing;
    if (editing) inputs[0].focus();
  }

  editBtn.addEventListener('click', () => setEditing(true));
  saveBtn.addEventListener('click', () => setEditing(false));
  deleteBtn.addEventListener('click', () => {
    if (itcList.querySelectorAll('.itc-row').length <= 1) return;
    row.remove();
    renumberItcRows();
  });
}
wireItcRow(itcList.querySelector('.itc-row'));

document.getElementById('itcAddBtn').addEventListener('click', () => {
  const row = document.createElement('div');
  row.className = 'itc-row';
  row.innerHTML = `
    <div class="itc-row-main">
      <span class="itc-num"></span>
      <div class="itc-row-fields-wrap">
        <div class="itc-row-fields">
          <label class="itc-field"><span>Item Name</span><input type="text" readonly></label>
          <label class="itc-field"><span>Item Code</span><input type="text" readonly></label>
        </div>
        <div class="itc-row-fields">
          <label class="itc-field"><span>Wastage</span><input type="text" readonly></label>
          <label class="itc-field"><span>Labour</span><input type="text" readonly></label>
        </div>
      </div>
      <div class="itc-actions">
        <button class="itc-icon-btn itc-icon-btn-save" aria-label="Save" disabled>${ITC_SAVE_ICON}</button>
        <button class="itc-icon-btn itc-icon-btn-edit" aria-label="Edit">${ITC_EDIT_ICON}</button>
        <button class="itc-icon-btn itc-icon-btn-danger" aria-label="Delete">${ITC_DELETE_ICON}</button>
      </div>
    </div>
  `;
  itcList.appendChild(row);
  wireItcRow(row);
  renumberItcRows();
});

// -- Masters -> Wastage (starts editable; Save locks it + flips the button to Edit; Edit unlocks it again) --
document.getElementById('mstWastageRow').addEventListener('click', () => {
  goForward(screenMasterRates, screenWastageMaster);
});
document.getElementById('wastageMasterBackBtn').addEventListener('click', () => {
  goBackward(screenWastageMaster, screenMasterRates);
});

const wstList = document.getElementById('wstList');
const WST_SAVE_ICON = '<svg class="wst-icon-save" width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const WST_EDIT_ICON = '<svg class="wst-icon-edit" width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M12 20h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renumberWstRows() {
  [...wstList.querySelectorAll('.itc-row')].forEach((row, i) => {
    row.querySelector('.itc-num').textContent = (i + 1) + '.';
  });
}

// Scanner Review's Wastage Code dropdown -> populated from the codes saved in Masters -> Wastage
function populateWastageCodeOptions(preferred) {
  const select = document.getElementById('wastageCodeSelect');
  if (!select) return;
  const currentValue = preferred || select.value || 'WS-08';
  const codes = [...wstList.querySelectorAll('.itc-row')]
    .map((row) => row.querySelector('.itc-field input').value.trim())
    .filter((code) => code);
  if (currentValue && !codes.includes(currentValue)) codes.unshift(currentValue);
  select.innerHTML = codes.map((code) => `<option value="${escHtml(code)}"${code === currentValue ? ' selected' : ''}>${escHtml(code)}</option>`).join('');
}

function wireWstRow(row) {
  const toggleBtn = row.querySelector('.wst-toggle-btn');
  const deleteBtn = row.querySelector('.itc-icon-btn-danger');
  const inputs = [...row.querySelectorAll('input')];

  toggleBtn.addEventListener('click', () => {
    const nowLocked = !toggleBtn.classList.contains('locked');
    toggleBtn.classList.toggle('locked', nowLocked);
    inputs.forEach((input) => { input.readOnly = nowLocked; });
    toggleBtn.setAttribute('aria-label', nowLocked ? 'Edit' : 'Save');
    if (!nowLocked) inputs[0].focus();
  });

  deleteBtn.addEventListener('click', () => {
    if (wstList.querySelectorAll('.itc-row').length <= 1) return;
    row.remove();
    renumberWstRows();
  });
}
wireWstRow(wstList.querySelector('.itc-row'));

function createWstRow(code, pct, locked) {
  const row = document.createElement('div');
  row.className = 'itc-row';
  row.innerHTML = `
    <div class="itc-row-main">
      <span class="itc-num"></span>
      <div class="itc-row-fields-wrap">
        <div class="itc-row-fields">
          <label class="itc-field"><span>Wastage Code</span><input type="text" value="${escHtml(code)}"></label>
          <label class="itc-field"><span>Wastage %</span><input type="text" value="${escHtml(pct)}"></label>
        </div>
      </div>
      <div class="wst-actions">
        <button class="itc-icon-btn wst-toggle-btn" aria-label="Save">${WST_SAVE_ICON}${WST_EDIT_ICON}</button>
        <button class="itc-icon-btn itc-icon-btn-danger" aria-label="Delete">${ITC_DELETE_ICON}</button>
      </div>
    </div>
  `;
  wstList.appendChild(row);
  wireWstRow(row);
  renumberWstRows();
  if (locked) row.querySelector('.wst-toggle-btn').click();
  return row;
}

document.getElementById('wstAddBtn').addEventListener('click', () => {
  createWstRow('', '', false).querySelector('input').focus();
});

// -- Masters -> Gold --
document.getElementById('mstGoldRow').addEventListener('click', () => {
  goForward(screenMasterRates, screenGoldRates);
});
document.getElementById('goldRatesBackBtn').addEventListener('click', () => {
  goBackward(screenGoldRates, screenMasterRates);
});

document.getElementById('mstGoldRateSettingsRow').addEventListener('click', () => {
  renderGoldRateSettings();
  goForward(screenGoldRates, screenGoldRateSettings);
});
document.getElementById('goldRateSettingsBackBtn').addEventListener('click', () => {
  goBackward(screenGoldRateSettings, screenGoldRates);
});

document.getElementById('mstGoldKaratSettingsRow').addEventListener('click', () => {
  goForward(screenGoldRates, screenGoldKaratSettings);
});
document.getElementById('goldKaratSettingsBackBtn').addEventListener('click', () => {
  goBackward(screenGoldKaratSettings, screenGoldRates);
});

// Gold Rate Settings: Final MCX = current MCX +/- its own change;
// Retail / RTGS Rate 1 / RTGS Rate 2 all cascade from that Final MCX +/- their own change.
// RTGS Rate 2 additionally lets you layer a manual tax % on top (RTGS Rate 1 is the "tax included" version).
// "Change By" defaults to the primary bullion source's live badla (same one shown on Home).
const grsMcxCurrent = document.getElementById('grsMcxCurrent');
const grsMcxChangeInput = document.getElementById('grsMcxChangeInput');
const grsMcxFinal = document.getElementById('grsMcxFinal');
const grsCashSub = document.getElementById('grsCashSub');
const grsCashChangeInput = document.getElementById('grsCashChangeInput');
const grsCashFinal = document.getElementById('grsCashFinal');
const grsRtgs1Sub = document.getElementById('grsRtgs1Sub');
const grsRtgs1ChangeInput = document.getElementById('grsRtgs1ChangeInput');
const grsRtgs1Final = document.getElementById('grsRtgs1Final');
const grsRtgs2Sub = document.getElementById('grsRtgs2Sub');
const grsRtgs2TaxInput = document.getElementById('grsRtgs2TaxInput');
const grsRtgs2Final = document.getElementById('grsRtgs2Final');
let grsMcxBase = 0;

function grsSetSign(key, negative) {
  document.querySelectorAll(`.grs-sign-toggle[data-target="${key}"] .grs-sign-btn`).forEach((b) => {
    b.classList.toggle('active', negative === (b.dataset.sign === '-'));
  });
}
function grsSignedAmount(key, input) {
  const activeBtn = document.querySelector(`.grs-sign-toggle[data-target="${key}"] .grs-sign-btn.active`);
  const sign = activeBtn && activeBtn.dataset.sign === '-' ? -1 : 1;
  const amt = parseInt(input.value.replace(/[^0-9]/g, ''), 10) || 0;
  return sign * amt;
}
function grsFmtSigned(n) {
  return (n >= 0 ? '+' : '-') + Math.abs(n).toLocaleString('en-IN');
}
function grsRecompute() {
  const finalMcx = grsMcxBase + grsSignedAmount('mcx', grsMcxChangeInput);
  const finalCash = finalMcx + grsSignedAmount('cash', grsCashChangeInput);
  const finalRtgs1 = finalMcx + grsSignedAmount('rtgs1', grsRtgs1ChangeInput);
  // RTGS Rate 2 = RTGS Rate 1 minus its tax (RTGS 1 already includes tax; this strips it back out)
  const taxPct = parseFloat(grsRtgs2TaxInput.value) || 0;
  const finalRtgs2 = Math.round(finalRtgs1 * (1 - taxPct / 100));

  grsMcxFinal.textContent = '₹ ' + finalMcx.toLocaleString('en-IN');
  grsCashFinal.textContent = '₹ ' + finalCash.toLocaleString('en-IN');
  grsRtgs1Final.textContent = '₹ ' + finalRtgs1.toLocaleString('en-IN');
  grsRtgs2Final.textContent = '₹ ' + finalRtgs2.toLocaleString('en-IN');
}
document.querySelectorAll('.grs-sign-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    btn.closest('.grs-sign-toggle').querySelectorAll('.grs-sign-btn').forEach((b) => b.classList.toggle('active', b === btn));
    grsRecompute();
  });
});
[grsMcxChangeInput, grsCashChangeInput, grsRtgs1ChangeInput, grsRtgs2TaxInput].forEach((input) => {
  input.addEventListener('input', grsRecompute);
});

function renderGoldRateSettings() {
  const sources = rateSources || [];
  const primary = sources.find((s) => selectedRateSources.has(s.source)) || sources[0];
  grsMcxBase = (primary && mcxSell(primary)) || 0;
  grsMcxCurrent.textContent = '₹ ' + grsMcxBase.toLocaleString('en-IN');
  grsMcxChangeInput.value = '';
  grsSetSign('mcx', false);

  const cashBadla = primary && !Number.isNaN(Number(primary.diff1)) ? Number(primary.diff1) : 0;
  grsCashSub.textContent = primary ? `Includes ${primary.name} bhaw ${grsFmtSigned(cashBadla)}` : 'Includes bhaw';
  grsCashChangeInput.value = Math.abs(cashBadla) || '';
  grsSetSign('cash', cashBadla < 0);

  const rtgsBadla = primary && !Number.isNaN(Number(primary.diff2)) ? Number(primary.diff2) : 0;
  const rtgsSubText = primary ? `Includes ${primary.name} bhaw ${grsFmtSigned(rtgsBadla)}` : 'Includes bhaw';
  grsRtgs1Sub.textContent = rtgsSubText;
  grsRtgs1ChangeInput.value = Math.abs(rtgsBadla) || '';
  grsSetSign('rtgs1', rtgsBadla < 0);

  grsRtgs2Sub.textContent = rtgsSubText;
  grsRtgs2TaxInput.value = '';

  grsRecompute();
}

// Gold Karat Settings: purity % locked until its own pencil is tapped; eye toggles dashboard visibility
document.querySelectorAll('#gksCard .gks-row').forEach((row) => {
  const input = row.querySelector('.gks-purity input');
  const editBtn = row.querySelector('.gks-edit-btn');
  const eyeBtn = row.querySelector('.gks-eye-btn');

  editBtn.addEventListener('click', () => {
    const nowEditing = editBtn.classList.toggle('editing');
    input.readOnly = !nowEditing;
    editBtn.setAttribute('aria-label', nowEditing ? 'Save purity' : 'Edit purity');
    if (nowEditing) { input.focus(); input.select(); }
  });

  eyeBtn.addEventListener('click', () => {
    const showing = eyeBtn.classList.toggle('showing');
    eyeBtn.setAttribute('aria-label', showing ? 'Hide on dashboard' : 'Show on dashboard');
  });
});

// -- Masters -> Sales Invoice --
document.getElementById('mstSalesInvoiceRow').addEventListener('click', () => {
  goForward(screenMasterRates, screenSalesInvoice);
});
document.getElementById('salesInvoiceBackBtn').addEventListener('click', () => {
  goBackward(screenSalesInvoice, screenMasterRates);
});

const sinvCards = [...document.querySelectorAll('.sinv-card')];
let appliedSalesInvoiceFormat = '1';

function renderSalesInvoiceState() {
  sinvCards.forEach((card) => {
    const isApplied = card.dataset.format === appliedSalesInvoiceFormat;
    card.classList.toggle('applied', isApplied);
    const applyBtn = card.querySelector('.sinv-apply-btn');
    applyBtn.textContent = isApplied ? 'Applied' : 'Apply';
    applyBtn.disabled = isApplied;
  });
}

sinvCards.forEach((card) => {
  const head = card.querySelector('.sinv-head');
  const collapse = card.querySelector('.reveal-collapse');
  const applyBtn = card.querySelector('.sinv-apply-btn');

  head.addEventListener('click', () => {
    const opening = !collapse.classList.contains('open');
    sinvCards.forEach((c) => c.querySelector('.reveal-collapse').classList.remove('open'));
    if (opening) collapse.classList.add('open');
  });

  applyBtn.addEventListener('click', () => {
    if (applyBtn.disabled) return;
    appliedSalesInvoiceFormat = card.dataset.format;
    renderSalesInvoiceState();
    collapse.classList.remove('open');
  });
});

renderSalesInvoiceState();

// -- Employee Manager (list -> add -> auto-generated credentials, plus detail edit shortcuts) --
let empMode = 'add'; // 'add' | 'edit' — edit mode always returns straight to the Detail screen
let permReturnScreen = screenEmpList; // Permissions screen returns wherever it was opened from
let pendingEmp = null;

document.getElementById('setMenuEmployees').addEventListener('click', () => {
  goForward(screenSettingsGroup, screenEmpList);
});
document.getElementById('empListBackBtn').addEventListener('click', () => {
  goBackward(screenEmpList, screenSettingsGroup);
});

function empInitials(name) {
  return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
}
function wireEmpCard(card) {
  card.addEventListener('click', () => goForward(screenEmpList, screenEmpDetail));
  card.querySelector('.emp-card-perm-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    permReturnScreen = screenEmpList;
    goForward(screenEmpList, screenEmpPermissions);
  });
}
document.querySelectorAll('.emp-card').forEach(wireEmpCard);

document.getElementById('empAddFab').addEventListener('click', () => {
  empMode = 'add';
  document.getElementById('empAddTitle').textContent = 'Add New Employee';
  document.getElementById('empName').value = '';
  document.getElementById('empPhone').value = '';
  document.getElementById('empEmail').value = '';
  document.getElementById('empDesignation').value = '';
  goForward(screenEmpList, screenEmpAdd);
});
document.getElementById('empAddBackBtn').addEventListener('click', () => {
  goBackward(screenEmpAdd, empMode === 'edit' ? screenEmpDetail : screenEmpList);
});
document.getElementById('empAddContinueBtn').addEventListener('click', () => {
  if (empMode === 'edit') {
    goBackward(screenEmpAdd, screenEmpDetail);
    return;
  }
  const name = document.getElementById('empName').value.trim() || 'New Employee';
  const designation = document.getElementById('empDesignation').value.trim() || 'Employee';
  const phoneDigits = document.getElementById('empPhone').value.replace(/\D/g, '');
  pendingEmp = { name, designation };
  document.getElementById('empCredPhone').textContent = phoneDigits ? '+91 ' + phoneDigits : '—';
  clearMpinDigits('empCredMpinNewDigits');
  clearMpinDigits('empCredMpinConfirmDigits');
  document.querySelectorAll('#screenEmpCredentials .field').forEach((f) => f.classList.remove('invalid'));
  goForward(screenEmpAdd, screenEmpCredentials);
});

document.getElementById('empCredBackBtn').addEventListener('click', () => {
  goBackward(screenEmpCredentials, screenEmpAdd);
});
wireMpinDigits('empCredMpinNewDigits');
wireMpinDigits('empCredMpinConfirmDigits');
wireMpinEyeToggle('toggleEmpCredMpinNew', 'empCredMpinNewDigits');
wireMpinEyeToggle('toggleEmpCredMpinConfirm', 'empCredMpinConfirmDigits');
document.querySelectorAll('#screenEmpCredentials .mpin-digit').forEach((input) => {
  input.addEventListener('input', () => input.closest('.field').classList.remove('invalid'));
});
function validEmpCredMpin() {
  const next = getMpinValue('empCredMpinNewDigits');
  if (next.length !== 4) { mpinFieldFail('empCredMpinNewDigits'); return null; }
  if (getMpinValue('empCredMpinConfirmDigits') !== next) { mpinFieldFail('empCredMpinConfirmDigits'); return null; }
  return next;
}
document.getElementById('empCredShareBtn').addEventListener('click', () => {
  const mpin = validEmpCredMpin();
  if (!mpin) return;
  const phone = document.getElementById('empCredPhone').textContent;
  openShareSheet('Your MRPscan login — Phone: ' + phone + ', MPIN: ' + mpin + '. Sign in with your phone number, OTP and this MPIN.');
});
document.getElementById('empCredContinueBtn').addEventListener('click', () => {
  if (!validEmpCredMpin()) return;
  if (pendingEmp) {
    const card = document.createElement('div');
    card.className = 'emp-card';
    card.innerHTML = `
      <div class="emp-avatar">${empInitials(pendingEmp.name)}</div>
      <div class="emp-card-info"><span class="emp-card-name">${pendingEmp.name}</span><span class="emp-card-desig">${pendingEmp.designation}</span></div>
      <button type="button" class="emp-card-perm-btn">Set Permission</button>
    `;
    document.getElementById('empCards').appendChild(card);
    wireEmpCard(card);
    pendingEmp = null;
    showEmpCreated();
  }
  goBackward(screenEmpCredentials, screenEmpList);
});

// "Employee created" popup: stays 5 seconds (tap to close early)
let empCreatedTimer = null;
function hideEmpCreated() {
  clearTimeout(empCreatedTimer);
  document.getElementById('empCreatedToast').classList.remove('show');
  accountPopupBackdrop.classList.remove('show');
}
function showEmpCreated() {
  clearTimeout(empCreatedTimer);
  document.getElementById('empCreatedToast').classList.add('show');
  accountPopupBackdrop.classList.add('show');
  empCreatedTimer = setTimeout(hideEmpCreated, 5000);
}
document.getElementById('empCreatedToast').addEventListener('click', hideEmpCreated);

document.getElementById('empPermBackBtn').addEventListener('click', () => {
  goBackward(screenEmpPermissions, permReturnScreen);
});
document.getElementById('empPermContinueBtn').addEventListener('click', () => {
  goBackward(screenEmpPermissions, permReturnScreen);
});

// -- Permissions dropdowns (multi-select checkbox groups + single-select radio group) --
function wirePermDropdown(key) {
  const head = document.querySelector(`[data-dropdown="${key}"]`);
  const body = document.getElementById(key + 'Body');
  head.addEventListener('click', () => {
    const isOpen = body.classList.toggle('show');
    head.classList.toggle('open', isOpen);
  });
}
['permGoldMatrix', 'permRateEdit', 'permRateOpt', 'permHistory'].forEach(wirePermDropdown);

function resetEmpMpinScreen() {
  clearMpinDigits('empMpinNewDigits');
  clearMpinDigits('empMpinConfirmDigits');
  document.querySelectorAll('#screenEmpMpin .field').forEach((f) => f.classList.remove('invalid'));
}
document.getElementById('empMpinBackBtn').addEventListener('click', () => {
  goBackward(screenEmpMpin, screenEmpDetail);
});
wireMpinDigits('empMpinNewDigits');
wireMpinDigits('empMpinConfirmDigits');
wireMpinEyeToggle('toggleEmpMpinNew', 'empMpinNewDigits');
wireMpinEyeToggle('toggleEmpMpinConfirm', 'empMpinConfirmDigits');
document.querySelectorAll('#screenEmpMpin .mpin-digit').forEach((input) => {
  input.addEventListener('input', () => input.closest('.field').classList.remove('invalid'));
});
document.getElementById('empMpinSubmitBtn').addEventListener('click', () => {
  const next = getMpinValue('empMpinNewDigits');
  if (next.length !== 4) { mpinFieldFail('empMpinNewDigits'); return; }
  if (getMpinValue('empMpinConfirmDigits') !== next) { mpinFieldFail('empMpinConfirmDigits'); return; }
  document.getElementById('empDetailMpin').textContent = next;
  goBackward(screenEmpMpin, screenEmpDetail);
});

// -- Employee -> Credits Used (dummy log: 1 tag scan = 1 credit) --
const screenEmpCredits = document.getElementById('screenEmpCredits');
NAV_VISIBLE_SCREENS.push(screenEmpCredits);
function renderEmpCredits() {
  const now = Date.now(), M = 60000, H = 3600000, D = 86400000;
  const days = [
    ['Today', [[0, 'TAG-10432', '22K Gold Necklace', 20 * M], [1, 'PK-1042', 'Diamond Ring', 2 * H], [2, 'TAG-30145', '22K Gold Chain', 3 * H], [3, 'TAG-50002', '24K Gold Coin', 5 * H]]],
    ['Yesterday', [[0, 'TAG-20871', '18K Gold Bangle', D + H], [1, 'TAG-40519', '20K Gold Earrings', D + 4 * H], [2, 'TAG-10432', '22K Gold Necklace', D + 6 * H]]],
    [new Date(now - 3 * D).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), [[0, 'TAG-30145', '22K Gold Chain', 3 * D + 2 * H], [1, 'PK-1042', 'Diamond Ring', 3 * D + 5 * H]]],
  ];
  document.getElementById('ecrList').innerHTML = days.map(([label, rows]) =>
    `<div class="ecr-day"><span>${label}</span><b>${rows.length} credits</b></div><div class="hc-card">` +
    rows.map(([, code, name, ago]) => {
      const time = new Date(now - ago).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
      return `<div class="hc-entry"><div class="hc-entry-main"><span class="hc-entry-title">Tag scan · ${escHtml(name)}</span><span class="hc-entry-sub">${escHtml(code)} · ${time}</span></div><span class="hc-entry-price">− 1 credit</span></div>`;
    }).join('') + '</div>'
  ).join('');
}
document.getElementById('empCreditsBtn').addEventListener('click', () => {
  renderEmpCredits();
  screenEmpCredits.querySelector('.set-scroll').scrollTop = 0;
  goForward(screenEmpDetail, screenEmpCredits);
});
document.getElementById('empCreditsBackBtn').addEventListener('click', () => goBackward(screenEmpCredits, screenEmpDetail));

document.getElementById('empDetailBackBtn').addEventListener('click', () => {
  goBackward(screenEmpDetail, screenEmpList);
});
document.getElementById('empEditBtn').addEventListener('click', () => {
  empMode = 'edit';
  document.getElementById('empAddTitle').textContent = 'Edit Employee';
  goForward(screenEmpDetail, screenEmpAdd);
});
document.getElementById('empMpinEditBtn').addEventListener('click', () => {
  resetEmpMpinScreen();
  goForward(screenEmpDetail, screenEmpMpin);
});
document.getElementById('empPermEditBtn').addEventListener('click', () => {
  permReturnScreen = screenEmpDetail;
  goForward(screenEmpDetail, screenEmpPermissions);
});
document.getElementById('empDeleteBtn').addEventListener('click', () => {
  if (confirm('Are you sure you want to delete this employee? This will permanently remove their details.')) {
    goBackward(screenEmpDetail, screenEmpList);
  }
});
document.getElementById('empStatusToggle').addEventListener('change', function () {
  const title = document.getElementById('empStatusTitle');
  const sub = document.getElementById('empStatusSub');
  if (this.checked) {
    title.textContent = 'Active Account';
    sub.textContent = 'Employee can log in and use the app.';
  } else {
    title.textContent = 'Account Revoked';
    sub.textContent = 'Employee cannot log in until reactivated.';
  }
});

// -- Business Profile (from Settings screen's profile banner) --
document.getElementById('setProfileBanner').addEventListener('click', () => {
  goForward(screenSettings, screenBizProfile);
});
document.getElementById('bizProfileBackBtn').addEventListener('click', () => {
  goBackward(screenBizProfile, screenSettings);
});

// -- Profile edit: MPIN step-up auth, then Phone/GST edit with GST re-verify and/or phone OTP --
document.getElementById('profileEditBtn').addEventListener('click', () => {
  clearMpinDigits('profileVerifyMpinDigits');
  document.getElementById('profileVerifyMpinDigits').closest('.field').classList.remove('invalid');
  document.getElementById('profileVerifyErrorMsg').classList.remove('show');
  goForward(screenBizProfile, screenProfileVerify);
});
document.getElementById('profileVerifyBackBtn').addEventListener('click', () => {
  goBackward(screenProfileVerify, screenBizProfile);
});

wireMpinDigits('profileVerifyMpinDigits');
wireMpinEyeToggle('toggleProfileVerifyMpin', 'profileVerifyMpinDigits');
const profileVerifyErrorMsg = document.getElementById('profileVerifyErrorMsg');
const profileVerifyField = document.getElementById('profileVerifyMpinDigits').closest('.field');

document.querySelectorAll('#profileVerifyMpinDigits .mpin-digit').forEach((input) => {
  input.addEventListener('input', () => {
    profileVerifyField.classList.remove('invalid');
    profileVerifyErrorMsg.classList.remove('show');
  });
});

document.getElementById('profileVerifyForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const ok = getMpinValue('profileVerifyMpinDigits') === TEST_MPIN;
  if (!ok) {
    profileVerifyField.classList.add('invalid');
    profileVerifyErrorMsg.classList.add('show');
    const wrap = profileVerifyField.querySelector('.mpin-row');
    wrap.classList.remove('shake');
    void wrap.offsetWidth;
    wrap.classList.add('shake');
    return;
  }
  profileVerifyField.classList.remove('invalid');
  profileVerifyErrorMsg.classList.remove('show');
  openEditProfileScreen();
});

const editProfilePhone = document.getElementById('editProfilePhone');
const editProfileGst = document.getElementById('editProfileGst');
const editPhoneSubmitBtn = document.getElementById('editPhoneSubmitBtn');
const editGstSubmitBtn = document.getElementById('editGstSubmitBtn');
const editProfileGstCollapse = document.getElementById('editProfileGstCollapse');
const editProfileGstBizName = document.getElementById('editProfileGstBizName');
const editProfileGstAddress = document.getElementById('editProfileGstAddress');
const editProfileOtpCollapse = document.getElementById('editProfileOtpCollapse');
const epTiles = [...document.querySelectorAll('.ep-tile')];

function collapseOf(tile) { return tile.querySelector(':scope > .reveal-collapse'); }

function resetEditProfileTiles() {
  epTiles.forEach((tile) => {
    tile.classList.remove('open');
    collapseOf(tile).classList.remove('open');
    tile.querySelector('.ep-head').setAttribute('aria-expanded', 'false');
  });
  [editProfilePhone, editProfileGst].forEach((input) => {
    input.value = '';
    input.closest('.field').classList.remove('invalid');
  });
  editProfileOtp.reset();
  editProfileGstCollapse.classList.remove('open');
  editPhoneSubmitBtn.disabled = false;
  editPhoneSubmitBtn.textContent = 'Submit';
  editGstSubmitBtn.disabled = false;
  editGstSubmitBtn.textContent = 'Submit';
}

epTiles.forEach((tile) => {
  tile.querySelector('.ep-head').addEventListener('click', () => {
    const opening = !tile.classList.contains('open');
    epTiles.forEach((t) => {
      const open = t === tile && opening;
      t.classList.toggle('open', open);
      collapseOf(t).classList.toggle('open', open);
      t.querySelector('.ep-head').setAttribute('aria-expanded', String(open));
    });
  });
});

function openEditProfileScreen() {
  resetEditProfileTiles();
  goForward(screenProfileVerify, screenEditProfile);
}

document.getElementById('editProfileBackBtn').addEventListener('click', () => {
  goBackward(screenEditProfile, screenBizProfile);
});

[editProfilePhone, editProfileGst].forEach((input) => {
  input.addEventListener('input', () => input.closest('.field').classList.remove('invalid'));
});

function showProfileUpdatedThenLeave() {
  document.getElementById('profileUpdatedToast').classList.add('show');
  document.getElementById('accountPopupBackdrop').classList.add('show');
  setTimeout(() => {
    document.getElementById('profileUpdatedToast').classList.remove('show');
    document.getElementById('accountPopupBackdrop').classList.remove('show');
    goBackward(screenEditProfile, screenBizProfile);
  }, 1500);
}

// Phone: Submit -> OTP layer opens between the field and Submit -> verified -> number updated
const editProfileOtp = createOtpController({
  collapseId: 'editProfileOtpCollapse',
  digitsContainerId: 'editProfileOtpDigits',
  timerTextId: 'editProfileOtpTimerText',
  timerValId: 'editProfileOtpTimerVal',
  resendLinkId: 'editProfileResendOtp',
  onComplete: () => {
    document.getElementById('bizProfilePhoneNo').textContent = editProfilePhone.value.trim();
    editPhoneSubmitBtn.textContent = 'Verified';
    showProfileUpdatedThenLeave();
  },
});

editPhoneSubmitBtn.addEventListener('click', () => {
  const digits = editProfilePhone.value.replace(/\D/g, '');
  const current = document.getElementById('bizProfilePhoneNo').textContent.replace(/\D/g, '');
  const ok = digits.length >= 10 && digits !== current;
  setInvalid(editProfilePhone.closest('.field'), !ok);
  if (!ok) { shakeField(editProfilePhone.closest('.field')); return; }

  editPhoneSubmitBtn.disabled = true;
  editPhoneSubmitBtn.textContent = 'Sending OTP…';
  editProfileOtp.send();
  setTimeout(() => {
    editProfileOtp.digits[0].focus();
    editProfileOtpCollapse.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 380);
});

// GST: Submit -> GST verification layer opens between the field and Submit -> details updated
editGstSubmitBtn.addEventListener('click', () => {
  const value = editProfileGst.value.trim().toUpperCase();
  const ok = value.length === 15 && value !== document.getElementById('bizProfileGstNo').textContent.trim();
  setInvalid(editProfileGst.closest('.field'), !ok);
  if (!ok) { shakeField(editProfileGst.closest('.field')); return; }

  editProfileGst.value = value;
  editGstSubmitBtn.disabled = true;
  editGstSubmitBtn.textContent = 'Verifying…';
  editProfileGstBizName.textContent = '—';
  editProfileGstAddress.textContent = '—';
  editProfileGstCollapse.classList.add('open');
  setTimeout(() => editProfileGstCollapse.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
  setTimeout(() => {
    editProfileGstBizName.textContent = 'Gupta Jewellers Pvt. Ltd.';
    editProfileGstAddress.textContent = 'MG Road, Jaipur, Rajasthan';
    editGstSubmitBtn.textContent = 'Verified';
    setTimeout(() => {
      document.getElementById('bizProfileGstNo').textContent = value;
      document.getElementById('bizProfileBannerGst').textContent = 'GSTIN ' + value;
      document.getElementById('bizProfileBizName').textContent = editProfileGstBizName.textContent;
      document.getElementById('bizProfileBannerName').textContent = editProfileGstBizName.textContent;
      document.getElementById('bizProfileAddress').textContent = editProfileGstAddress.textContent;
      showProfileUpdatedThenLeave();
    }, 1100);
  }, 1000);
});

// -- Wishlist (from Home's Wishlist button) --
document.getElementById('dashWishlistBtn').addEventListener('click', () => {
  goForward(currentScreen, screenWishlist);
});

// -- Notifications --
document.getElementById('dashNotifBtn').addEventListener('click', () => {
  goForward(currentScreen, screenNotifications);
  document.getElementById('dashBellDot').classList.remove('show');
  document.querySelectorAll('.notif-card.notif-unread').forEach((c) => c.classList.remove('notif-unread'));
});
document.getElementById('notifBackBtn').addEventListener('click', () => {
  goBackward(screenNotifications, screenHome);
});
document.getElementById('wishlistCloseBtn').addEventListener('click', () => {
  goBackward(screenWishlist, screenHome);
});

// -- Subscription (from Home's trial tile) --
function openSubscription() {
  goForward(currentScreen, screenSubscription);
}
document.getElementById('dashTrialTile').addEventListener('click', openSubscription);
document.getElementById('dashPurchaseBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  openSubscription();
});
document.getElementById('subBackBtn').addEventListener('click', () => {
  goBackward(screenSubscription, screenHome);
});
document.getElementById('subPurchaseBtn').addEventListener('click', function () {
  const original = this.textContent;
  this.textContent = 'Redirecting to Razorpay…';
  this.disabled = true;
  setTimeout(() => {
    window.open('https://razorpay.com', '_blank');
    this.textContent = original;
    this.disabled = false;
  }, 700);
});

// -- Recharge Credits (Subscription screen) --
const rechargeHead = document.getElementById('rechargeHead');
const rechargeCollapse = document.getElementById('rechargeCollapse');
const rechargeAmountInput = document.getElementById('rechargeAmountInput');
const rechargePurchaseBtn = document.getElementById('rechargePurchaseBtn');

rechargeHead.addEventListener('click', () => {
  const opening = !rechargeHead.classList.contains('open');
  rechargeHead.classList.toggle('open', opening);
  rechargeCollapse.classList.toggle('open', opening);
});

function updateRechargePurchaseState() {
  const value = parseInt(rechargeAmountInput.value, 10) || 0;
  rechargePurchaseBtn.disabled = value < 50;
}
rechargeAmountInput.addEventListener('input', updateRechargePurchaseState);

document.querySelectorAll('.recharge-quick-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const add = parseInt(btn.dataset.amount, 10);
    const current = parseInt(rechargeAmountInput.value, 10) || 0;
    rechargeAmountInput.value = current + add;
    updateRechargePurchaseState();
  });
});

rechargePurchaseBtn.addEventListener('click', function () {
  if (this.disabled) return;
  const original = this.textContent;
  this.textContent = 'Redirecting to Razorpay…';
  this.disabled = true;
  setTimeout(() => {
    window.open('https://razorpay.com', '_blank');
    this.textContent = original;
    updateRechargePurchaseState();
  }, 700);
});

// ============================================================================
// History & Cart — dummy data shared by Scanner result, Wishlist, Cart and the
// "History & Cart" card in Settings. Persisted in localStorage (design phase).
// ============================================================================
const HC_KEY = 'mrpscanHistoryCart_v2';
const screenCart = document.getElementById('screenCart');
const screenHistoryCart = document.getElementById('screenHistoryCart');
NAV_VISIBLE_SCREENS.push(screenCart, screenHistoryCart);

function fmtINR(n) { return Math.round(n).toLocaleString('en-IN'); }
function numFrom(s) {
  const m = String(s == null ? '' : s).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
}

const LAB_CODES = { 'LB-01': 350, 'LB-02': 380, 'LB-03': 415, 'LB-04': 450, 'LB-05': 600, 'LB-06': 200 };
function labCodeFor(rate) {
  const hit = Object.entries(LAB_CODES).find(([, r]) => r === rate);
  return hit ? hit[0] : 'LB-03';
}

function mkTag(id, name, o) {
  const goldAmt = o.goldAmt != null ? o.goldAmt : Math.round(o.pureWt * o.rate);
  const labBase = o.labWt === 'Net Wt' ? o.net : o.gross;
  const labAmt = o.labAmt != null ? o.labAmt : Math.round(o.labRate * labBase);
  const wsBase = o.wsWt === 'Net Wt' ? o.net : o.gross;
  const wsAmt = Math.round(o.wsPct * wsBase * o.rate / 100);
  const dAmt = o.d ? o.d.amt : 0;
  return {
    id, name, mrp: goldAmt + dAmt + labAmt + wsAmt, editedTs: 0,
    f: {
      revGross: o.gross.toFixed(3) + ' g', revNet: o.net.toFixed(3) + ' g', revKarat: o.karat, revPurity: o.purity,
      revPureWt: o.pureWt.toFixed(3) + ' g', goldRateType: o.rateType,
      currentGoldRateInput: '₹ ' + fmtINR(o.rate) + ' /g', revGoldAmt: '₹ ' + fmtINR(goldAmt),
      revDWt: o.d ? o.d.wt : '', revDRate: o.d ? o.d.rate : '', revDPacket: o.d ? o.d.packet : '', revDAmt: o.d ? '₹ ' + fmtINR(o.d.amt) : '',
      revLabCode: labCodeFor(o.labRate), revLabRate: String(o.labRate), revLabWt: o.labWt, revLabAmt: '₹ ' + fmtINR(labAmt),
      wastageCodeSelect: o.wsCode, wsWeightUsed: o.wsWt, revWsPct: o.wsPct.toFixed(1) + '%', revWsAmt: '₹ ' + fmtINR(wsAmt),
    },
  };
}

const SAMPLE_TAGS = [
  mkTag('TAG-10432', '22K Gold Necklace', { gross: 18.5, net: 16.9, karat: '22k', purity: '91.6%', pureWt: 15.48, rateType: 'RTGS', rate: 3790, goldAmt: 58685, d: { wt: '1.20 ct', rate: '₹ 9,500', packet: 'DP-1180', amt: 11400 }, labRate: 415, labWt: 'Gross Wt', labAmt: 7000, wsCode: 'WS-08', wsPct: 8, wsWt: 'Gross Wt' }),
  mkTag('PK-1042', 'Diamond Ring', { gross: 6.2, net: 5.4, karat: '18k', purity: '75.0%', pureWt: 4.05, rateType: 'RTGS', rate: 3790, d: { wt: '0.45 ct', rate: '₹ 24,000', packet: 'DP-2210', amt: 10800 }, labRate: 600, labWt: 'Net Wt', wsCode: 'WS-10', wsPct: 10, wsWt: 'Net Wt' }),
  mkTag('TAG-20871', '18K Gold Bangle', { gross: 11.2, net: 11.05, karat: '18k', purity: '75.0%', pureWt: 8.288, rateType: 'Cash', rate: 3745, labRate: 380, labWt: 'Gross Wt', wsCode: 'WS-05', wsPct: 5, wsWt: 'Gross Wt' }),
  mkTag('TAG-30145', '22K Gold Chain', { gross: 12.8, net: 12.8, karat: '22k', purity: '91.6%', pureWt: 11.725, rateType: 'RTGS', rate: 3790, labRate: 350, labWt: 'Gross Wt', wsCode: 'WS-08', wsPct: 8, wsWt: 'Net Wt' }),
  mkTag('TAG-40519', '20K Gold Earrings', { gross: 5.4, net: 5.2, karat: '20k', purity: '83.3%', pureWt: 4.332, rateType: 'Cash', rate: 3745, labRate: 450, labWt: 'Net Wt', wsCode: 'WS-12', wsPct: 12, wsWt: 'Gross Wt' }),
  mkTag('TAG-50002', '24K Gold Coin', { gross: 5.0, net: 5.0, karat: '24k', purity: '99.9%', pureWt: 4.995, rateType: 'RTGS', rate: 3790, labRate: 200, labWt: 'Gross Wt', wsCode: 'WS-05', wsPct: 5, wsWt: 'Net Wt' }),
];

let hc = null;
function hcSave() { try { localStorage.setItem(HC_KEY, JSON.stringify(hc)); } catch (e) { /* storage unavailable */ } }
function hcSumMrp(ids) { return ids.reduce((sum, id) => sum + (hc.tags[id] ? hc.tags[id].mrp : 0), 0); }
function hcSeed() {
  const now = Date.now(), M = 60000, H = 3600000, D = 86400000;
  const tags = {};
  SAMPLE_TAGS.forEach((t) => { tags[t.id] = JSON.parse(JSON.stringify(t)); });
  hc = {
    tags, nextSample: 3,
    scans: [
      { tagId: 'TAG-10432', ts: now - 25 * M }, { tagId: 'PK-1042', ts: now - 3 * H }, { tagId: 'TAG-20871', ts: now - D - 2 * H },
      { tagId: 'TAG-30145', ts: now - 2 * D - 5 * H }, { tagId: 'TAG-40519', ts: now - 3 * D }, { tagId: 'TAG-50002', ts: now - 5 * D - H },
      { tagId: 'TAG-10432', ts: now - 6 * D },
    ],
    wishlist: [{ tagId: 'TAG-10432', ts: now - 2 * H }, { tagId: 'PK-1042', ts: now - D }, { tagId: 'TAG-20871', ts: now - 3 * D }],
    wishHistory: [
      { tagId: 'TAG-10432', ts: now - 2 * H }, { tagId: 'PK-1042', ts: now - D }, { tagId: 'TAG-20871', ts: now - 3 * D },
      { tagId: 'TAG-30145', ts: now - 4 * D }, { tagId: 'TAG-40519', ts: now - 8 * D },
    ],
    checkouts: [],
  };
  hcSeedReports();
  [['CO-1', now - D - H, ['TAG-10432', 'PK-1042']], ['CO-2', now - 4 * D, ['TAG-20871', 'TAG-30145', 'TAG-40519']]].forEach(([id, ts, items]) => {
    hc.checkouts.push({ id, ts, items, total: hcSumMrp(items) });
  });
}
function hcSeedReports() {
  const now = Date.now(), H = 3600000, D = 86400000;
  hc.reports = [];
  [['TAG-10432', now - 3 * H], ['TAG-20871', now - D - 4 * H], ['TAG-40519', now - 3 * D]].forEach(([id, ts]) => {
    const tag = hc.tags[id];
    if (!tag) return;
    const b = breakdownFor(tag, 0);
    hc.reports.push({ id: 'RP-' + id, ts, title: tag.name, sub: tag.id, total: b.total, cards: mbCardHtml('MRP Breakdown', b, 'Final MRP', tag) });
  });
}
function hcLoad() {
  try {
    const raw = localStorage.getItem(HC_KEY);
    if (raw) { hc = JSON.parse(raw); return; }
  } catch (e) { /* fall through to seed */ }
  hcSeed();
  hcSave();
}

function fmtWhen(ts) {
  const d = new Date(ts), now = new Date();
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff <= 0) return 'Today, ' + time;
  if (diff === 1) return 'Yesterday, ' + time;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ', ' + time;
}
function fmtAgo(ts) {
  const mins = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (mins < 60) return mins + 'm ago';
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return hrs + 'h ago';
  const days = Math.round(hrs / 24);
  return days === 1 ? 'Yesterday' : days + ' days ago';
}

// ---- Scanner result: load / save a tag ----
const REV_FIELD_IDS = ['revGross', 'revNet', 'revKarat', 'revPurity', 'revPureWt', 'goldRateType', 'currentGoldRateInput', 'revGoldAmt',
  'revDWt', 'revDRate', 'revDPacket', 'revDAmt', 'revCsWt', 'revCsRate', 'revCsAmt', 'revLabCode', 'revLabRate', 'revLabWt', 'revLabAmt', 'wastageCodeSelect', 'wsWeightUsed', 'revWsPct', 'revWsAmt'];
let currentTagId = null;
let reviewReturnScreen = screenHome;
let hcLoading = false;

function wastagePctFromMaster(code) {
  for (const row of wstList.querySelectorAll('.itc-row')) {
    const inputs = row.querySelectorAll('input');
    if (inputs[0].value.trim() === code && inputs[1].value.trim() !== '') return numFrom(inputs[1].value);
  }
  return null;
}
function recomputeWastage() {
  if (document.getElementById('wsWeightUsed').value === 'Gold + DMD') return;
  const pct = numFrom(document.getElementById('revWsPct').value);
  const useNet = document.getElementById('wsWeightUsed').value === 'Net Wt';
  const weight = numFrom(document.getElementById(useNet ? 'revNet' : 'revGross').value);
  const rate = numFrom(document.getElementById('currentGoldRateInput').value);
  document.getElementById('revWsAmt').value = '₹ ' + fmtINR(pct * weight * rate / 100);
}

function recomputeLabour() {
  const rate = numFrom(document.getElementById('revLabRate').value);
  const useNet = document.getElementById('revLabWt').value === 'Net Wt';
  const weight = numFrom(document.getElementById(useNet ? 'revNet' : 'revGross').value);
  document.getElementById('revLabAmt').value = '₹ ' + fmtINR(rate * weight);
}

function updateWishBtn() {
  const btn = document.getElementById('revWishlistBtn');
  const inList = !!currentTagId && hc.wishlist.some((w) => w.tagId === currentTagId);
  btn.textContent = inList ? '✓ Added to Wishlist' : '♡ Add to Wishlist';
  btn.disabled = inList;
}

function loadTagIntoReview(tag, returnScreen) {
  hcLoading = true;
  currentTagId = tag.id;
  if (returnScreen) reviewReturnScreen = returnScreen;
  populateWastageCodeOptions(tag.f.wastageCodeSelect);
  REV_FIELD_IDS.forEach((id) => {
    if (id === 'wastageCodeSelect') return;
    const el = document.getElementById(id);
    if (!el) return;
    if (tag.f[id] !== undefined) el.value = tag.f[id];
    else if (id.startsWith('revCs')) el.value = '';
  });
  showTagBlocks(tag);
  document.getElementById('revItemName').textContent = tag.name;
  document.getElementById('revItemNumber').textContent = tag.id;
  document.getElementById('revDiscount').value = '';
  document.getElementById('revTaxPct').value = '3';
  setTaxOn(false);
  updateRevMrp();
  document.querySelectorAll('#screenScanReview .invalid').forEach((el) => el.classList.remove('invalid'));
  hcLoading = false;
  updateWishBtn();
}

function saveCurrentTag(markEdited) {
  if (!currentTagId || !hc.tags[currentTagId]) return;
  const tag = hc.tags[currentTagId];
  REV_FIELD_IDS.forEach((id) => { tag.f[id] = document.getElementById(id).value; });
  if (markEdited) tag.editedTs = Date.now();
  hcSave();
}

REV_FIELD_IDS.forEach((id) => {
  const el = document.getElementById(id);
  const handler = () => {
    if (hcLoading) return;
    const partial = !!(hc.tags[currentTagId] && hc.tags[currentTagId].partial);
    if (id === 'wastageCodeSelect' && !partial) {
      const pct = wastagePctFromMaster(el.value);
      if (pct !== null) document.getElementById('revWsPct').value = pct.toFixed(1) + '%';
    }
    if (id === 'revLabCode' && !partial) document.getElementById('revLabRate').value = String(LAB_CODES[el.value]);
    if (!partial && ['revLabCode', 'revLabRate', 'revLabWt', 'revGross', 'revNet'].includes(id)) recomputeLabour();
    if (!partial && ['wastageCodeSelect', 'revWsPct', 'wsWeightUsed', 'revGross', 'revNet', 'currentGoldRateInput'].includes(id)) recomputeWastage();
    saveCurrentTag(true);
    if (partial) sumPartialMrp();
    hcRenderLists();
  };
  el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', handler);
});

function openNewScan(fromScreen) {
  let base = demoTagId ? { id: demoTagId } : SAMPLE_TAGS[hc.nextSample % SAMPLE_TAGS.length];
  if (!demoTagId) hc.nextSample += 1;
  demoTagId = null;
  if (!hc.tags[base.id]) hc.tags[base.id] = JSON.parse(JSON.stringify(base));
  hc.scans.unshift({ tagId: base.id, ts: Date.now() });
  hcSave();
  loadTagIntoReview(hc.tags[base.id], screenHome);
  hcRenderAll();
  goForward(fromScreen, screenScanReview);
}
// ---- Incomplete tag: only what was read is shown; the rest is added by hand from "+ Add Data" ----
const BLOCK_FIELDS = {
  gold: ['revGross', 'revNet', 'revPurity', 'revPureWt', 'currentGoldRateInput', 'revGoldAmt'],
  diamond: ['revDWt', 'revDRate', 'revDPacket', 'revDAmt'],
  cs: ['revCsWt', 'revCsRate', 'revCsAmt'],
  labour: ['revLabRate', 'revLabAmt'],
  wastage: ['revWsPct', 'revWsAmt'],
};
const AMOUNT_IDS = ['revGoldAmt', 'revDAmt', 'revCsAmt', 'revLabAmt', 'revWsAmt'];
const addData = document.getElementById('addData');
const addDataHead = document.getElementById('addDataHead');
const addDataList = document.getElementById('addDataList');
const blockEl = (key) => document.querySelector(`#screenScanReview .metal-tile[data-block="${key}"]`);

function setAddDataOpen(open) {
  addDataList.hidden = !open;
  addDataHead.setAttribute('aria-expanded', String(open));
}
function showTagBlocks(tag) {
  addData.hidden = !tag.partial;
  setAddDataOpen(false);
  Object.keys(BLOCK_FIELDS).forEach((key) => {
    const el = blockEl(key);
    const added = !!tag.partial && (tag.added || []).includes(key);
    el.hidden = tag.partial ? !(added || (tag.read || []).includes(key)) : key === 'cs';
    let x = el.querySelector('.block-remove');
    if (added && !x) {
      x = document.createElement('button');
      x.type = 'button';
      x.className = 'block-remove';
      x.setAttribute('aria-label', 'Remove');
      x.textContent = '\u00d7';
      x.addEventListener('click', () => removeBlock(key));
      el.querySelector('.metal-tile-title').appendChild(x);
    } else if (!added && x) {
      x.remove();
    }
    addDataList.querySelector(`[data-add="${key}"]`).classList.toggle('done', !el.hidden);
  });
}
function sumPartialMrp() {
  const tag = hc.tags[currentTagId];
  tag.mrp = AMOUNT_IDS.reduce((sum, id) => sum + numFrom(tag.f[id] || ''), 0);
  hcSave();
  updateRevMrp();
}
function removeBlock(key) {
  const tag = hc.tags[currentTagId];
  tag.added = tag.added.filter((k) => k !== key);
  BLOCK_FIELDS[key].forEach((id) => { document.getElementById(id).value = ''; });
  saveCurrentTag(true);
  showTagBlocks(tag);
  sumPartialMrp();
  hcRenderLists();
}
addDataHead.addEventListener('click', () => setAddDataOpen(addDataList.hidden));
addDataList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-add]');
  if (!btn) return;
  const key = btn.dataset.add;
  const tag = hc.tags[currentTagId];
  if (blockEl(key).hidden) {
    tag.added = [...(tag.added || []), key];
    hcSave();
    showTagBlocks(tag);
  }
  setAddDataOpen(false);
  blockEl(key).scrollIntoView({ behavior: 'smooth', block: 'center' });
});

// Camera screen demo buttons: 1 = complete tag, 2 = incomplete tag (only gold is read)
let demoTagId = null;
function demoFullTag() {
  const base = SAMPLE_TAGS[0];
  if (!hc.tags[base.id]) hc.tags[base.id] = JSON.parse(JSON.stringify(base));
  return base.id;
}
function demoPartTag() {
  const t = mkTag('TAG-60011', '22K Gold Pendant', { gross: 8.4, net: 8.1, karat: '22k', purity: '91.6%', pureWt: 7.42, rateType: 'RTGS', rate: 3790, labRate: 350, labWt: 'Gross Wt', wsCode: 'WS-08', wsPct: 8, wsWt: 'Gross Wt' });
  ['revDWt', 'revDRate', 'revDPacket', 'revDAmt', 'revCsWt', 'revCsRate', 'revCsAmt', 'revLabRate', 'revLabAmt', 'revWsPct', 'revWsAmt'].forEach((id) => { t.f[id] = ''; });
  t.partial = true;
  t.read = ['gold'];
  t.added = [];
  t.mrp = numFrom(t.f.revGoldAmt);
  hc.tags[t.id] = t;
  return t.id;
}
document.getElementById('demoFullTag').addEventListener('click', () => { demoTagId = demoFullTag(); startProcessing(); });
document.getElementById('demoPartTag').addEventListener('click', () => { demoTagId = demoPartTag(); startProcessing(); });

function openSavedTag(tagId, fromScreen) {
  const tag = hc.tags[tagId];
  if (!tag) return;
  loadTagIntoReview(tag, fromScreen);
  goForward(fromScreen, screenScanReview);
}

document.getElementById('revWishlistBtn').addEventListener('click', () => {
  if (!currentTagId) return;
  saveCurrentTag(false);
  const now = Date.now();
  if (!hc.wishlist.some((w) => w.tagId === currentTagId)) hc.wishlist.unshift({ tagId: currentTagId, ts: now });
  hc.wishHistory = hc.wishHistory.filter((w) => w.tagId !== currentTagId);
  hc.wishHistory.unshift({ tagId: currentTagId, ts: now });
  hcSave();
  hcRenderAll();
});

// ---- Home wishlist (separate from Wishlist history): check-select, bin, add to cart ----
const wishlistList = document.getElementById('wishlistList');
const wishlistEmpty = document.getElementById('wishlistEmpty');
const wlActions = document.getElementById('wlActions');
const wlSelected = new Set();
const CHECK_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function updateWlActions() {
  wlActions.classList.toggle('has-sel', wlSelected.size >= 1);
  wlActions.classList.toggle('multi', wlSelected.size >= 1);
}
function renderWishlist() {
  const valid = new Set(hc.wishlist.map((w) => w.tagId));
  [...wlSelected].forEach((id) => { if (!valid.has(id)) wlSelected.delete(id); });
  wishlistList.innerHTML = hc.wishlist.map((w) => {
    const tag = hc.tags[w.tagId];
    if (!tag) return '';
    return `<div class="wl-card${wlSelected.has(w.tagId) ? ' selected' : ''}" data-id="${escHtml(w.tagId)}">
      <button type="button" class="wl-check" aria-label="Select">${CHECK_SVG}</button>
      <div class="wl-card-body"><span class="wl-card-title">${escHtml(tag.name)}</span><span class="wl-card-time">${fmtAgo(w.ts)}</span></div>
      <div class="wl-price-pill"><b>₹ ${fmtINR(tag.mrp)}</b></div>
    </div>`;
  }).join('');
  wishlistEmpty.classList.toggle('show', hc.wishlist.length === 0);
  updateWlActions();
}
wishlistList.addEventListener('click', (e) => {
  const card = e.target.closest('.wl-card');
  if (!card) return;
  const id = card.dataset.id;
  if (e.target.closest('.wl-check')) {
    if (wlSelected.has(id)) wlSelected.delete(id); else wlSelected.add(id);
    card.classList.toggle('selected', wlSelected.has(id));
    updateWlActions();
    return;
  }
  openWishView(id);
});
document.getElementById('wlBinBtn').addEventListener('click', () => {
  const n = wlSelected.size;
  if (!n) return;
  if (!confirm(n === 1 ? 'Remove this item from your wishlist?' : 'Remove ' + n + ' items from your wishlist?')) return;
  hc.wishlist = hc.wishlist.filter((w) => !wlSelected.has(w.tagId));
  wlSelected.clear();
  hcSave();
  hcRenderAll();
});
document.getElementById('wlCartBtn').addEventListener('click', () => {
  if (wlSelected.size < 1) return;
  const items = hc.wishlist.map((w) => w.tagId).filter((id) => wlSelected.has(id));
  const entry = { id: 'CO-' + Date.now(), ts: Date.now(), items, total: hcSumMrp(items) };
  hc.checkouts.unshift(entry);
  wlSelected.clear();
  hcSave();
  hcRenderAll();
  openCart(entry, screenWishlist);
});
document.getElementById('dashWishlistBtn').addEventListener('click', () => { wlSelected.clear(); renderWishlist(); });

// ---- Add to cart page ----
let currentCart = null;
let cartReturnScreen = screenWishlist;
const cartList = document.getElementById('cartList');
const CART_CHEV = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renderCart() {
  if (!currentCart) return;
  cartList.innerHTML = currentCart.items.map((id, i) => {
    const tag = hc.tags[id];
    if (!tag) return '';
    return `<div class="cart-row" data-id="${escHtml(id)}">
      <span class="cart-num">${i + 1}.</span>
      <div class="cart-name"><b>${escHtml(tag.name)}</b><small>${escHtml(tag.id)}</small></div>
      <span class="cart-mrp">₹ ${fmtINR(tag.mrp)}</span>
      <span class="cart-chev">${CART_CHEV}</span>
    </div>`;
  }).join('');
  document.getElementById('cartGrandTotal').textContent = '₹ ' + fmtINR(hcSumMrp(currentCart.items));
  document.getElementById('cartCardHead').textContent = 'Selected tags · ' + currentCart.items.length;
}
function openCart(entry, fromScreen) {
  currentCart = entry;
  cartReturnScreen = fromScreen;
  renderCart();
  goForward(fromScreen, screenCart);
}
cartList.addEventListener('click', (e) => {
  const row = e.target.closest('.cart-row');
  if (row) openSavedTag(row.dataset.id, screenCart);
});
document.getElementById('cartBackBtn').addEventListener('click', () => goBackward(screenCart, cartReturnScreen));
function startCartInvoice() {
  invoiceSource = 'cart';
  invoiceReturnScreen = screenCart;
  openInvoiceGen(screenCart);
}
document.getElementById('cartGenerateBtn').addEventListener('click', startCartInvoice);

// ---- Invoice rows built from the scanned tag(s) ----
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function wordsBelowThousand(n) {
  let out = '';
  if (n >= 100) { out += ONES[Math.floor(n / 100)] + ' Hundred '; n %= 100; }
  if (n >= 20) { out += TENS[Math.floor(n / 10)] + ' ' + ONES[n % 10] + ' '; } else if (n > 0) { out += ONES[n] + ' '; }
  return out;
}
function rupeesInWords(num) {
  let n = Math.round(num);
  if (n === 0) return 'Rupees Zero Only';
  const parts = [];
  [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']].forEach(([div, label]) => {
    if (n >= div) { parts.push(wordsBelowThousand(Math.floor(n / div)) + label + ' '); n %= div; }
  });
  if (n > 0) parts.push(wordsBelowThousand(n));
  return 'Rupees ' + parts.join('').trim().replace(/\s+/g, ' ') + ' Only';
}
function invoiceLinesForTag(tag) {
  const f = tag.f;
  const net = numFrom(f.revNet);
  const goldAmt = numFrom(f.revGoldAmt);
  const lines = [];
  if (goldAmt || !tag.partial) lines.push({ d: tag.name + ' — Gold', qty: f.revNet, price: net ? goldAmt / net : 0, amt: goldAmt });
  if (numFrom(f.revDAmt)) lines.push({ d: tag.name + ' — Diamond', qty: f.revDWt, price: numFrom(f.revDRate), amt: numFrom(f.revDAmt) });
  if (numFrom(f.revCsAmt)) lines.push({ d: tag.name + ' — Color Stone', qty: f.revCsWt, price: numFrom(f.revCsRate), amt: numFrom(f.revCsAmt) });
  if (numFrom(f.revLabAmt) || !tag.partial) lines.push({ d: tag.name + ' — Labour Charge', qty: '—', price: null, amt: numFrom(f.revLabAmt) });
  const pct = numFrom(f.revWsPct);
  const wsWeight = numFrom(f.wsWeightUsed === 'Net Wt' ? f.revNet : f.revGross);
  if (numFrom(f.revWsAmt) || !tag.partial) lines.push({ d: tag.name + ' — Wastage (' + pct.toFixed(1) + '%)', qty: (pct * wsWeight / 100).toFixed(3) + ' g', price: numFrom(f.currentGoldRateInput), amt: numFrom(f.revWsAmt) });
  return lines;
}
function buildInvoiceFromTags(ids) {
  let n = 0, total = 0;
  const rows = [];
  ids.forEach((id) => {
    const tag = hc.tags[id];
    if (!tag) return;
    invoiceLinesForTag(tag).forEach((l) => {
      n += 1;
      total += l.amt;
      const price = l.price ? l.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';
      rows.push(`<tr><td>${n}.</td><td>${escHtml(l.d)}</td><td>71131913</td><td>${escHtml(l.qty)}</td><td>${price}</td><td>${fmtINR(l.amt)}</td></tr>`);
    });
  });
  document.querySelector('#screenInvoicePreview .inv-table tbody').innerHTML = rows.join('');
  const totalRows = document.querySelectorAll('#screenInvoicePreview .inv-totals-row b');
  totalRows[0].textContent = '₹ ' + fmtINR(total);
  document.getElementById('invGrandTotal').textContent = '₹ ' + fmtINR(total);
  document.querySelector('#screenInvoicePreview .inv-words').textContent = rupeesInWords(total);
}
function buildInvoice() {
  if (invoiceSource === 'cart' && currentCart) { buildInvoiceFromTags(currentCart.items); return; }
  saveCurrentTag(false);
  if (currentTagId) buildInvoiceFromTags([currentTagId]);
}

// ---- Settings -> History & Cart ----
function hcEntryHtml(attrs, title, sub, price) {
  return `<div class="hc-entry" ${attrs}><div class="hc-entry-main"><span class="hc-entry-title">${title}</span><span class="hc-entry-sub">${sub}</span></div><span class="hc-entry-price">${price}</span></div>`;
}
function hcRenderLists() {
  const empty = '<div class="hc-empty">Nothing here yet.</div>';
  document.getElementById('hcScansList').innerHTML = hc.scans.slice(0, 30).map((s) => {
    const tag = hc.tags[s.tagId];
    return tag ? hcEntryHtml(`data-kind="tag" data-id="${escHtml(tag.id)}"`, escHtml(tag.name), escHtml(tag.id) + ' · ' + fmtWhen(s.ts), '₹ ' + fmtINR(tag.mrp)) : '';
  }).join('') || empty;
  document.getElementById('hcWishList').innerHTML = hc.wishHistory.slice(0, 30).map((w) => {
    const tag = hc.tags[w.tagId];
    if (!tag) return '';
    const chip = tag.editedTs ? '<span class="hc-chip">Edited</span>' : '';
    return hcEntryHtml(`data-kind="tag" data-id="${escHtml(tag.id)}"`, escHtml(tag.name) + chip, 'Added ' + fmtWhen(w.ts), '₹ ' + fmtINR(tag.mrp));
  }).join('') || empty;
  document.getElementById('hcCheckoutList').innerHTML = hc.checkouts.slice(0, 30).map((c) => {
    const n = c.items.length;
    return hcEntryHtml(`data-kind="cart" data-id="${escHtml(c.id)}"`, 'Cart · ' + n + (n === 1 ? ' item' : ' items'), fmtWhen(c.ts), '₹ ' + fmtINR(hcSumMrp(c.items)));
  }).join('') || empty;
  hcRenderReports();
  if (typeof hlRefresh === 'function') hlRefresh();
}
function hcRenderReports() {
  document.getElementById('hcReportsList').innerHTML = (hc.reports || []).slice(0, 30).map((r) =>
    hcEntryHtml(`data-kind="report" data-id="${escHtml(r.id)}"`, escHtml(r.title), (r.sub ? escHtml(r.sub) + ' · ' : '') + fmtWhen(r.ts), '₹ ' + fmtINR(r.total))
  ).join('') || '<div class="hc-empty">Nothing here yet.</div>';
}
function hcRenderAll() {
  renderWishlist();
  hcRenderLists();
  updateWishBtn();
}
// Each History tile opens its list on a separate page (no dropdowns)
const screenHistList = document.getElementById('screenHistList');
NAV_VISIBLE_SCREENS.push(screenHistList);
let histListSrc = null;
function hlRefresh() {
  if (histListSrc) document.getElementById('hlList').innerHTML = document.getElementById(histListSrc).innerHTML;
}
document.querySelectorAll('#hcCard .hc-head').forEach((head) => {
  head.addEventListener('click', () => {
    histListSrc = head.nextElementSibling.querySelector('.hc-list').id;
    document.getElementById('hlTitle').textContent = head.dataset.title;
    hlRefresh();
    screenHistList.querySelector('.set-scroll').scrollTop = 0;
    goForward(screenHistoryCart, screenHistList);
  });
});
document.getElementById('hlBackBtn').addEventListener('click', () => goBackward(screenHistList, screenHistoryCart));
function openHistEntry(entry, from) {
  if (entry.dataset.kind === 'report') {
    openReport(entry.dataset.id, from);
  } else if (entry.dataset.kind === 'cart') {
    const c = hc.checkouts.find((x) => x.id === entry.dataset.id);
    if (c) openCart(c, from);
  } else {
    openSavedTag(entry.dataset.id, from);
  }
}
document.getElementById('hlList').addEventListener('click', (e) => {
  const entry = e.target.closest('.hc-entry');
  if (entry) openHistEntry(entry, screenHistList);
});

// Search across all four histories (case-insensitive); each hit shows its category and date
const hcSearch = document.getElementById('hcSearch');
const hcSearchResults = document.getElementById('hcSearchResults');
function hcSearchRows() {
  const tagName = (id) => (hc.tags[id] ? hc.tags[id].name + ' ' + id : '');
  const row = (cat, kind, id, title, extra, ts) => ({ cat, kind, id, title, text: (title + ' ' + extra).toLowerCase(), ts });
  const fromTags = (list, cat) => list.filter((x) => hc.tags[x.tagId]).map((x) => row(cat, 'tag', x.tagId, hc.tags[x.tagId].name, x.tagId, x.ts));
  return [
    ...fromTags(hc.scans, 'Tag history'),
    ...fromTags(hc.wishHistory, 'Wishlist history'),
    ...(hc.reports || []).map((r) => row('Estimates', 'report', r.id, r.title, r.sub || '', r.ts)),
    ...hc.checkouts.map((c) => row('Cart History', 'cart', c.id, 'Cart · ' + c.items.length + (c.items.length === 1 ? ' item' : ' items'), c.items.map(tagName).join(' '), c.ts)),
  ];
}
function hcRunSearch() {
  const q = hcSearch.value.trim().toLowerCase();
  document.getElementById('hcCard').hidden = !!q;
  hcSearchResults.hidden = !q;
  if (!q) { hcSearchResults.innerHTML = ''; return; }
  hcSearchResults.innerHTML = hcSearchRows().filter((r) => r.text.includes(q)).sort((a, b) => b.ts - a.ts).map((r) =>
    `<div class="hc-entry" data-kind="${r.kind}" data-id="${escHtml(r.id)}"><div class="hc-entry-main"><span class="hc-entry-title">${escHtml(r.title)} <em class="hs-cat">(${r.cat})</em></span><span class="hc-entry-sub">${fmtWhen(r.ts)}</span></div></div>`
  ).join('') || '<div class="hc-empty">No results found.</div>';
}
hcSearch.addEventListener('input', hcRunSearch);
hcSearchResults.addEventListener('click', (e) => {
  const entry = e.target.closest('.hc-entry');
  if (entry) openHistEntry(entry, screenHistoryCart);
});

document.getElementById('setMenuHistory').addEventListener('click', () => { hcSearch.value = ''; hcRunSearch(); goForward(screenSettings, screenHistoryCart); });
document.getElementById('hcBackBtn').addEventListener('click', () => goBackward(screenHistoryCart, screenSettings));

// ---- E-Invoice needs government set-up: same popup from the cart flow and the scanner-result flow ----
const eInvPopup = document.getElementById('eInvPopup');
eInvPopup.addEventListener('click', () => eInvPopup.classList.remove('show'));

// ---- Masters -> Wastage: dummy saved codes so the dropdown has real options ----
(function seedWastageMaster() {
  const first = wstList.querySelector('.itc-row');
  const firstInputs = first.querySelectorAll('input');
  if (firstInputs[0].value.trim() || wstList.querySelectorAll('.itc-row').length > 1) return;
  firstInputs[0].value = 'WS-05';
  firstInputs[1].value = '5';
  first.querySelector('.wst-toggle-btn').click();
  [['WS-08', '8'], ['WS-10', '10'], ['WS-12', '12']].forEach(([code, pct]) => createWstRow(code, pct, true));
}());

// ---- History -> Reports: read-only view of a saved Estimated Invoice ----
const screenReportView = document.getElementById('screenReportView');
let reportReturnScreen = screenHistList;
function openReport(id, from) {
  const r = hc.reports.find((x) => x.id === id);
  if (!r) return;
  document.getElementById('rvBody').innerHTML = r.cards;
  document.getElementById('rvSub').textContent = '(No tax) · ' + fmtWhen(r.ts);
  screenReportView.querySelector('.set-scroll').scrollTop = 0;
  reportReturnScreen = from || screenHistList;
  goForward(reportReturnScreen, screenReportView);
}
document.getElementById('rvBackBtn').addEventListener('click', () => goBackward(screenReportView, reportReturnScreen));

hcLoad();
if (!hc.reports) { hcSeedReports(); hcSave(); }
hcRenderAll();


// ============================================================================
// Invoice page tabs: GST Invoice (existing flow) | Estimated Invoice (MRP breakdown, no tax)
// ============================================================================
const screenWishView = document.getElementById('screenWishView');
NAV_VISIBLE_SCREENS.push(screenWishView);

function setInvoiceTab(tab) {
  document.querySelectorAll('.inv-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.getElementById('invPanelGst').hidden = tab !== 'gst';
  document.getElementById('invPanelEst').hidden = tab !== 'est';
  if (tab === 'est') renderEstimate();
}
document.querySelectorAll('.inv-tab').forEach((b) => b.addEventListener('click', () => setInvoiceTab(b.dataset.tab)));

// Customer GST: Apply -> mock backend lookup -> buyer details fill the form (and so the invoice)
const invGstInput = document.getElementById('invCustGst');
const invGstApplyBtn = document.getElementById('invGstApplyBtn');
function resetInvGstApply() {
  invGstApplyBtn.disabled = false;
  invGstApplyBtn.textContent = 'Apply';
  document.getElementById('invGstCollapse').classList.remove('open');
}
invGstInput.addEventListener('input', () => {
  invGstInput.value = invGstInput.value.toUpperCase();
  document.getElementById('invCustGstField').classList.remove('invalid');
  if (invGstApplyBtn.textContent !== 'Apply') resetInvGstApply();
});
invGstApplyBtn.addEventListener('click', () => {
  const gst = invGstInput.value.trim().toUpperCase();
  const field = document.getElementById('invCustGstField');
  if (gst.length !== 15) { field.classList.add('invalid'); invGstInput.focus(); return; }
  field.classList.remove('invalid');
  invGstApplyBtn.disabled = true;
  invGstApplyBtn.textContent = 'Applying…';
  setTimeout(() => {
    // mock API response
    const biz = 'Garg Jewellers Pvt. Ltd.';
    const addr = '11- Upper Bazar, Police Station, Modinagar, Ghaziabad, Uttar Pradesh 201204';
    document.getElementById('invGstBizName').textContent = biz;
    document.getElementById('invGstAddress').textContent = addr;
    document.getElementById('invCustName').value = biz;
    document.getElementById('invCustAddress').value = addr;
    document.getElementById('invCustPan').value = gst.slice(2, 12);
    invGstApplyBtn.textContent = 'Applied';
    document.getElementById('invGstCollapse').classList.add('open');
  }, 900);
});
function openInvoiceGen(fromScreen) {
  resetInvGstApply();
  setInvoiceTab('est');
  goForward(fromScreen, screenInvoiceGen);
}

// Breakdown lines come from the scanned tag's actual values; rows with nothing in them are skipped.
function breakdownFor(tag, otherCharges) {
  const f = tag.f;
  const rows = [];
  if (numFrom(f.revGoldAmt) || !tag.partial) rows.push({ label: 'Gold Amount', amt: numFrom(f.revGoldAmt) });
  if (numFrom(f.revDAmt)) rows.push({ label: 'Diamond Amount', amt: numFrom(f.revDAmt) });
  if (numFrom(f.revCsAmt)) rows.push({ label: 'Color Stone Amount', amt: numFrom(f.revCsAmt) });
  if (numFrom(f.revLabAmt) || !tag.partial) rows.push({ label: 'Labour Amount', amt: numFrom(f.revLabAmt) });
  if (numFrom(f.revWsAmt)) rows.push({ label: 'Wastage Amount', amt: numFrom(f.revWsAmt) });
  if (otherCharges) rows.push({ label: 'Other Charges', amt: otherCharges });
  return { rows, total: rows.reduce((sum, r) => sum + r.amt, 0) };
}
function mbCardHtml(title, b, finalLabel, tag) {
  const itemRows = tag
    ? `<div class="mb-item"><div class="mb-row"><span>Item Name</span><b>${escHtml(tag.name)}</b></div>` +
      `<div class="mb-row"><span>Item Code</span><b>${escHtml(tag.id)}</b></div></div>`
    : '';
  return `<div class="mb-card"><div class="mb-title">${escHtml(title)}</div>` + itemRows +
    b.rows.map((r) => `<div class="mb-row${r.amt < 0 ? ' mb-minus' : ''}"><span>${r.label}</span><b>${r.amt < 0 ? '− ' : ''}₹${fmtINR(Math.abs(r.amt))}</b></div>`).join('') +
    `<div class="mb-row mb-final"><span>${finalLabel}</span><b>₹${fmtINR(b.total)}</b></div></div>`;
}
function currentOtherCharges() {
  return [...document.querySelectorAll('#chargesTile .charge-row input')].reduce((sum, i) => sum + numFrom(i.value), 0);
}

let estimateText = '';
let estimateMeta = null;
function renderEstimate() {
  const box = document.getElementById('estCards');
  if (invoiceSource === 'cart' && currentCart) {
    let grand = 0, n = 0;
    const parts = currentCart.items.map((id) => {
      const tag = hc.tags[id];
      if (!tag) return '';
      const b = breakdownFor(tag, 0);
      grand += b.total;
      return mbCardHtml('Item ' + (++n), b, 'Item MRP', tag);
    });
    box.innerHTML = parts.join('') + `<div class="mb-card mb-grand"><div class="mb-row mb-final"><span>Grand Total</span><b>₹${fmtINR(grand)}</b></div></div>`;
    estimateMeta = { title: 'Cart · ' + n + (n === 1 ? ' item' : ' items'), sub: '', total: grand };
    estimateText = currentCart.items.map((id) => hc.tags[id] ? hc.tags[id].name + ' (' + id + '): ₹' + fmtINR(breakdownFor(hc.tags[id], 0).total) : '').join('\n') + '\nGrand Total: ₹' + fmtINR(grand);
    return;
  }
  if (invoiceReturnScreen === screenScanReview) saveCurrentTag(false);
  const tag = currentTagId && hc.tags[currentTagId];
  if (!tag) { box.innerHTML = ''; estimateText = ''; return; }
  const b = breakdownFor(tag, invoiceReturnScreen === screenScanReview ? currentOtherCharges() : 0);
  const disc = invoiceReturnScreen === screenScanReview ? currentDiscount() : 0;
  if (disc) { b.rows.push({ label: 'Discount', amt: -disc }); b.total -= disc; }
  box.innerHTML = mbCardHtml('MRP Breakdown', b, 'Final MRP', tag);
  estimateMeta = { title: tag.name, sub: tag.id, total: b.total };
  estimateText = 'MRP Breakdown\nItem Name: ' + tag.name + '\nItem Code: ' + tag.id + '\n' + b.rows.map((r) => r.label + ': ' + (r.amt < 0 ? '-' : '') + '₹' + fmtINR(Math.abs(r.amt))).join('\n') + '\nFinal MRP: ₹' + fmtINR(b.total);
}

let miniToastTimer = null;
function showMiniToast(text) {
  const t = document.getElementById('miniToast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(miniToastTimer);
  miniToastTimer = setTimeout(() => t.classList.remove('show'), 1600);
}
function shareWhatsApp(text) { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank'); }
function shareGmail(subject, text) { window.open('mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text), '_blank'); }

// Estimated Invoice share options (dummy, same behaviour as the invoice preview's)
document.getElementById('estShareBtn').addEventListener('click', () => shareWhatsApp(estimateText));
function printEstimate() {
  const area = document.getElementById('printArea');
  area.innerHTML = '<div class="pa-head"><b>Estimated Invoice</b><span>(No tax)</span></div>' + document.getElementById('estCards').innerHTML;
  document.body.classList.add('print-est');
  saveReport();
  window.print();
}
function saveReport() {
  const cards = document.getElementById('estCards').innerHTML;
  if (!estimateMeta || !cards) return;
  if (hc.reports[0] && hc.reports[0].cards === cards) return; // same estimate saved twice in a row
  hc.reports.unshift({ id: 'RP-' + Date.now(), ts: Date.now(), title: estimateMeta.title, sub: estimateMeta.sub, total: estimateMeta.total, cards });
  hcSave();
  hcRenderLists();
}
window.addEventListener('afterprint', () => document.body.classList.remove('print-est'));
document.getElementById('estDownloadBtn').addEventListener('click', printEstimate);
document.getElementById('estWhatsapp').addEventListener('click', () => shareWhatsApp(estimateText));
document.getElementById('estDrive').addEventListener('click', () => { saveReport(); showMiniToast('Saved · added to Estimates'); });
document.getElementById('estDownload').addEventListener('click', printEstimate);
document.getElementById('estGmail').addEventListener('click', () => shareGmail('MRP Estimate', estimateText));
document.getElementById('estPrint').addEventListener('click', printEstimate);

// Invoice preview: the same icon row
function invoiceShareText() {
  return 'Invoice for ' + document.getElementById('invBilledName').textContent + '\nGrand Total: ' + document.getElementById('invGrandTotal').textContent + '\n— Pratham International (MRPscan)';
}
document.getElementById('invWhatsapp').addEventListener('click', () => document.getElementById('invShareBtn').click());
document.getElementById('invDrive').addEventListener('click', () => showMiniToast('Saved to Google Drive (demo)'));
document.getElementById('invDownload').addEventListener('click', () => document.getElementById('invDownloadBtn').click());
document.getElementById('invGmail').addEventListener('click', () => shareGmail('Tax Invoice', invoiceShareText()));
document.getElementById('invPrint').addEventListener('click', () => { setInvZoom(1); window.print(); });

// ============================================================================
// Wishlist item -> read-only scanner result (like the real app's result screen)
// ============================================================================
let wvTagId = null;
const stripG = (v) => String(v || '').replace(/\s*g$/, '');
function wvRow(label, value, cls) { return `<div class="wv-row${cls ? ' ' + cls : ''}"><span>${label}</span><b>${value}</b></div>`; }
function renderWishView(tag) {
  const f = tag.f;
  const karat = String(f.revKarat || '').toUpperCase();
  let html = `<div class="wv-mrp"><span>MRP Rate Amount</span><b><small>₹</small> ${fmtINR(tag.mrp)}</b></div>
    <div class="fin-item-row wv-item-row">
      <div class="fin-item-tile"><span>Item Name</span><b>${escHtml(tag.name)}</b></div>
      <div class="fin-item-tile"><span>Item Code</span><b>${escHtml(tag.id)}</b></div>
    </div>`;
  html += `<div class="wv-card wv-gold"><div class="wv-title">Gold</div>` +
    wvRow('Gross / Net Wt', escHtml(stripG(f.revGross)) + ' / ' + escHtml(stripG(f.revNet)) + ' g') +
    `<div class="wv-row"><span>Tunch Purity<small>${escHtml(String(f.revPurity).replace('%', ''))} purity</small></span><b>${escHtml(karat)}</b></div>` +
    wvRow('Pure Wt', escHtml(f.revPureWt)) +
    wvRow('Gold Amount', '₹' + fmtINR(numFrom(f.revGoldAmt)), 'wv-amt') + `</div>`;
  if (f.revDWt) {
    html += `<div class="wv-card wv-diamond"><div class="wv-title">Diamond 1</div>` +
      wvRow('Diamond Rate', escHtml(f.revDRate || '—') + '/ct') +
      wvRow('Diamond Quality', '—') +
      wvRow('Diamond Wt', escHtml(f.revDWt)) +
      wvRow('Diamond Amount', '₹' + fmtINR(numFrom(f.revDAmt)), 'wv-amt') + `</div>`;
  }
  if (numFrom(f.revCsAmt)) {
    html += `<div class="wv-card wv-diamond"><div class="wv-title">Color Stone</div>` +
      wvRow('Color Stone Wt', escHtml(f.revCsWt || '—')) +
      wvRow('Color Stone Amount', '₹' + fmtINR(numFrom(f.revCsAmt)), 'wv-amt') + `</div>`;
  }
  if (numFrom(f.revLabAmt) || !tag.partial) {
    html += `<div class="wv-card wv-labour"><div class="wv-title">Labour Charge</div>` +
      wvRow('Labour Code', escHtml(f.revLabCode || '—')) +
      wvRow('Labour Rate', '₹' + escHtml(f.revLabRate) + ' /g') +
      wvRow('Weight Used', escHtml(f.revLabWt)) +
      wvRow('Final Labour Amount', '₹' + fmtINR(numFrom(f.revLabAmt)), 'wv-amt') + `</div>`;
  }
  if (numFrom(f.revWsAmt)) {
    html += `<div class="wv-card wv-wastage"><div class="wv-title">Wastage</div>` +
      wvRow('Wastage Code', escHtml(f.wastageCodeSelect)) +
      wvRow('Weight Used', escHtml(f.wsWeightUsed)) +
      wvRow('Wastage %', escHtml(f.revWsPct)) +
      wvRow('Wastage Amount', '₹' + fmtINR(numFrom(f.revWsAmt)), 'wv-amt') + `</div>`;
  }
  html += mbCardHtml('MRP Breakdown', breakdownFor(tag, 0), 'Final MRP');
  html += `<div class="wv-note">MRP = Gold + Stones + Labour + Wastage + Other Charges</div>`;
  document.getElementById('wvBody').innerHTML = html;
}
function openWishView(id) {
  const tag = hc.tags[id];
  if (!tag) return;
  wvTagId = id;
  renderWishView(tag);
  document.querySelector('#screenWishView .set-scroll').scrollTop = 0;
  goForward(screenWishlist, screenWishView);
}
document.getElementById('wvBackBtn').addEventListener('click', () => goBackward(screenWishView, screenWishlist));
document.getElementById('wvGenerateBtn').addEventListener('click', () => {
  const tag = hc.tags[wvTagId];
  if (!tag) return;
  loadTagIntoReview(tag);
  invoiceSource = 'single';
  invoiceReturnScreen = screenWishView;
  openInvoiceGen(screenWishView);
});

window.addEventListener('load', playSplash);
