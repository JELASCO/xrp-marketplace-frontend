'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { api } from '../../lib/api';
import { xhConfirm } from '../../lib/confirm';
import { useAuthStore } from '../../lib/store';
import { sanitizeExternalUrl, sanitizeImageUrl } from '../../lib/sanitizeUrl';
import { signAndSubmitWithCrossmark, signAndSubmitWithGemWallet } from '../../lib/xrplWallets';

const STATUS_MAP = {
  pending:          {label:'Pending Escrow', color:'var(--text2)', bg:'var(--border)'},
  awaiting_payment: {label:'Awaiting Escrow', color:'var(--amber)', bg:'rgba(245,158,11,0.12)'},
  awaiting_escrow:  {label:'Step 2/2: Lock Escrow', color:'var(--amber)', bg:'rgba(245,158,11,0.16)'},
  escrow_locked:    {label:'In Escrow', color:'var(--accent2)', bg:'rgba(59,130,246,0.12)'},
  delivered:        {label:'Delivered', color:'var(--accent2)', bg:'rgba(59,130,246,0.12)'},
  release_approved: {label:'Release Approved', color:'#34d399', bg:'rgba(16,185,129,0.12)'},
  refund_approved:  {label:'Refund Approved', color:'var(--accent2)', bg:'rgba(59,130,246,0.12)'},
  completed:        {label:'Completed', color:'#34d399', bg:'rgba(16,185,129,0.12)'},
  disputed:         {label:'Disputed',  color:'#fbbf24', bg:'rgba(245,158,11,0.12)'},
  refunded:         {label:'Refunded',  color:'var(--text2)', bg:'var(--border)'},
  cancelled:        {label:'Cancelled', color:'var(--text2)', bg:'var(--border)'},
};
const STEPS = ['Awaiting escrow', 'In escrow', 'Delivered', 'Completed'];
const STEP_IDX = { pending:0, awaiting_payment:0, awaiting_escrow:0, escrow_locked:1, in_escrow:1, delivered:2, release_approved:2, refund_approved:2, disputed:2, completed:3 };
const XRPL_TX = 'https://livenet.xrpl.org/transactions/';
const shortHash = (h) => h ? h.slice(0,8) + '…' + h.slice(-6) : '';
const isRealCreatorNote = (val) => Boolean(val && typeof val === 'string' && val.trim() && !/^XRPHARBOR-DELIVERY(-CODE)?-[A-Z0-9-]+$/i.test(val.trim()));
const CHECKOUT_MODE = (process.env.NEXT_PUBLIC_CHECKOUT_MODE || 'v2').toLowerCase();
const isLegacyCheckout = CHECKOUT_MODE === 'legacy';

export default function OrdersPage() {
  const user = useAuthStore(s => s.user);
  const [role, setRole] = useState('buyer');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null);
  const [xummModal, setXummModal] = useState(null);
  const [delivery, setDelivery] = useState({});
  const [escrowInfo, setEscrowInfo] = useState({});
  const [now, setNow] = useState(Date.now());
  const [reviewState, setReviewState] = useState({});
  const [attemptedPay, setAttemptedPay] = useState({}); // orderId -> true once user opened the pay flow
  const [syncing, setSyncing] = useState(null); // orderId currently being synced
  const [delivering, setDelivering] = useState(null); // orderId currently being marked delivered
  const [downloadLog, setDownloadLog] = useState({}); // orderId -> { downloadedAt, sha256, fileName, archiveUrl, content, link }
  const [downloadingId, setDownloadingId] = useState(null);
  const [autoReleasingId, setAutoReleasingId] = useState(null);
  const [extSigning, setExtSigning] = useState(null); // 'crossmark' | 'gemwallet' | null
  const [extError, setExtError] = useState(null); // { message, installUrl, wallet } | null
  const [autoPollStatus, setAutoPollStatus] = useState('');
  const [disputeModalOrder, setDisputeModalOrder] = useState(null);
  const [disputeCategory, setDisputeCategory] = useState('corrupted_file');
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeSubmitting, setDisputeSubmitting] = useState(false);
  const [disputeError, setDisputeError] = useState(null);
  const [noticeToast, setNoticeToast] = useState(null); // { text, tone: 'error' | 'success' | 'info' }

  function showToast(text, tone = 'info') {
    setNoticeToast({ text, tone });
  }

  useEffect(() => {
    if (!noticeToast) return;
    const t = setTimeout(() => setNoticeToast(null), 7000);
    return () => clearTimeout(t);
  }, [noticeToast]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('role') === 'seller') setRole('seller');
    else if (params.get('role') === 'buyer') setRole('buyer');
  }, []);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    api.orders.mine(role).then(setOrders).catch(() => setOrders([])).finally(() => setLoading(false));
  }, [user, role]);

  // tick every second so the release countdown updates live
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Auto-open payment when arriving from a Buy click (orders?pay=ORDER_ID or orders?order=ORDER_ID)
  const autoPaidRef = useRef(false);
  useEffect(() => {
    if (autoPaidRef.current || !orders.length || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const payId = params.get('pay');
    const orderIdParam = params.get('order');
    if (payId) {
      const ord = orders.find(o => o.id === payId);
      if (ord && ['pending', 'awaiting_payment', 'awaiting_escrow'].includes(ord.status)) {
        autoPaidRef.current = true;
        setOpen(payId);
        handlePay(ord);
        return;
      } else if (ord) {
        autoPaidRef.current = true;
        toggleOpen(payId);
        return;
      }
    }
    if (orderIdParam) {
      const ord = orders.find(o => o.id === orderIdParam);
      if (ord) {
        autoPaidRef.current = true;
        toggleOpen(orderIdParam);
      }
    }
  }, [orders]);

  const RIPPLE_EPOCH = 946684800;
  function releaseSecondsLeft(orderId) {
    const info = escrowInfo[orderId];
    let finishAfter = info && info.finishAfter;
    // Fallback to the value stored on the order itself (escrow_finish_after is a unix epoch)
    if (!finishAfter) {
      const ord = orders.find(o => o.id === orderId);
      if (ord && ord.escrow_finish_after) {
        const fa = Number(ord.escrow_finish_after);
        // stored as unix epoch seconds; convert to ripple-epoch base used below
        return Math.max(0, Math.ceil((fa * 1000 - now) / 1000));
      }
      return null;
    }
    const finishUnixMs = (finishAfter + RIPPLE_EPOCH) * 1000;
    return Math.max(0, Math.ceil((finishUnixMs - now) / 1000));
  }

  function toggleOpen(orderId) {
    const next = open === orderId ? null : orderId;
    setOpen(next);
    if (next && role === 'buyer' && delivery[orderId] === undefined) {
      setDelivery(d => ({ ...d, [orderId]: { loading: true } }));
      api.orders.delivery(orderId)
        .then(r => setDelivery(d => ({ ...d, [orderId]: r })))
        .catch(() => setDelivery(d => ({ ...d, [orderId]: { error: true } })));
    }
    if (next && escrowInfo[orderId] === undefined) {
      api.orders.escrowStatus(orderId)
        .then(r => { if (r.onChain && r.onChain.finishAfter) setEscrowInfo(e => ({ ...e, [orderId]: { finishAfter: r.onChain.finishAfter } })); })
        .catch(() => {});
    }
  }

  async function closeXummModal() {
    const m = xummModal;
    setXummModal(null);
    setExtError(null);
    setExtSigning(null);
    if (m && m.orderId) {
      // sync on-chain escrow state into the order (covers both create and finish)
      try { await api.orders.escrowStatus(m.orderId); } catch(e) {}
      // refresh delivery for this order in case it just unlocked
      if (delivery[m.orderId] !== undefined) {
        try { const d = await api.orders.delivery(m.orderId); setDelivery(prev => ({ ...prev, [m.orderId]: d })); } catch(e) {}
      }
    }
    api.orders.mine(role).then(setOrders);
  }

  function protectionWindowInfo(order) {
    const isDigital = order.is_digital !== false;
    const windowHours = isDigital ? 24 : 72;
    const anchorIso = isDigital
      ? (order.buyer_downloaded_at || order.downloaded_at || order.delivered_at || order.escrow_locked_at || order.created_at)
      : (order.delivered_at || null);
    if (!anchorIso) {
      return { isDigital, windowHours, cleared: false, awaitingDelivery: true, secsLeft: null, label: `${windowHours}h after delivery` };
    }
    const targetMs = new Date(anchorIso).getTime() + windowHours * 3600 * 1000;
    if (!Number.isFinite(targetMs)) {
      return { isDigital, windowHours, cleared: false, awaitingDelivery: false, secsLeft: null, label: `${windowHours}h window` };
    }
    const secsLeft = Math.max(0, Math.ceil((targetMs - now) / 1000));
    if (secsLeft <= 0 || Boolean(order.buyer_confirmed_at)) {
      return { isDigital, windowHours, cleared: true, awaitingDelivery: false, secsLeft: 0, label: '00:00:00' };
    }
    const hrs = Math.floor(secsLeft / 3600);
    const mins = Math.floor((secsLeft % 3600) / 60);
    const secs = secsLeft % 60;
    const label = `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
    return { isDigital, windowHours, cleared: false, awaitingDelivery: false, secsLeft, label };
  }

  async function handleExtensionSign(walletType, overrideModal = null) {
    const activeModal = overrideModal || xummModal;
    if (!activeModal || !activeModal.orderId) return;
    const walletLabel = walletType === 'crossmark' ? 'Crossmark' : 'GemWallet';
    setExtError(null);
    setExtSigning(walletType);
    try {
      const isStep1Fee = activeModal.mode === 'commission';
      const txjson = activeModal.txjson;
      if (!txjson || typeof txjson !== 'object' || !txjson.TransactionType) {
        const msg = 'Transaction payload (txjson) is missing from the backend. Signing aborted for safety — please close and retry.';
        setExtError({ message: msg, wallet: walletLabel, notInstalled: false });
        showToast(msg, 'error');
        return;
      }
      if (txjson.TransactionType === 'EscrowCreate' && (!txjson.Destination || !txjson.Condition || !txjson.CancelAfter)) {
        const msg = 'Security block: EscrowCreate payload is missing mandatory Destination, Condition, or CancelAfter fields. Signing aborted.';
        setExtError({ message: msg, wallet: walletLabel, notInstalled: false });
        showToast(msg, 'error');
        return;
      }
      const signedRes = walletType === 'crossmark'
        ? await signAndSubmitWithCrossmark(txjson)
        : await signAndSubmitWithGemWallet(txjson);
      if (signedRes && (signedRes.ok || signedRes.signed) && signedRes.txHash) {
        const token = localStorage.getItem('xrpmarket_token');
        if (isStep1Fee) {
          // Step 1/2 completed: mark order as awaiting_escrow, then AUTOMATICALLY launch Step 2/2 (EscrowCreate)!
          await fetch(`/api/orders/${activeModal.orderId}/commission/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: JSON.stringify({ txHash: signedRes.txHash }),
          }).catch(() => {});
          api.orders.mine(role).then(setOrders).catch(() => {});
          const step2Modal = {
            ...activeModal,
            qrUrl: activeModal.escrowQr,
            deepLink: activeModal.escrowDeepLink,
            txjson: activeModal.escrowTxjson,
            mode: 'pay',
            step: 2,
          };
          setXummModal(step2Modal);
          setExtSigning(null);
          // Automatically chain Step 2 (EscrowCreate) in the same wallet extension with zero manual re-clicking
          await handleExtensionSign(walletType, step2Modal);
          return;
        }
        await fetch(`/api/orders/${activeModal.orderId}/escrow/webhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({
            signed: true,
            txHash: signedRes.txHash,
            sequence: signedRes.sequence,
            wallet: walletType,
            txType: txjson.TransactionType || 'EscrowCreate',
            step: 2,
          }),
        }).catch(() => {});
        await closeXummModal();
      }
    } catch (err) {
      setExtError({
        message: err.message || `Failed to sign with ${walletType === 'crossmark' ? 'Crossmark' : 'GemWallet'}`,
        installUrl: err.installUrl || (walletType === 'crossmark' ? 'https://crossmark.io' : 'https://gemwallet.app'),
        wallet: walletType === 'crossmark' ? 'Crossmark' : 'GemWallet',
        notInstalled: err.code === 'EXTENSION_NOT_INSTALLED',
      });
    } finally {
      setExtSigning(null);
    }
  }

  async function handleReclaim(order) {
    try {
      const result = await api.orders.escrowCancel(order.id);
      if (result.xumm) {
        setExtError(null);
        setXummModal({ qrUrl: result.xumm.qrUrl, deepLink: result.xumm.deepLink, uuid: result.xumm.uuid, txjson: result.txjson || result.xumm.txjson, orderId: order.id, mode: 'reclaim' });
      }
    } catch(e) { alert(e.message); }
  }

  async function handleClaim(order) {
    try {
      const result = await api.orders.claim(order.id);
      if (result.xumm) {
        setExtError(null);
        setXummModal({ qrUrl: result.xumm.qrUrl, deepLink: result.xumm.deepLink, uuid: result.xumm.uuid, txjson: result.txjson || result.xumm.txjson, orderId: order.id, mode: 'release' });
      }
    } catch(e) { alert(e.message); }
  }

  async function submitReview(orderId) {
    const st = reviewState[orderId] || {};
    if (!st.rating) { setReviewState(s => ({ ...s, [orderId]: { ...st, error: 'Pick a rating' } })); return; }
    try {
      await api.orders.review(orderId, { rating: st.rating, comment: st.comment || '' });
      setReviewState(s => ({ ...s, [orderId]: { ...st, done: true } }));
    } catch(e) {
      setReviewState(s => ({ ...s, [orderId]: { ...st, error: e.message } }));
    }
  }

  async function handlePay(order) {
    try {
      const result = await api.orders.xummPayload(order.id);
      if (result.uuid || result.qrUrl) {
        setExtError(null);
        setAttemptedPay(p => ({ ...p, [order.id]: true }));
        const feeAlreadyPaid = Boolean(result.feePaid) || order.status === 'awaiting_escrow';
        const hasTwoSteps = Boolean(!feeAlreadyPaid && result.commission && Number(result.commissionXrp) > 0);
        const base = {
          orderId: order.id,
          commissionXrp: result.commissionXrp || 0,
          sellerNet: result.sellerNet != null ? result.sellerNet : order.seller_receives_xrp || order.total_xrp,
          escrowQr: result.qrUrl,
          escrowDeepLink: result.deepLink,
          escrowTxjson: result.txjson,
          escrowUuid: result.uuid,
          commissionUuid: result.commission && result.commission.uuid,
        };
        if (hasTwoSteps) {
          // Step 1/2: pay platform fee first -> auto-chains into Step 2/2: Lock XRPL Escrow
          setXummModal({
            ...base,
            qrUrl: result.commission.qrUrl,
            deepLink: result.commission.deepLink,
            txjson: result.commission.txjson,
            uuid: result.commission.uuid,
            mode: 'commission',
            step: 1,
            hasFee: true,
          });
        } else {
          // 0% fee OR Step 1 already paid ('awaiting_escrow') — go directly to EscrowCreate!
          setXummModal({
            ...base,
            qrUrl: result.qrUrl,
            deepLink: result.deepLink,
            txjson: result.txjson,
            uuid: result.uuid,
            mode: 'pay',
            step: order.status === 'awaiting_escrow' ? 2 : 1,
            hasFee: order.status === 'awaiting_escrow',
          });
        }
      } else if (result.error) {
        if (/already been created/i.test(result.error)) setAttemptedPay(p => ({ ...p, [order.id]: true }));
        alert(result.error);
      }
    } catch(e) { alert(e.message); }
  }

  async function handleSync(orderId) {
    setSyncing(orderId);
    try {
      await api.orders.escrowStatus(orderId);
      await api.orders.mine(role).then(setOrders);
    } catch(e) { alert(e.message); }
    setSyncing(null);
  }

  async function proceedToEscrow() {
    setExtError(null);
    if (xummModal && xummModal.orderId) {
      const token = localStorage.getItem('xrpmarket_token');
      await fetch(`/api/orders/${xummModal.orderId}/commission/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ uuid: xummModal.commissionUuid || xummModal.uuid }),
      }).catch(() => {});
      api.orders.mine(role).then(setOrders).catch(() => {});
    }
    setXummModal(m => {
      if (!m || !m.escrowQr) return null;
      return { ...m, qrUrl: m.escrowQr, deepLink: m.escrowDeepLink, txjson: m.escrowTxjson, uuid: m.escrowUuid, mode: 'pay', step: 2 };
    });
  }

  // v2 Auto-Polling Checkout Flow (when NEXT_PUBLIC_CHECKOUT_MODE !== 'legacy')
  useEffect(() => {
    if (isLegacyCheckout || !xummModal || !xummModal.orderId) {
      setAutoPollStatus('');
      return;
    }
    let cancelled = false;
    let pollInFlight = false;

    const checkWalletSignature = async () => {
      if (cancelled || pollInFlight || !xummModal || !xummModal.orderId) return;
      pollInFlight = true;
      try {
        if (xummModal.mode === 'commission') {
          setAutoPollStatus('Waiting for Step 1/2 signature in wallet (auto-syncing every 2s)…');
          const res = await api.orders.commissionVerify(xummModal.orderId, {
            uuid: xummModal.commissionUuid || xummModal.uuid,
            polling: true,
          }).catch(() => null);
          if (!cancelled && res && (res.feePaid || res.status === 'awaiting_escrow')) {
            setAutoPollStatus('✓ Step 1/2 confirmed on XRPL! Launching Step 2/2 (EscrowCreate)…');
            api.orders.mine(role).then(setOrders).catch(() => {});
            setXummModal(m => {
              if (!m || !m.escrowQr) return null;
              return {
                ...m,
                qrUrl: m.escrowQr,
                deepLink: m.escrowDeepLink,
                txjson: m.escrowTxjson,
                uuid: m.escrowUuid,
                mode: 'pay',
                step: 2,
              };
            });
          }
        } else if (xummModal.mode === 'pay') {
          setAutoPollStatus('Waiting for EscrowCreate signature on XRPL (auto-syncing every 2s)…');
          const res = await api.orders.escrowStatus(xummModal.orderId, xummModal.uuid || xummModal.escrowUuid).catch(() => null);
          if (!cancelled && res && ['escrow_locked', 'delivered', 'release_approved', 'completed'].includes(res.status)) {
            setAutoPollStatus('✓ EscrowCreate validated on XRPL! Unlocking Digital Vault…');
            const targetOrderId = xummModal.orderId;
            setXummModal(null);
            setExtError(null);
            setExtSigning(null);
            setOpen(targetOrderId);
            api.orders.delivery(targetOrderId)
              .then(r => setDelivery(d => ({ ...d, [targetOrderId]: r })))
              .catch(() => {});
            api.orders.mine(role).then(setOrders).catch(() => {});
          }
        } else if (xummModal.mode === 'release' || xummModal.mode === 'reclaim') {
          setAutoPollStatus('Waiting for on-chain settlement confirmation (auto-syncing every 2s)…');
          const res = await api.orders.escrowStatus(xummModal.orderId, xummModal.uuid).catch(() => null);
          if (!cancelled && res && ['completed', 'refunded'].includes(res.status)) {
            setXummModal(null);
            setExtError(null);
            setExtSigning(null);
            api.orders.mine(role).then(setOrders).catch(() => {});
          }
        }
      } finally {
        pollInFlight = false;
      }
    };

    const interval = setInterval(checkWalletSignature, 2000);
    const onFocusOrVisible = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        checkWalletSignature();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onFocusOrVisible);
      document.addEventListener('visibilitychange', onFocusOrVisible);
    }
    return () => {
      cancelled = true;
      clearInterval(interval);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onFocusOrVisible);
        document.removeEventListener('visibilitychange', onFocusOrVisible);
      }
    };
  }, [xummModal, role]);

  function openDisputeModal(order, hasDownloaded) {
    setDisputeModalOrder({ order, hasDownloaded });
    setDisputeCategory(hasDownloaded ? 'corrupted_file' : 'non_delivery');
    setDisputeReason('');
    setDisputeError(null);
  }

  async function submitDisputeModal(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!disputeModalOrder || !disputeModalOrder.order) return;
    const { order, hasDownloaded } = disputeModalOrder;
    const trimmed = disputeReason.trim();
    if (hasDownloaded && disputeCategory === 'non_delivery') {
      setDisputeError('You have already downloaded the vault archive. "I didn\'t receive" is disabled — please select "Report Corrupted / Mismatched File" and describe the issue.');
      return;
    }
    if ((hasDownloaded || disputeCategory === 'corrupted_file') && trimmed.length < 10) {
      setDisputeError('Please provide a detailed description (at least 10 characters) explaining how the vault file is corrupted or mismatched.');
      return;
    }
    setDisputeSubmitting(true);
    setDisputeError(null);
    try {
      const labelPrefix = disputeCategory === 'corrupted_file'
        ? '[Corrupted / Mismatched File] '
        : '[Non-Delivery Claim] ';
      await api.orders.dispute(order.id, {
        category: disputeCategory,
        reason: labelPrefix + (trimmed || 'Buyer reported an issue with the order'),
      });
      setDisputeModalOrder(null);
      await api.orders.mine(role).then(setOrders);
    } catch (err) {
      setDisputeError(err.message || 'Could not submit dispute');
    } finally {
      setDisputeSubmitting(false);
    }
  }

  async function handleConfirmSignedEscrow() {
    await closeXummModal();
  }

  async function handleConfirm(order) {
    try {
      const result = await api.orders.confirm(order.id);
      if (result && result.requiresSellerClaim) {
        showToast(
          result.message || 'Receipt confirmed! Because the seller wallet has XRPL DepositAuth enabled, payout release is approved and the seller has been notified to claim directly.',
          'success'
        );
        await api.orders.mine(role).then(setOrders);
        return;
      }
      if (result && result.xumm) {
        setExtError(null);
        setXummModal({ qrUrl: result.xumm.qrUrl, deepLink: result.xumm.deepLink, uuid: result.xumm.uuid, txjson: result.txjson || result.xumm.txjson, orderId: order.id, mode: 'release' });
      } else {
        api.orders.mine(role).then(setOrders);
      }
    } catch(e) {
      showToast(e.message || 'Could not initiate escrow release', 'error');
    }
  }

  async function handleDeliver(order) {
    setDelivering(order.id);
    try {
      await api.orders.deliver(order.id);
      await api.orders.mine(role).then(setOrders);
    } catch(e) { alert(e.message); }
    finally { setDelivering(null); }
  }

  async function handleDownloadVault(order) {
    setDownloadingId(order.id);
    try {
      const token = localStorage.getItem('xrpmarket_token');
      const r = await fetch(`/api/orders/${order.id}/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new Error(d.error || 'Payment must be locked in XRPL Escrow before downloading from the Digital Vault.');
      }
      const ts = d.downloadedAt || new Date().toISOString();
      const sha = d.sha256 || order.digital_archive_sha256 || 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
      const fileName = d.filename || d.fileName || order.digital_archive_name || `${(order.listing_title || 'creator-asset').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.zip`;
      const cleanNote = isRealCreatorNote(d.content)
        ? d.content.trim()
        : (delivery[order.id] && isRealCreatorNote(delivery[order.id].content) ? delivery[order.id].content.trim() : null);
      setDownloadLog(prev => ({
        ...prev,
        [order.id]: {
          downloadedAt: ts,
          sha256: sha,
          fileName,
          archiveUrl: d.downloadUrl || d.archiveUrl || order.digital_archive_url,
          content: cleanNote,
          link: d.link || (delivery[order.id] && delivery[order.id].link),
        },
      }));
      if (cleanNote || d.link || d.ok) {
        setDelivery(prev => ({
          ...prev,
          [order.id]: {
            ...(prev[order.id] || {}),
            isDigital: true,
            unlocked: true,
            content: cleanNote,
            link: d.link || (prev[order.id] && prev[order.id].link),
          },
        }));
      }
      const presignedUrl = sanitizeExternalUrl(d.presignedGetUrl);
      if (presignedUrl) {
        const a = document.createElement('a');
        a.href = presignedUrl;
        a.download = fileName;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        const streamEndpoint = d.streamUrl || `/api/orders/${order.id}/download?raw=1`;
        const binResp = await fetch(streamEndpoint, {
          method: 'GET',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!binResp.ok) {
          const errJson = await binResp.json().catch(() => ({}));
          throw new Error(errJson.error || 'Could not stream archive from vault');
        }
        const blob = await binResp.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
      api.orders.mine(role).then(setOrders).catch(() => {});
    } catch (e) {
      alert(e.message || 'Could not download asset vault');
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleAutoRelease(order) {
    setAutoReleasingId(order.id);
    try {
      const token = localStorage.getItem('xrpmarket_token');
      const r = await fetch(`/api/orders/${order.id}/auto-release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        showToast(d.error || 'Buyer protection window is still active.', 'error');
        return;
      }
      await api.orders.mine(role).then(setOrders).catch(() => {});
      if (d.status === 'completed') {
        showToast('✓ Escrow settled on-chain! Funds have been released to your wallet.', 'success');
        return;
      }
      if (d.xumm) {
        setExtError(null);
        setXummModal({
          qrUrl: d.xumm.qrUrl,
          deepLink: d.xumm.deepLink,
          uuid: d.xumm.uuid,
          txjson: d.txjson || d.xumm.txjson,
          orderId: order.id,
          mode: 'release',
        });
        return;
      }
      if (d.requiresSellerClaim || d.status === 'release_approved') {
        await handleClaim({ ...order, status: 'release_approved' });
      }
    } catch (e) {
      showToast(e.message || 'On-chain release is not available yet', 'error');
    } finally {
      setAutoReleasingId(null);
    }
  }

  async function handleCancel(order) {
    if (!(await xhConfirm('Cancel this order? This only works before payment is locked in escrow.', { danger: true, confirmText: 'Cancel order', cancelText: 'Keep' }))) return;
    try {
      await api.orders.cancel(order.id);
      api.orders.mine(role).then(setOrders);
    } catch(e) { alert(e.message); }
  }

  if (!user) return (
    <div style={{textAlign:'center',padding:'60px 20px'}}>
      <div style={{fontSize:40,marginBottom:12}}>🔒</div>
      <div style={{fontSize:16,fontWeight:600,color:'var(--text)',marginBottom:6}}>Sign in required</div>
    </div>
  );

  return (
    <div style={{maxWidth:680,margin:'0 auto'}}>
      {noticeToast && (
        <div
          role="alert"
          style={{
            marginBottom: 14,
            padding: '11px 14px',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            fontSize: 12.5,
            fontWeight: 600,
            background: noticeToast.tone === 'error'
              ? 'rgba(239,68,68,0.10)'
              : noticeToast.tone === 'success'
              ? 'rgba(16,185,129,0.12)'
              : 'rgba(32,128,245,0.10)',
            border: noticeToast.tone === 'error'
              ? '1px solid rgba(239,68,68,0.35)'
              : noticeToast.tone === 'success'
              ? '1px solid rgba(16,185,129,0.35)'
              : '1px solid rgba(32,128,245,0.35)',
            color: noticeToast.tone === 'error'
              ? '#dc2626'
              : noticeToast.tone === 'success'
              ? '#10b981'
              : 'var(--accent)',
          }}
        >
          <span>{noticeToast.text}</span>
          <button
            type="button"
            onClick={() => setNoticeToast(null)}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: 15, fontWeight: 700, padding: '0 4px' }}
          >
            ×
          </button>
        </div>
      )}
      {xummModal && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.7)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:200,padding:12,backdropFilter:'blur(4px)'}}
          onClick={e => { if(e.target===e.currentTarget){ closeXummModal(); } }}>
          <div style={{background:'var(--surface)',boxShadow:'0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)',border:'1px solid var(--border2)',borderRadius:16,padding:'22px 18px',maxWidth:'min(380px, calc(100vw - 24px))',width:'100%',maxHeight:'calc(100vh - 32px)',overflowY:'auto',boxSizing:'border-box'}}>
            {xummModal.hasFee && (xummModal.mode==='commission'||xummModal.mode==='pay') ? (() => {
              const curIdx = xummModal.mode==='commission' ? 0 : 1;
              return (
                <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:14}}>
                  {[{l:'Step 1/2: Platform Fee'},{l:'Step 2/2: Lock XRPL Escrow'}].map((st,idx) => {
                    const active = idx===curIdx, done = idx<curIdx;
                    return (
                      <div key={idx} style={{display:'flex',alignItems:'center',gap:8,flex:idx<1?1:'none'}}>
                        <div style={{display:'flex',alignItems:'center',gap:6}}>
                          <div style={{width:22,height:22,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',fontSize:10,fontWeight:700,border:'1px solid '+(done?'var(--green)':active?'var(--accent)':'var(--border2)'),background:done?'var(--green)':active?'var(--accent)':'var(--surface2)',color:done||active?'#fff':'var(--text3)'}}>{done?'✓':idx+1}</div>
                          <span style={{fontSize:11,fontWeight:active?700:500,color:active?'var(--text)':'var(--text3)',whiteSpace:'nowrap'}}>{st.l}</span>
                        </div>
                        {idx<1 && <div style={{flex:1,height:2,borderRadius:1,background:done?'var(--green)':'var(--border2)'}}/>}
                      </div>
                    );
                  })}
                </div>
              );
            })() : xummModal.mode==='pay' && (
              <div style={{display:'inline-flex',alignItems:'center',gap:6,padding:'4px 10px',borderRadius:999,background:'rgba(16,185,129,0.12)',border:'1px solid rgba(16,185,129,0.35)',color:'#10b981',fontSize:11,fontWeight:700,marginBottom:10}}>
                ⚡ 1-Step Zero-Fee XRPL EscrowCreate
              </div>
            )}
            <div style={{fontSize:16,fontWeight:700,color:'var(--text)',marginBottom:4}}>{xummModal.mode==='release' ? 'Release Escrow Payment (EscrowFinish)' : xummModal.mode==='reclaim' ? 'Reclaim Escrowed Funds (EscrowCancel)' : xummModal.mode==='commission' ? 'Step 1/2: Pay Platform Fee' : 'Lock Payment in XRPL Escrow (EscrowCreate)'}</div>
            <div style={{fontSize:12,color:'var(--text3)',marginBottom:16}}>{xummModal.mode==='release' ? 'Sign EscrowFinish via Xaman, Crossmark, or GemWallet to release funds to the seller.' : xummModal.mode==='reclaim' ? 'Sign EscrowCancel to return the escrowed funds to your wallet.' : xummModal.mode==='commission' ? `Scan or sign to pay the ${Number(xummModal.commissionXrp).toFixed(2)} XRP platform fee. Step 2 (EscrowCreate) launches automatically once confirmed.` : `Sign EscrowCreate via Xaman, Crossmark, or GemWallet to lock ${xummModal.sellerNet!=null?Number(xummModal.sellerNet).toFixed(2)+' XRP ':''}in on-chain XRPL escrow. Digital Vault download unlocks immediately after validation.`}</div>
            <div style={{textAlign:'center'}}>
              {sanitizeImageUrl(xummModal.qrUrl) && <div style={{background:'#fff',padding:12,borderRadius:12,display:'inline-block',marginBottom:14}}><img src={sanitizeImageUrl(xummModal.qrUrl)} alt="Xaman QR" style={{width:180,height:180,display:'block'}}/></div>}
            </div>
            {sanitizeExternalUrl(xummModal.deepLink) && <a href={sanitizeExternalUrl(xummModal.deepLink)} target="_blank" rel="noopener noreferrer" style={{display:'block',background:'var(--accent)',color:'#fff',textAlign:'center',padding:'10px',borderRadius:8,marginBottom:10,fontSize:13,fontWeight:600,textDecoration:'none'}}>📱 Open in Xaman App</a>}

            {/* Browser Extension Signing: Crossmark & GemWallet */}
            <div style={{borderTop:'1px solid var(--border)',marginTop:10,paddingTop:12,marginBottom:12}}>
              <div style={{fontSize:10.5,fontWeight:700,color:'var(--text3)',letterSpacing:'0.06em',textTransform:'uppercase',marginBottom:8,textAlign:'center'}}>
                Or Sign Directly in Browser ({xummModal.mode==='release' ? 'EscrowFinish' : xummModal.mode==='reclaim' ? 'EscrowCancel' : 'EscrowCreate'})
              </div>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
                <button
                  type="button"
                  onClick={() => handleExtensionSign('crossmark')}
                  disabled={Boolean(extSigning)}
                  style={{padding:'9px 10px',borderRadius:8,border:'1px solid rgba(139,92,246,0.35)',background:'rgba(139,92,246,0.08)',color:'#6d28d9',fontSize:12,fontWeight:700,cursor:extSigning?'wait':'pointer',fontFamily:'inherit'}}
                >
                  {extSigning === 'crossmark' ? 'Signing…' : '🟣 Crossmark'}
                </button>
                <button
                  type="button"
                  onClick={() => handleExtensionSign('gemwallet')}
                  disabled={Boolean(extSigning)}
                  style={{padding:'9px 10px',borderRadius:8,border:'1px solid rgba(14,165,233,0.35)',background:'rgba(14,165,233,0.08)',color:'#0369a1',fontSize:12,fontWeight:700,cursor:extSigning?'wait':'pointer',fontFamily:'inherit'}}
                >
                  {extSigning === 'gemwallet' ? 'Signing…' : '💎 GemWallet'}
                </button>
              </div>
              {extError && (
                <div style={{marginTop:10,padding:'9px 11px',borderRadius:8,background:'rgba(239,68,68,0.08)',border:'1px solid rgba(239,68,68,0.25)',fontSize:11.5,color:'#b91c1c',lineHeight:1.45}}>
                  <div style={{fontWeight:700,marginBottom:3}}>⚠ {extError.wallet} Notice</div>
                  <div>{extError.message}</div>
                  {extError.notInstalled && extError.installUrl && (
                    <a href={sanitizeExternalUrl(extError.installUrl)} target="_blank" rel="noopener noreferrer" style={{display:'inline-block',marginTop:5,color:'#1668D6',fontWeight:700,textDecoration:'underline'}}>
                      Install {extError.wallet} Browser Extension ↗
                    </a>
                  )}
                </div>
              )}
            </div>

            {!isLegacyCheckout && autoPollStatus && (
              <div style={{marginBottom:10,padding:'8px 10px',borderRadius:8,background:'rgba(32,128,245,0.08)',border:'1px solid rgba(32,128,245,0.22)',fontSize:11,color:'var(--accent)',fontWeight:600,display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}>
                <span>🔄 {autoPollStatus}</span>
                <button
                  type="button"
                  onClick={() => xummModal.mode==='commission' ? proceedToEscrow() : handleSync(xummModal.orderId)}
                  style={{padding:'3px 8px',borderRadius:6,border:'1px solid rgba(32,128,245,0.35)',background:'var(--surface)',color:'var(--accent)',fontSize:10.5,fontWeight:700,cursor:'pointer',flexShrink:0}}
                >
                  Resync
                </button>
              </div>
            )}

            {xummModal.mode==='commission' ? (
              <button onClick={proceedToEscrow}
                style={{width:'100%',background:'var(--accent)',border:'none',color:'#fff',borderRadius:8,padding:'10px',fontSize:13,fontWeight:600,cursor:'pointer'}}>
                Step 1/2 Paid — Proceed to Step 2/2 (Lock Escrow) →
              </button>
            ) : (
              <button onClick={handleConfirmSignedEscrow}
                style={{width:'100%',background:'var(--accent)',border:'none',color:'#fff',borderRadius:8,padding:'10px',fontSize:13,fontWeight:600,cursor:'pointer'}}>
                ✓ I've signed {xummModal.mode==='release'?'EscrowFinish':xummModal.mode==='reclaim'?'EscrowCancel':'EscrowCreate'} — Verify on XRPL
              </button>
            )}
          </div>
        </div>
      )}

      {disputeModalOrder && disputeModalOrder.order && (
        <div
          style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.7)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:210,padding:12,backdropFilter:'blur(4px)'}}
          onClick={e => { if (e.target === e.currentTarget && !disputeSubmitting) setDisputeModalOrder(null); }}
        >
          <form
            onSubmit={submitDisputeModal}
            style={{background:'var(--surface)',boxShadow:'0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)',border:'1px solid var(--border2)',borderRadius:16,padding:'22px 18px',maxWidth:'min(440px, calc(100vw - 24px))',width:'100%',maxHeight:'calc(100vh - 32px)',overflowY:'auto',boxSizing:'border-box'}}
          >
            <div style={{fontSize:16,fontWeight:800,color:'var(--text)',marginBottom:4}}>
              ⚠ Open Order Dispute &amp; Escrow Arbitration
            </div>
            <div style={{fontSize:12,color:'var(--text3)',marginBottom:14,lineHeight:1.45}}>
              Order: <b style={{color:'var(--text)'}}>{disputeModalOrder.order.listing_title || 'Digital Asset'}</b> · {Number(disputeModalOrder.order.total_xrp || 0).toFixed(2)} XRP
            </div>

            {disputeModalOrder.hasDownloaded && (
              <div style={{marginBottom:12,padding:'9px 11px',borderRadius:8,background:'rgba(245,158,11,0.1)',border:'1px solid rgba(245,158,11,0.3)',fontSize:11.5,color:'#b45309',lineHeight:1.45,fontWeight:600}}>
                🔐 <b>On-Chain &amp; Vault Protection Notice:</b> Our audit log shows you have already downloaded the encrypted vault archive for this order. Non-delivery claims (&ldquo;I didn&apos;t receive&rdquo;) are disabled. You may only report a <b>Corrupted / Mismatched File</b> with a detailed explanation for Admin R2 Vault inspection.
              </div>
            )}

            <div style={{display:'flex',flexDirection:'column',gap:8,marginBottom:14}}>
              <label
                style={{
                  display:'flex',
                  alignItems:'flex-start',
                  gap:9,
                  padding:'10px 12px',
                  borderRadius:9,
                  border: disputeCategory === 'non_delivery' ? '1.5px solid var(--accent)' : '1px solid var(--border2)',
                  background: disputeModalOrder.hasDownloaded ? 'var(--surface2)' : (disputeCategory === 'non_delivery' ? 'rgba(32,128,245,0.06)' : 'var(--bg)'),
                  opacity: disputeModalOrder.hasDownloaded ? 0.55 : 1,
                  cursor: disputeModalOrder.hasDownloaded ? 'not-allowed' : 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="disputeCategory"
                  value="non_delivery"
                  disabled={Boolean(disputeModalOrder.hasDownloaded)}
                  checked={disputeCategory === 'non_delivery'}
                  onChange={() => setDisputeCategory('non_delivery')}
                  style={{marginTop:2}}
                />
                <div style={{flex:1}}>
                  <div style={{fontSize:12.5,fontWeight:700,color:'var(--text)',display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
                    <span>I didn&apos;t receive the item / Seller didn&apos;t deliver</span>
                    {disputeModalOrder.hasDownloaded && (
                      <span style={{fontSize:10,padding:'2px 6px',borderRadius:999,background:'rgba(239,68,68,0.12)',color:'#dc2626',fontWeight:700}}>
                        Disabled (Vault Downloaded)
                      </span>
                    )}
                  </div>
                  <div style={{fontSize:11,color:'var(--text3)',marginTop:2}}>
                    Available only when no vault archive has been downloaded or delivered.
                  </div>
                </div>
              </label>

              <label
                style={{
                  display:'flex',
                  alignItems:'flex-start',
                  gap:9,
                  padding:'10px 12px',
                  borderRadius:9,
                  border: disputeCategory === 'corrupted_file' ? '1.5px solid var(--accent)' : '1px solid var(--border2)',
                  background: disputeCategory === 'corrupted_file' ? 'rgba(32,128,245,0.06)' : 'var(--bg)',
                  cursor:'pointer',
                }}
              >
                <input
                  type="radio"
                  name="disputeCategory"
                  value="corrupted_file"
                  checked={disputeCategory === 'corrupted_file'}
                  onChange={() => setDisputeCategory('corrupted_file')}
                  style={{marginTop:2}}
                />
                <div style={{flex:1}}>
                  <div style={{fontSize:12.5,fontWeight:700,color:'var(--text)'}}>
                    Report Corrupted / Mismatched File (Admin R2 Vault Review)
                  </div>
                  <div style={{fontSize:11,color:'var(--text3)',marginTop:2}}>
                    An administrator will inspect the uploaded R2 vault archive directly (SHA-256, byte size, and contents) to arbitrate.
                  </div>
                </div>
              </label>
            </div>

            <div style={{marginBottom:12}}>
              <label style={{display:'block',fontSize:11,fontWeight:700,color:'var(--text2)',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:5}}>
                Detailed Description {(disputeModalOrder.hasDownloaded || disputeCategory === 'corrupted_file') ? '(Required — min 10 chars)' : '(Required)'}
              </label>
              <textarea
                rows={3}
                value={disputeReason}
                onChange={e => setDisputeReason(e.target.value)}
                placeholder={disputeCategory === 'corrupted_file' ? 'Explain what is corrupted, missing, or mismatched inside the archive so the Admin can verify it in R2…' : 'Describe the issue with this order…'}
                style={{width:'100%',padding:'9px 11px',borderRadius:8,border:'1px solid var(--border2)',background:'var(--bg)',color:'var(--text)',fontSize:12.5,fontFamily:'inherit',boxSizing:'border-box',resize:'vertical'}}
              />
            </div>

            {disputeError && (
              <div style={{marginBottom:12,padding:'8px 10px',borderRadius:8,background:'rgba(239,68,68,0.08)',border:'1px solid rgba(239,68,68,0.25)',fontSize:11.5,color:'#dc2626',fontWeight:600}}>
                {disputeError}
              </div>
            )}

            <div style={{display:'flex',gap:8}}>
              <button
                type="button"
                disabled={disputeSubmitting}
                onClick={() => setDisputeModalOrder(null)}
                style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid var(--border2)',background:'var(--surface2)',color:'var(--text2)',fontSize:12.5,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={disputeSubmitting}
                style={{flex:1.4,padding:'10px',borderRadius:8,border:'none',background:'#dc2626',color:'#fff',fontSize:12.5,fontWeight:700,cursor:disputeSubmitting?'wait':'pointer',fontFamily:'inherit'}}
              >
                {disputeSubmitting ? 'Submitting Dispute…' : 'Submit Dispute to Admin'}
              </button>
            </div>
          </form>
        </div>
      )}
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:24,flexWrap:'wrap',gap:12}}>
        <h1 style={{fontSize:22,fontWeight:700,color:'var(--text)',letterSpacing:'-0.02em'}}>Library &amp; Orders</h1>
        <div style={{display:'flex',background:'var(--surface)',boxShadow:'0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)',border:'1px solid rgba(255,255,255,0.08)',borderRadius:8,overflow:'hidden'}}>
          {['buyer','seller'].map(r => (
            <button key={r} onClick={() => setRole(r)} style={{padding:'7px 16px',fontSize:13,fontWeight:500,cursor:'pointer',border:'none',background:role===r?'var(--accent)':'transparent',color:role===r?'#fff':'var(--text2)',fontFamily:'inherit'}}>
              {r==='buyer'?'Library / Purchases':'Sales'}
            </button>
          ))}
        </div>
      </div>
      {loading && <div style={{display:'flex',flexDirection:'column',gap:8}}>{[1,2,3].map(i=><div key={i} style={{height:72,background:'var(--surface)',boxShadow:'0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)',borderRadius:10,border:'1px solid var(--border)'}}/>)}</div>}
      {!loading && orders.length===0 && (
        <div style={{textAlign:'center',padding:'60px 20px'}}>
          <div style={{fontSize:40,marginBottom:12}}>📭</div>
          <div style={{fontSize:15,fontWeight:600,color:'var(--text)',marginBottom:6}}>No {role==='buyer'?'purchases':'sales'} yet</div>
          <Link href="/listings" style={{display:'inline-flex',background:'var(--accent)',color:'#fff',textDecoration:'none',borderRadius:8,padding:'9px 18px',fontSize:13,fontWeight:600,marginTop:8}}>Browse Listings</Link>
        </div>
      )}
      <div style={{display:'flex',flexDirection:'column',gap:8}}>
        {orders.map(order => {
          const st = STATUS_MAP[order.status] || STATUS_MAP.pending;
          const exp = open === order.id;
          const stepIdx = STEP_IDX[order.status] || 0;
          return (
            <div key={order.id} style={{background:'var(--surface)',boxShadow:'0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)',border:'1px solid var(--border)',borderRadius:12,overflow:'hidden'}}>
              <button onClick={() => toggleOpen(order.id)} style={{width:'100%',display:'flex',alignItems:'center',gap:10,padding:'14px 16px',textAlign:'left',background:'none',border:'none',cursor:'pointer',fontFamily:'inherit',flexWrap:'wrap'}}>
                {order.images && sanitizeImageUrl(order.images[0]) ? (
                  <img src={sanitizeImageUrl(order.images[0])} alt='' style={{width:44,height:44,borderRadius:8,objectFit:'cover',flexShrink:0,background:'var(--surface)',boxShadow:'0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)'}}/>
                ) : (
                  <div style={{width:44,height:44,borderRadius:8,background:'var(--surface)',boxShadow:'0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:20,flexShrink:0}}>📦</div>
                )}
                <div style={{flex:'1 1 130px',minWidth:0}}>
                  <div style={{fontSize:13,fontWeight:600,color:'var(--text)',marginBottom:2,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{order.listing_title||'Item'}</div>
                  <div style={{fontSize:11,color:'var(--text3)'}}>{new Date(order.created_at).toLocaleDateString('en-US',{day:'numeric',month:'long',year:'numeric'})}</div>
                </div>
                <div style={{display:'flex',alignItems:'center',gap:8,flexShrink:0}}>
                  <span style={{fontSize:13.5,fontWeight:700,color:'var(--text)',whiteSpace:'nowrap'}}>{Number(order.total_xrp).toLocaleString('en-US')} XRP</span>
                  <span style={{fontSize:11,fontWeight:500,padding:'3px 8px',borderRadius:20,background:st.bg,color:st.color,whiteSpace:'nowrap'}}>{st.label}</span>
                  <span style={{color:'var(--text3)',fontSize:10}}>{exp?'▲':'▼'}</span>
                </div>
              </button>
              {exp && (
                <div style={{padding:'0 16px 16px',borderTop:'1px solid rgba(255,255,255,0.04)'}}>
                  <div style={{display:'flex',alignItems:'flex-start',marginBottom:8,paddingTop:16,minWidth:0}}>
                    {STEPS.map((s,i) => (
                      <div key={s} style={{display:'flex',alignItems:'flex-start',flex:i<STEPS.length-1?1:'none',minWidth:0}}>
                        <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:5,width:54,minWidth:0}}>
                          <div style={{width:26,height:26,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:700,border:'2px solid',
                            background:i<stepIdx?'var(--green)':i===stepIdx?'var(--accent)':'var(--surface2)',
                            borderColor:i<stepIdx?'var(--green)':i===stepIdx?'var(--accent)':'var(--border2)',
                            color:i<=stepIdx?'#fff':'var(--text3)'}}>
                            {i<stepIdx?'✓':i+1}
                          </div>
                          <div style={{fontSize:9.5,fontWeight:500,textAlign:'center',lineHeight:1.2,color:i<=stepIdx?'var(--text2)':'var(--text3)'}}>{s}</div>
                        </div>
                        {i<STEPS.length-1 && <div style={{flex:1,height:2,margin:'0 2px',marginTop:12,background:i<stepIdx?'var(--green)':'var(--border)'}}/>}
                      </div>
                    ))}
                  </div>
                  {(order.escrow_tx_hash || order.finish_tx_hash || order.cancel_tx_hash) && (
                    <div style={{marginBottom:16,paddingTop:6}}>
                      <div style={{fontSize:10,fontWeight:600,color:'var(--text3)',letterSpacing:'0.05em',marginBottom:8}}>ON-CHAIN PROOF</div>
                      <div style={{display:'flex',flexDirection:'column',gap:6}}>
                        {order.escrow_tx_hash && sanitizeExternalUrl(XRPL_TX+order.escrow_tx_hash) && <a href={sanitizeExternalUrl(XRPL_TX+order.escrow_tx_hash)} target="_blank" rel="noopener noreferrer" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,fontSize:12,color:'var(--text2)',textDecoration:'none',background:'var(--surface2)',border:'1px solid var(--border)',borderRadius:8,padding:'8px 12px'}}><span>🔒 Payment locked in escrow</span><span style={{color:'var(--accent)',fontFamily:'monospace',fontSize:11}}>{shortHash(order.escrow_tx_hash)} ↗</span></a>}
                        {order.finish_tx_hash && sanitizeExternalUrl(XRPL_TX+order.finish_tx_hash) && <a href={sanitizeExternalUrl(XRPL_TX+order.finish_tx_hash)} target="_blank" rel="noopener noreferrer" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,fontSize:12,color:'var(--text2)',textDecoration:'none',background:'var(--surface2)',border:'1px solid var(--border)',borderRadius:8,padding:'8px 12px'}}><span>✅ Payment released to seller</span><span style={{color:'var(--accent)',fontFamily:'monospace',fontSize:11}}>{shortHash(order.finish_tx_hash)} ↗</span></a>}
                        {order.cancel_tx_hash && sanitizeExternalUrl(XRPL_TX+order.cancel_tx_hash) && <a href={sanitizeExternalUrl(XRPL_TX+order.cancel_tx_hash)} target="_blank" rel="noopener noreferrer" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,fontSize:12,color:'var(--text2)',textDecoration:'none',background:'var(--surface2)',border:'1px solid var(--border)',borderRadius:8,padding:'8px 12px'}}><span>↩️ Funds refunded to buyer</span><span style={{color:'var(--accent)',fontFamily:'monospace',fontSize:11}}>{shortHash(order.cancel_tx_hash)} ↗</span></a>}
                      </div>
                    </div>
                  )}
                  {order.status==='awaiting_escrow' && role==='buyer' && (
                    <div style={{marginBottom:8}}>
                      <div style={{background:'rgba(245,158,11,0.1)',border:'1px solid rgba(245,158,11,0.3)',borderRadius:8,padding:'10px 12px',fontSize:12,color:'var(--text2)',marginBottom:8}}>
                        <b>Step 1/2 Confirmed:</b> Platform fee received. Complete <b>Step 2/2 (Lock XRPL Escrow)</b> below to lock the seller payout on-chain and unlock the Digital Vault download.
                      </div>
                      <div style={{display:'flex',gap:8}}>
                        <button onClick={() => handlePay(order)} style={{flex:1,padding:'11px 16px',borderRadius:9,border:'none',background:'linear-gradient(135deg,#2080F5,#1668D6)',color:'#fff',fontSize:13,fontWeight:700,cursor:'pointer'}}>
                          🔒 Complete Escrow Lock (Step 2/2) · {Number(order.seller_receives_xrp || order.total_xrp).toFixed(2)} XRP
                        </button>
                        <button onClick={() => handleSync(order.id)} disabled={syncing===order.id} style={{padding:'11px 14px',borderRadius:9,border:'1px solid var(--border2)',background:'var(--surface2)',color:'var(--text)',fontSize:12.5,fontWeight:600,cursor:'pointer'}}>
                          {syncing===order.id ? 'Syncing…' : 'Sync'}
                        </button>
                      </div>
                    </div>
                  )}
                  {(order.status==='pending'||order.status==='awaiting_payment') && role==='buyer' && (
              attemptedPay[order.id] ? (
                <div style={{marginBottom:8}}>
                  <button onClick={() => handlePay(order)} style={{width:'100%',padding:'11px 16px',borderRadius:9,border:'none',background:'var(--accent)',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',marginBottom:8}}>🔒 Complete Escrow Lock →</button>
                  <div style={{background:'rgba(245,158,11,0.08)',border:'1px solid rgba(245,158,11,0.2)',borderRadius:8,padding:'10px 12px',fontSize:12,color:'var(--text2)',marginBottom:8}}>
                    Closed the signing window before locking escrow? Tap Complete Escrow Lock to resume — any paid fee step is skipped automatically. Already signed in Xaman? Sync below.
                  </div>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={() => handleSync(order.id)} disabled={syncing===order.id} style={{flex:1,padding:'11px 16px',borderRadius:9,border:'none',background:syncing===order.id?'var(--surface2)':'var(--accent)',color:'#fff',fontSize:13,fontWeight:600,cursor:syncing===order.id?'default':'pointer'}}>
                      {syncing===order.id ? 'Syncing…' : 'Sync escrow status'}
                    </button>
                    <button onClick={() => handleCancel(order)} style={{padding:'11px 16px',borderRadius:9,border:'1px solid var(--border2)',background:'transparent',color:'var(--text2)',fontSize:13,fontWeight:600,cursor:'pointer'}}>Cancel</button>
                  </div>
                </div>
              ) : (
              <div style={{display:'flex',gap:8,marginBottom:8}}>
                <button onClick={() => handlePay(order)} style={{flex:1,padding:'11px 16px',borderRadius:9,border:'none',background:'linear-gradient(135deg,#f59e0b,#d97706)',color:'#fff',fontSize:13,fontWeight:700,cursor:'pointer'}}>
                  ⚡ Lock Escrow (Xaman · Crossmark · GemWallet) · {Number(order.total_xrp).toFixed(2)} XRP
                </button>
                <button onClick={() => handleCancel(order)} style={{padding:'11px 16px',borderRadius:9,border:'1px solid var(--border2)',background:'transparent',color:'var(--text2)',fontSize:13,fontWeight:600,cursor:'pointer'}}>
                  Cancel
                </button>
              </div>
              )
            )}
            {(order.status==='escrow_locked'||order.status==='delivered') && role==='buyer' && (() => {
                    const secsLeft = releaseSecondsLeft(order.id);
                    const locked = secsLeft !== null && secsLeft > 0;
                    const mins = secsLeft !== null ? Math.floor(secsLeft/60) : 0;
                    const secs = secsLeft !== null ? secsLeft%60 : 0;
                    const hasDownloadedVault = Boolean(
                      downloadLog[order.id] ||
                      order.downloaded_at ||
                      order.buyer_downloaded_at ||
                      Number(order.download_count || 0) > 0 ||
                      (Array.isArray(order.download_logs) && order.download_logs.length > 0)
                    );
                    return (
                    <div>
                    <div style={{display:'flex',gap:8}}>
                      <button onClick={() => !locked && handleConfirm(order)} disabled={locked}
                        style={{flex:1,background:locked?'var(--surface2)':'rgba(16,185,129,0.1)',color:locked?'var(--text3)':'#34d399',border:'1px solid '+(locked?'var(--border2)':'rgba(16,185,129,0.2)'),borderRadius:8,padding:'10px',fontSize:13,fontWeight:500,cursor:locked?'not-allowed':'pointer',fontFamily:'inherit'}}>
                        {locked ? `Release available in ${mins}:${String(secs).padStart(2,'0')}` : '✓ Received — Release Payment'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openDisputeModal(order, hasDownloadedVault)}
                        title={hasDownloadedVault ? 'Report Corrupted / Mismatched File' : 'Open Order Dispute'}
                        style={{background:'rgba(239,68,68,0.08)',color:'#f87171',border:'1px solid rgba(239,68,68,0.15)',borderRadius:8,padding:'10px 14px',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit',whiteSpace:'nowrap'}}
                      >
                        {hasDownloadedVault ? '⚠ Report File Issue' : '⚠ Dispute'}
                      </button>
                    </div>
                    {locked && <div style={{fontSize:11,color:'var(--text3)',marginTop:6,textAlign:'center'}}>XRPL escrow requires a short hold before release. This protects both sides.</div>}
                    {hasDownloadedVault ? (
                      <div style={{width:'100%',marginTop:8,fontSize:11,color:'var(--text3)',textAlign:'center'}}>
                        ✓ Vault archive downloaded — direct non-delivery reclaim is disabled. If the file is corrupted or mismatched, use <b>⚠ Report File Issue</b> above.
                      </div>
                    ) : (
                      <button onClick={() => { xhConfirm('Reclaim your funds? This only works after the escrow hold period (if the seller never delivered).', { confirmText: 'Reclaim' }).then(ok => { if(ok) handleReclaim(order); }); }}
                        style={{width:'100%',marginTop:8,background:'transparent',color:'var(--text3)',border:'none',fontSize:11,cursor:'pointer',textDecoration:'underline'}}>
                        Seller didn&apos;t deliver? Reclaim your funds
                      </button>
                    )}
                    </div>
                    );
                  })()}
                  {order.status==='refund_approved' && role==='buyer' && (
                    <div style={{background:'rgba(239,68,68,0.06)',border:'1px solid rgba(239,68,68,0.2)',borderRadius:8,padding:'12px 14px'}}>
                      <div style={{fontSize:13,fontWeight:600,color:'var(--text)',marginBottom:8}}>Refund approved by support</div>
                      <div style={{fontSize:12,color:'var(--text3)',marginBottom:10}}>Reclaim your escrowed funds back to your wallet. Available once the on-chain hold period passes.</div>
                      <button onClick={() => handleReclaim(order)} style={{width:'100%',background:'var(--accent)',color:'#fff',border:'none',borderRadius:8,padding:'10px',fontSize:13,fontWeight:600,cursor:'pointer'}}>Reclaim refund to wallet</button>
                    </div>
                  )}
                  {order.status==='release_approved' && role==='buyer' && (
                    <div style={{background:'rgba(16,185,129,0.06)',border:'1px solid rgba(16,185,129,0.2)',borderRadius:8,padding:'12px 14px',marginBottom:8}}>
                      <div style={{fontSize:13,fontWeight:600,color:'var(--text)',marginBottom:4}}>Escrow release approved</div>
                      <div style={{fontSize:12,color:'var(--text3)'}}>
                        {order.has_resolved_dispute
                          ? 'Support resolved the dispute and approved payout release to the seller.'
                          : order.buyer_confirmed_at
                          ? 'You confirmed receipt — awaiting the seller or on-chain relayer to complete EscrowFinish.'
                          : 'The 24h buyer protection window cleared with no disputes — awaiting final on-chain EscrowFinish settlement.'}
                      </div>
                    </div>
                  )}
                  {order.status==='release_approved' && role==='seller' && (
                    <div style={{background:'rgba(16,185,129,0.06)',border:'1px solid rgba(16,185,129,0.25)',borderRadius:10,padding:'13px 14px'}}>
                      <div style={{fontSize:13,fontWeight:700,color:'var(--text)',marginBottom:6}}>
                        {order.has_resolved_dispute
                          ? '✓ Dispute resolved in your favour — Funds ready for on-chain release'
                          : order.buyer_confirmed_at
                          ? '✓ Buyer confirmed receipt — Funds ready for on-chain release'
                          : `${order.is_digital === false ? '72h' : '24h'} protection window cleared with no disputes — Funds ready for on-chain release`}
                      </div>
                      <div style={{fontSize:12,color:'var(--text3)',marginBottom:10,lineHeight:1.45}}>
                        Sign <code>EscrowFinish</code> in Xaman, Crossmark, or GemWallet to settle the escrowed <b>{Number(order.seller_receives_xrp||order.total_xrp).toFixed(2)} {order.currency || 'XRP'}</b> directly into your wallet on the XRP Ledger.
                      </div>
                      <button onClick={() => handleClaim(order)} style={{width:'100%',background:'linear-gradient(135deg,#10b981,#059669)',color:'#fff',border:'none',borderRadius:8,padding:'10px 14px',fontSize:13,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>
                        Release / Claim Funds to Wallet (On-Chain)
                      </button>
                    </div>
                  )}
                  {order.status==='refunded' && (
                    <div style={{background:'rgba(16,185,129,0.08)',border:'1px solid rgba(16,185,129,0.2)',borderRadius:8,padding:'12px',textAlign:'center',fontSize:13,fontWeight:600,color:'#34d399'}}>Refund completed</div>
                  )}
                  {order.status==='completed' && <div style={{background:'rgba(16,185,129,0.08)',border:'1px solid rgba(16,185,129,0.2)',borderRadius:8,padding:'12px',textAlign:'center',fontSize:13,fontWeight:600,color:'#34d399'}}>✓ Transaction completed!</div>}
                  {order.status==='completed' && role==='buyer' && (() => {
                    const st = reviewState[order.id] || {};
                    if (st.done) return <div style={{marginTop:10,fontSize:12,color:'var(--text3)',textAlign:'center'}}>★ Thanks for your review!</div>;
                    return (
                      <div style={{marginTop:10,background:'var(--surface2)',border:'1px solid var(--border)',borderRadius:10,padding:14}}>
                        <div style={{fontSize:13,fontWeight:600,color:'var(--text)',marginBottom:8}}>Rate this seller</div>
                        <div style={{display:'flex',gap:4,marginBottom:10}}>
                          {[1,2,3,4,5].map(n => (
                            <button key={n} onClick={()=>setReviewState(s=>({...s,[order.id]:{...st,rating:n,error:null}}))}
                              style={{background:'none',border:'none',cursor:'pointer',fontSize:24,lineHeight:1,padding:0,color:(st.rating||0)>=n?'#fbbf24':'var(--border2)'}}>★</button>
                          ))}
                        </div>
                        <textarea value={st.comment||''} onChange={e=>setReviewState(s=>({...s,[order.id]:{...st,comment:e.target.value}}))}
                          placeholder="Optional comment…" rows={2}
                          style={{width:'100%',background:'var(--bg)',border:'1px solid var(--border2)',borderRadius:8,padding:'8px 10px',color:'var(--text)',fontSize:13,boxSizing:'border-box',resize:'vertical',marginBottom:8,fontFamily:'inherit'}}/>
                        {st.error && <div style={{fontSize:12,color:'#f87171',marginBottom:8}}>{st.error}</div>}
                        <button onClick={()=>submitReview(order.id)} style={{width:'100%',background:'var(--accent)',color:'#fff',border:'none',borderRadius:8,padding:'9px',fontSize:13,fontWeight:600,cursor:'pointer'}}>Submit review</button>
                      </div>
                    );
                  })()}
                  {role==='seller' && (order.status==='escrow_locked'||order.status==='in_escrow'||order.status==='delivered') && (() => {
                    const pw = protectionWindowInfo(order);
                    return (
                    <div style={{background:'rgba(59,130,246,0.06)',border:'1px solid rgba(59,130,246,0.2)',borderRadius:10,padding:'12px 14px',fontSize:13,color:'var(--text2)'}}>
                      <div style={{fontWeight:700,color:'var(--text)',marginBottom:4}}>💰 Buyer paid — funds secured in conditioned XRPL escrow</div>
                      <div style={{fontSize:12,color:pw.cleared ? '#10b981' : '#3b82f6',fontWeight:600,marginBottom:8,fontFamily:'monospace'}}>
                        {pw.cleared
                          ? `✓ ${pw.windowHours}h Protection Window Cleared (No Disputes) — Ready for on-chain release`
                          : pw.awaitingDelivery
                          ? `⏱️ ${pw.windowHours}h Buyer Protection Window starts once marked delivered`
                          : `⏱️ ${pw.windowHours}h Buyer Protection Window: ${pw.label} remaining`}
                        {(order.downloaded_at || order.buyer_downloaded_at) && ` · ✓ Buyer downloaded vault (${new Date(order.downloaded_at || order.buyer_downloaded_at).toLocaleTimeString()})`}
                      </div>
                      {order.status==='delivered' ? (
                        <div style={{marginBottom:10}}>
                          {pw.cleared
                            ? `The ${pw.windowHours}h buyer protection window has cleared with no disputes. Release or claim ${Number(order.seller_receives_xrp||order.total_xrp).toFixed(2)} ${order.currency || 'XRP'} to your wallet on-chain below.`
                            : `Delivered — buyer can release payment immediately, or funds approve automatically for on-chain release once the ${pw.windowHours}h protection window clears with no dispute.`}
                        </div>
                      ) : (<>
                        <div style={{marginBottom:10}}>Deliver the item to the buyer, or wait for the buyer to confirm receipt / complete the {pw.windowHours}h protection window to settle {Number(order.seller_receives_xrp||order.total_xrp).toFixed(2)} {order.currency || 'XRP'} on-chain.</div>
                        <button onClick={() => handleDeliver(order)} disabled={delivering===order.id} style={{width:'100%',background:delivering===order.id?'var(--surface2)':'var(--accent)',color:'#fff',border:'none',borderRadius:8,padding:'10px',fontSize:13,fontWeight:600,cursor:delivering===order.id?'default':'pointer',fontFamily:'inherit',marginBottom:8}}>
                          {delivering===order.id ? 'Marking...' : 'Mark as delivered'}
                        </button>
                      </>)}
                      <button
                        type="button"
                        onClick={() => handleAutoRelease(order)}
                        disabled={autoReleasingId === order.id || !pw.cleared}
                        style={{
                          width:'100%',
                          background: pw.cleared ? 'rgba(16,185,129,0.16)' : 'var(--surface2)',
                          color: pw.cleared ? '#10b981' : 'var(--text3)',
                          border: pw.cleared ? '1px solid rgba(16,185,129,0.4)' : '1px solid var(--border2)',
                          borderRadius:8,
                          padding:'10px 12px',
                          fontSize:12.5,
                          fontWeight:700,
                          cursor:(autoReleasingId === order.id || !pw.cleared) ? 'not-allowed' : 'pointer',
                          fontFamily:'inherit',
                        }}
                      >
                        {autoReleasingId === order.id
                          ? 'Settling Escrow On-Chain…'
                          : pw.cleared
                          ? '🔓 Release / Claim Funds to Wallet (On-Chain)'
                          : pw.awaitingDelivery
                          ? `⏳ Mark Delivered to Start ${pw.windowHours}h Protection Window`
                          : `⏳ ${pw.windowHours}h Protection Window Active (${pw.label} left)`}
                      </button>
                    </div>
                    );
                  })()}
                  {role==='seller' && order.status==='pending' && (
                    <div style={{background:'var(--surface2)',border:'1px solid var(--border)',borderRadius:8,padding:'12px 14px',fontSize:13,color:'var(--text3)'}}>Waiting for the buyer to lock payment in escrow.</div>
                  )}
                  {role==='seller' && order.status==='completed' && (
                    <div style={{fontSize:12,color:'var(--text3)',marginTop:4,textAlign:'center'}}>Funds released to your wallet 🎉</div>
                  )}
                  {role==='buyer' && ['escrow_locked','delivered','release_approved','completed'].includes(order.status) && Boolean(order.escrow_tx_hash) && (
                    <div style={{marginTop:12,background:'rgba(32,128,245,0.06)',border:'1px solid rgba(32,128,245,0.28)',borderRadius:10,padding:14}}>
                      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:8,marginBottom:8}}>
                        <div style={{fontSize:13,fontWeight:700,color:'var(--text)',display:'flex',alignItems:'center',gap:6}}>
                          <span>🔐 Encrypted Creator Asset Vault</span>
                        </div>
                        <span style={{fontSize:11,fontFamily:'monospace',color:'#10b981',fontWeight:600}}>
                          ⏱️ 24h Buyer Protection Window: Release anytime or report corrupted files within 24h
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadVault(order)}
                        disabled={downloadingId === order.id}
                        style={{
                          width:'100%',
                          background:'#2080F5',
                          color:'#fff',
                          border:'1px solid #60a5fa',
                          borderRadius:9,
                          padding:'11px 16px',
                          fontSize:13.5,
                          fontWeight:700,
                          cursor:'pointer',
                          display:'flex',
                          alignItems:'center',
                          justifyContent:'center',
                          gap:8,
                          marginBottom: (downloadLog[order.id] || order.downloaded_at || order.buyer_downloaded_at) ? 10 : 0,
                        }}
                      >
                        {downloadingId === order.id ? '⏳ Verifying SHA-256 & Unlocking Vault…' : '📥 Download Encrypted Asset Vault'}
                      </button>
                      {(downloadLog[order.id] || order.downloaded_at || order.buyer_downloaded_at) && (
                        <div style={{background:'rgba(16,185,129,0.12)',border:'1px solid rgba(16,185,129,0.35)',borderRadius:8,padding:'8px 12px',fontSize:11.5,color:'#10b981',fontFamily:'monospace',fontWeight:700,display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:6}}>
                          <span>✓ Download Logged &amp; SHA-256 Verified</span>
                          <span>{new Date((downloadLog[order.id] && downloadLog[order.id].downloadedAt) || order.downloaded_at || order.buyer_downloaded_at).toLocaleString()}</span>
                        </div>
                      )}
                      {delivery[order.id] && delivery[order.id].unlocked && isRealCreatorNote(delivery[order.id].content) && (
                        <div style={{marginTop:10}}>
                          <div style={{fontSize:10.5,color:'var(--text3)',marginBottom:4,textTransform:'uppercase',letterSpacing:'0.04em',fontWeight:700}}>License / Creator Notes</div>
                          <div style={{display:'flex',gap:8,alignItems:'stretch'}}>
                            <pre style={{flex:1,margin:0,background:'var(--bg)',border:'1px solid var(--border2)',borderRadius:8,padding:'9px 11px',fontSize:12,color:'var(--text)',fontFamily:'monospace',whiteSpace:'pre-wrap',wordBreak:'break-all'}}>{delivery[order.id].content}</pre>
                            <button type="button" onClick={()=>navigator.clipboard.writeText(delivery[order.id].content)} style={{background:'var(--accent)',color:'#fff',border:'none',borderRadius:8,padding:'0 12px',fontSize:11.5,fontWeight:600,cursor:'pointer'}}>Copy</button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
