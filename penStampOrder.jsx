const { useState } = React;

// inject small scoped styles for the order form
const style = `
#react-order-form { font-family: Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.order-form { background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06); padding: 20px; border-radius: 16px; color: #f4ecd8; }
.order-form h3 { margin-top: 0; }
.form-row { display:flex; gap:12px; margin-bottom:12px; }
.form-row input[type=text], .form-row input[type=email], .form-row textarea, .form-row select { flex:1; padding:10px 12px; border-radius:8px; border:1px solid rgba(255,255,255,0.06); background: rgba(15,11,8,0.6); color:#f4ecd8 }
.form-actions { display:flex; gap:12px; margin-top:14px; align-items:center }
.button { padding:10px 16px; border-radius:999px; font-weight:700; border:none; cursor:pointer }
.button.primary { background: linear-gradient(140deg,#dfb946,#b88328); color:#0f0b08 }
.button.ghost { background: transparent; color: var(--muted); border:1px solid rgba(255,255,255,0.06) }
.order-summary { margin-top:14px; padding:12px; border-radius:10px; background: rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.04); color:var(--muted) }
.small { font-size:0.92rem }
.otp-row { display:flex; gap:8px; align-items:center; }
.otp-input { width:130px; }
.verified-badge { background: rgba(34, 139, 34, 0.12); color: #b6f0b6; padding:6px 10px; border-radius:8px; font-weight:700 }
.plan-options { display:flex; flex-direction:column; gap:8px; }
.plan-label { display:inline-flex; align-items:center; gap:10px; padding:8px 10px; border-radius:10px; border:1px solid rgba(255,255,255,0.04); background: rgba(255,255,255,0.02); }
.plan-label input { margin-right:8px; }
.plan-help { font-size:0.9rem; color:var(--muted); margin-left:28px }

`;
const styleEl = document.createElement('style');
styleEl.textContent = style;
document.head.appendChild(styleEl);

function useLocalStorage(key, initial) {
  const [state, setState] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : initial;
    } catch (e) {
      return initial;
    }
  });
  React.useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(state)); } catch(e){}
  }, [key, state]);
  return [state, setState];
}

function OrderForm() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [signatureName, setSignatureName] = useState('');
  // Allow selecting Basic, Pro, Stamp Combo, or Stamp Pen Only plans
  // If a plan button was clicked on the page, capture it via sessionStorage so the form opens with that plan selected
  const initialPlan = sessionStorage.getItem('selected_plan') || 'pro';
  if (sessionStorage.getItem('selected_plan')) { sessionStorage.removeItem('selected_plan'); }
  const [plan, setPlan] = useState(initialPlan);
  // Stamp/add-on selections: name/phone imprint and physical stamps (prices shown in UI)
  const [nameImprint, setNameImprint] = useState(false);
  const [phoneImprint, setPhoneImprint] = useState(false);
  const [penStamp, setPenStamp] = useState(false);
  const [keychainStamp, setKeychainStamp] = useState(false);
  const [diamondStamp, setDiamondStamp] = useState(false);
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [order, setOrder] = useState(null);
  const [orders, setOrders] = useLocalStorage('penstamp_orders', []);

  // Modal open state — render the form inside a modal overlay when true
  const [modalOpen, setModalOpen] = useState(false);
  const nameInputRef = React.useRef(null);

  // Listen for 'open-order-modal' events dispatched by plan buttons / floating button
  React.useEffect(() => {
    function onOpen(e) {
      try {
        const d = e && e.detail;
        const p = d && d.plan;
        if (p) setPlan(p);
        // accept prefilled quick details if provided
        if (d && d.name) setName(d.name);
        if (d && d.phone) setPhone(d.phone);
        if (d && d.notes) setNotes(d.notes);
        setModalOpen(true);
      } catch (err) {
        setModalOpen(true);
      }
    }
    window.addEventListener('open-order-modal', onOpen);
    return () => window.removeEventListener('open-order-modal', onOpen);
  }, []);

  // When modal opens, focus the name input for quicker entry
  React.useEffect(() => {
    if (modalOpen) {
      // Slight delay to ensure element is mounted
      const t = setTimeout(() => {
        try { nameInputRef.current && nameInputRef.current.focus(); } catch (e) {}
      }, 60);
      return () => clearTimeout(t);
    }
  }, [modalOpen]);

  // OTP related state
  const [otpSent, setOtpSent] = useState(false);
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpTimer, setOtpTimer] = useState(0);
  const otpExpirySeconds = 180; // OTP valid for 3 minutes

  function startOtpTimer() {
    setOtpTimer(otpExpirySeconds);
    const id = setInterval(() => {
      setOtpTimer(t => {
        if (t <= 1) {
          clearInterval(id);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  }

  function validate() {
    if (!name.trim()) return 'Please enter your full name.';
    if (!phone.trim()) return 'Please enter your phone number and verify with OTP.';
    // If physical stamp or stamp combo plan or any stamp add-on is selected, delivery address is required
    const anyAddOn = nameImprint || phoneImprint || penStamp || keychainStamp || diamondStamp;
    const isPhysicalOrStamp = plan === 'stamp-pro-combo' || plan === 'stamp' || plan === 'stamp-pen-only' || anyAddOn;
    if (isPhysicalOrStamp && !address.trim()) return 'Please provide a delivery address for physical stamp / combo delivery.';
    return null;
  }

  function sendOtp() {
    if (!phone || !/^\d{6,15}$/.test(phone.replace(/\s|\+/g, ''))) {
      alert('Please enter a valid phone number (digits only, 6-15 digits).');
      return;
    }
    // Generate a 6-digit OTP and simulate sending
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(code);
    setOtpSent(true);
    setOtpVerified(false);
    // Start expiry timer
    startOtpTimer();
    // In production: send code to phone via SMS provider. Here we show it for demo.
    alert('Demo OTP (replace with SMS in production): ' + code);
  }

  function verifyOtp() {
    if (!otpSent || !generatedOtp) {
      alert('No OTP was sent. Click Send OTP first.');
      return;
    }
    if (otpTimer === 0) {
      alert('OTP expired. Please request a new one.');
      setOtpSent(false);
      setGeneratedOtp('');
      return;
    }
    if (otpInput.trim() === generatedOtp) {
      setOtpVerified(true);
      setOtpSent(false);
      setGeneratedOtp('');
      setOtpInput('');
      alert('Phone verified successfully. You can now place the order.');
    } else {
      alert('Incorrect OTP. Please try again.');
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    const err = validate();
    if (err) {
      alert(err);
      return;
    }
    setSubmitting(true);
    // Simulate a network submit and create a mock order id
    setTimeout(() => {
      const orderId = 'ORD' + Date.now();
      const created = new Date().toISOString();
      const payload = { id: orderId, created, name, phone, signatureName, phoneVerified: otpVerified, plan, addOns: { nameImprint, phoneImprint, penStamp, keychainStamp, diamondStamp }, address, notes };
      setOrders([payload, ...orders]);
      setOrder(payload);
      setSubmitting(false);
      // After order, keep phone verified but reset OTP UI
      setOtpVerified(false);
      setOtpSent(false);
      setGeneratedOtp('');
      setOtpInput('');
      setOtpTimer(0);
    }, 700);
  }

  // Render content (either order confirmation or the form)
  function renderInnerContent() {
    if (order) {
      const addOns = order.addOns || {};
      const selectedAddOns = [];
      if (addOns.nameImprint) selectedAddOns.push('Name imprint');
      if (addOns.phoneImprint) selectedAddOns.push('Phone imprint');
      if (addOns.penStamp) selectedAddOns.push('Pen stamp (₹500)');
      if (addOns.keychainStamp) selectedAddOns.push('Keychain stamp (₹400)');
      if (addOns.diamondStamp) selectedAddOns.push('Diamond stamp (₹500)');

      return (
        <div className="order-form">
          <h3>Order placed — thank you!</h3>
          <div className="order-summary">
            <div><strong>Order ID:</strong> {order.id}</div>
            <div><strong>Name:</strong> {order.name}</div>
            {order.signatureName && <div><strong>Name for Signature:</strong> {order.signatureName}</div>}
            <div><strong>Plan / Product:</strong> {order.plan}</div>
            <div><strong>Add-ons:</strong> {selectedAddOns.length ? selectedAddOns.join(', ') : 'None'}</div>
            <div><strong>Phone verified:</strong> {order.phoneVerified ? 'Yes' : 'No'}</div>
            <div style={{marginTop:8}} className="small">A confirmation was generated locally. In a production setup this would be sent to the server.</div>
          </div>
          <div style={{marginTop:12}} className="form-actions">
            <button className="button primary" onClick={() => { navigator.clipboard && navigator.clipboard.writeText(order.id); alert('Order ID copied to clipboard') }}>Copy Order ID</button>
            <button className="button ghost" onClick={() => { setOrder(null); setName(''); setPhone(''); setSignatureName(''); setAddress(''); setNotes(''); setPlan('pro'); setNameImprint(false); setPhoneImprint(false); setPenStamp(false); setKeychainStamp(false); setDiamondStamp(false); setModalOpen(false); }}>Place another order</button>
          </div>
          <details style={{marginTop:12}}>
            <summary className="small">View all local orders</summary>
            <pre style={{whiteSpace:'pre-wrap', marginTop:8}} className="small">{JSON.stringify(orders, null, 2)}</pre>
          </details>
        </div>
      );
    }

    return (
      <form className="order-form" onSubmit={handleSubmit}>
        <h3>Order your signature design</h3>
        <div className="form-row">
          <input ref={nameInputRef} type="text" placeholder="Full name" value={name} onChange={e => setName(e.target.value)} aria-label="Full name" />
        </div>
        <div className="form-row">
          <div style={{flex:1}}>
            <input type="text" placeholder="Phone (required for OTP)" value={phone} onChange={e => setPhone(e.target.value)} aria-label="Phone" />
            <div style={{marginTop:8}} className="otp-row">
              <button type="button" className="button ghost" onClick={sendOtp} disabled={otpSent}>Send OTP</button>
              <input className="otp-input" placeholder="Enter OTP" value={otpInput} onChange={e => setOtpInput(e.target.value)} aria-label="OTP input" />
              <button type="button" className="button primary" onClick={verifyOtp} disabled={!otpSent && !otpInput}>Verify OTP</button>
              {otpVerified && <span className="verified-badge">Verified</span>}
              {otpTimer > 0 && <span className="small">Expires in {otpTimer}s</span>}
            </div>
          </div>

          <div className="plan-options" role="radiogroup" aria-label="Select plan">
            <label className="plan-label">
              <input type="radio" name="plan" value="pro" checked={plan === 'pro'} onChange={e => setPlan(e.target.value)} />
              <div>
                <div>Pro Plan — ₹799</div>
                <div className="plan-help">6–8 designs • unlimited revisions • transparent PNG</div>
              </div>
            </label>

            <label className="plan-label">
              <input type="radio" name="plan" value="basic" checked={plan === 'basic'} onChange={e => setPlan(e.target.value)} />
              <div>
                <div>Basic Plan — ₹399</div>
                <div className="plan-help">4 designs • 2 revisions</div>
              </div>
            </label>

            <label className="plan-label">
              <input type="radio" name="plan" value="stamp-pro-combo" checked={plan === 'stamp-pro-combo' || plan === 'stamp'} onChange={e => setPlan(e.target.value)} />
              <div>
                <div>Stamp + Pro Combo — ₹999</div>
                <div className="plan-help">Pro Signature + Custom Metallic Stamp Pen</div>
              </div>
            </label>

            <label className="plan-label">
              <input type="radio" name="plan" value="stamp-pen-only" checked={plan === 'stamp-pen-only'} onChange={e => setPlan(e.target.value)} />
              <div>
                <div>Stamp Pen Only — ₹500</div>
                <div className="plan-help">2-in-1 Custom Metallic Stamp Pen Only</div>
              </div>
            </label>
          </div>
        </div>

        {(plan === 'pro' || plan === 'basic' || plan === 'stamp-pro-combo' || plan === 'stamp') && (
          <div className="form-row">
            <input type="text" placeholder="Name for Design a Signature *" value={signatureName} onChange={e => setSignatureName(e.target.value)} aria-label="Name for Design a Signature" />
          </div>
        )}

        <div style={{marginTop:8, marginBottom:12}}>
          <h4 style={{margin:'6px 0'}}>Add-ons & stamp options</h4>
          <div style={{display:'grid', gap:8}}>
            <label style={{display:'flex', alignItems:'center', gap:10}}>
              <input type="checkbox" checked={nameImprint} onChange={e => setNameImprint(e.target.checked)} /> Use user's name for sign (no extra cost)
            </label>
            <label style={{display:'flex', alignItems:'center', gap:10}}>
              <input type="checkbox" checked={phoneImprint} onChange={e => setPhoneImprint(e.target.checked)} /> Use phone number for sign (no extra cost)
            </label>
            <label style={{display:'flex', alignItems:'center', gap:10}}>
              <input type="checkbox" checked={penStamp} onChange={e => setPenStamp(e.target.checked)} /> Pen stamp — ₹500
            </label>
            <label style={{display:'flex', alignItems:'center', gap:10}}>
              <input type="checkbox" checked={keychainStamp} onChange={e => setKeychainStamp(e.target.checked)} /> Keychain stamp — ₹400
            </label>
            <label style={{display:'flex', alignItems:'center', gap:10}}>
              <input type="checkbox" checked={diamondStamp} onChange={e => setDiamondStamp(e.target.checked)} /> Diamond stamp — ₹500
            </label>
          </div>
        </div>
        {(plan === 'stamp-pro-combo' || plan === 'stamp' || plan === 'stamp-pen-only' || nameImprint || phoneImprint || penStamp || keychainStamp || diamondStamp) && (
          <div className="form-row">
            <textarea placeholder="Delivery Address (Flat/House No, Street, City, State, PIN Code) *" value={address} onChange={e => setAddress(e.target.value)} rows={2} required></textarea>
          </div>
        )}
        <div className="form-row">
          <textarea placeholder="Any special notes or style preferences" value={notes} onChange={e => setNotes(e.target.value)} rows={2}></textarea>
        </div>

        <div className="form-actions">
          <button type="submit" className="button primary" disabled={submitting || !otpVerified}>{submitting ? 'Placing order…' : 'Place Order'}</button>
          <button type="button" className="button ghost" onClick={() => { setName(''); setPhone(''); setAddress(''); setNotes(''); setPlan('pro'); setNameImprint(false); setPhoneImprint(false); setPenStamp(false); setKeychainStamp(false); setDiamondStamp(false); setOtpSent(false); setGeneratedOtp(''); setOtpInput(''); setOtpVerified(false); setOtpTimer(0); }}>Reset</button>
        </div>

        <div style={{marginTop:12}} className="small">This demo stores the order locally in your browser (localStorage). Integrate with a backend endpoint and an SMS provider to send OTPs in production.</div>
      </form>
    );
  }

  // Modal wrapper
  return (
    <>
      {modalOpen && (
        <div style={{position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', padding:20}} onClick={() => setModalOpen(false)}>
          <div style={{width:'100%', maxWidth:760, background:'linear-gradient(180deg, rgba(255,255,255,0.02), rgba(255,255,255,0.01))', border:'1px solid rgba(255,255,255,0.08)', borderRadius:14, padding:18}} onClick={e => e.stopPropagation()}>
            <div style={{display:'flex', justifyContent:'flex-end'}}>
              <button className="button ghost" onClick={() => setModalOpen(false)}>Close</button>
            </div>
            {renderInnerContent()}
          </div>
        </div>
      )}
    </>
  );
}

// mount
const mount = document.getElementById('react-order-form');
if (mount) {
  ReactDOM.createRoot(mount).render(<OrderForm />);
} else {
  console.warn('React order mount point not found.');
}