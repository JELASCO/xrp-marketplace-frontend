'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { api } from '../lib/api';
import ListingCard from '../components/ListingCard';
import { useAuthStore } from '../lib/store';
import XummLoginModal from '../components/XummLoginModal';
import { useXrpPrice } from '../lib/xrpPrice';
import { sanitizeImageUrl } from '../lib/sanitizeUrl';

const CATS = [
  {key:'graphics',label:'3D & Design',emoji:'🎨',sub:'3D models · shaders · textures'},
  {key:'templates',label:'Templates & UI',emoji:'🧩',sub:'Figma · Next.js · UI kits'},
  {key:'software',label:'Software & Tools',emoji:'💻',sub:'plugins · indie tools · scripts'},
  {key:'education',label:'Education',emoji:'🎓',sub:'courses · guides · resources'},
  {key:'prompts',label:'Prompts',emoji:'✨',sub:'AI workflows · LUTs · presets'},
  {key:'audio',label:'Audio',emoji:'🎵',sub:'SFX · synth packs · loops'},
  {key:'games',label:'Games',emoji:'🎮',sub:'game assets · keys · items'},
];

const CAT_ICONS = {
  graphics: <svg viewBox="0 0 24 24"><path d="M12 21a9 9 0 1 1 9-9c0 2-1.5 3-3 3h-2a2 2 0 0 0-2 2c0 1 .5 1.5.5 2.5S13.5 21 12 21Z"/><circle cx="7.5" cy="11" r=".6"/><circle cx="10.5" cy="7.5" r=".6"/><circle cx="15" cy="8" r=".6"/></svg>,
  templates: <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>,
  software: <svg viewBox="0 0 24 24"><path d="m8 9-3 3 3 3M16 9l3 3-3 3M13 7l-2 10"/></svg>,
  education: <svg viewBox="0 0 24 24"><path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>,
  prompts: <svg viewBox="0 0 24 24"><path d="m12 3 1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3Z"/></svg>,
  audio: <svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>,
  games: <svg viewBox="0 0 24 24"><path d="M6 11h4M8 9v4M15 10h.01M18 12h.01M17.3 5H6.7a4.7 4.7 0 0 0-4.6 5.6l1 5.3A2.6 2.6 0 0 0 7.7 17l1.6-2h5.4l1.6 2a2.6 2.6 0 0 0 4.6-1.1l1-5.3A4.7 4.7 0 0 0 17.3 5Z"/></svg>,
  accounts: <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/></svg>,
  other: <svg viewBox="0 0 24 24"><path d="M21 8 12 3 3 8v8l9 5 9-5V8ZM3 8l9 5m0 0 9-5m-9 5v8"/></svg>,
};

function SkeletonCard({h=130}) {
  return (
    <div style={{background:'var(--xh-surface)',border:'1px solid var(--xh-border)',borderRadius:12,overflow:'hidden'}}>
      <div style={{height:h,background:'var(--xh-surface2)',animation:'xhpulse 1.5s ease-in-out infinite'}}/>
      <div style={{padding:'12px 14px'}}>
        <div style={{height:13,background:'var(--xh-surface2)',borderRadius:6,marginBottom:8,animation:'xhpulse 1.5s ease-in-out infinite'}}/>
        <div style={{height:11,background:'var(--xh-surface2)',borderRadius:6,width:'60%',animation:'xhpulse 1.5s ease-in-out infinite'}}/>
      </div>
    </div>
  );
}

export default function HomePage() {
  const [theme, setTheme] = useState('light');
  useEffect(() => {
    try {
      const t = localStorage.getItem('xrph-theme');
      if (t === 'light' || t === 'dark') setTheme(t);
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem('xrph-theme', theme); } catch {}
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);
  const dark = theme === 'dark';

  const [stats, setStats] = useState(null);
  const [heroQ, setHeroQ] = useState('');
  const [showLogin, setShowLogin] = useState(false);
  useEffect(() => {
    fetch('/api/stats').then(r=>r.json()).then(setStats).catch(()=>{});
  }, []);

  const { price: xrpPrice, change: xrpChange } = useXrpPrice();

  // Live ledger sequence — approximate client-side tick (~3.9s/ledger).
  // For exact values, expose `currentLedger` from the backend XRPL client via /api/stats.
  const [ledgerSeq, setLedgerSeq] = useState(null);
  const [ledgerClose, setLedgerClose] = useState(3.9);
  useEffect(() => {
    let seed = 106200000 + Math.floor((Date.now() / 1000 - 1781222400) / 3.9);
    if (Number.isFinite(seed) && seed > 90000000) setLedgerSeq(seed);
    let ws, alive = true, retry = null, lastCloseTs = null;
    const connect = () => {
      try { ws = new WebSocket('wss://s1.ripple.com'); } catch (e) { return; }
      ws.onopen = () => { try { ws.send(JSON.stringify({ id: 1, command: 'subscribe', streams: ['ledger'] })); } catch (e) {} };
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        let idx = null;
        if (m.type === 'ledgerClosed') idx = m.ledger_index;
        else if (m.result && m.result.ledger_index) idx = m.result.ledger_index;
        else if (m.result && m.result.validated_ledger) idx = m.result.validated_ledger.seq;
        if (idx) {
          setLedgerSeq(idx);
          const now = Date.now();
          if (lastCloseTs) setLedgerClose(+Math.min(9, Math.max(2, (now - lastCloseTs) / 1000)).toFixed(1));
          lastCloseTs = now;
        }
      };
      ws.onclose = () => { if (alive) retry = setTimeout(connect, 4000); };
      ws.onerror = () => { try { ws.close(); } catch (e) {} };
    };
    connect();
    return () => { alive = false; if (retry) clearTimeout(retry); try { if (ws) ws.close(); } catch (e) {} };
  }, []);

  // Recent escrow activity — live from the ledger via GET /api/activity.
  // Returns [{ kind:'created'|'released', xrp:Number, at:ISOString }]. Degrades to
  // empty (price/ledger/fee still scroll) if the endpoint isn't deployed yet.
  const [feed, setFeed] = useState([]);
  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/activity')
      .then(r => r.ok ? r.json() : [])
      .then(d => { if (alive && Array.isArray(d)) setFeed(d.slice(0, 6)); })
      .catch(() => {});
    load();
    const t = setInterval(load, 15000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const user = useAuthStore(s=>s.user);
  const [listings,setListings] = useState([]);
  const [featured,setFeatured] = useState([]);
  const [proStores,setProStores] = useState([]);
  const [loading,setLoading] = useState(true);

  useEffect(()=>{
    setLoading(true);
    api.listings.list({sort:'created_at',limit:8}).then(setListings).catch(()=>setListings([])).finally(()=>setLoading(false));
    api.stores.list().then(s => { if (Array.isArray(s) && s.length) setProStores(s.slice(0, 6)); }).catch(()=>{});
  },[]);

  useEffect(()=>{
    api.listings.list({limit:24}).then(items=>{
      const now = Date.now();
      const f = (Array.isArray(items)?items:[]).filter(l =>
        l.is_featured && l.featured_until && new Date(l.featured_until).getTime() > now && l.status === 'active'
      ).slice(0,3);
      setFeatured(f);
    }).catch(()=>{});
  },[]);

  const fmtNum = n => (n||0).toLocaleString('en-US');
  const fmtXrp = n => n > 999 ? (n/1000).toFixed(1)+'k' : Math.round(n||0).toString();

  const tickerItems = () => {
    const M = '#9db4da', V = '#eaf2ff', G = '#34d399', R = '#f87171';
    const grp = n => n.toLocaleString('en-US').replace(/,/g, '\u2009'); // thin-space grouping
    const amt = n => (+n).toLocaleString('en-US', { maximumFractionDigits: 2 });
    const ago = ts => { const s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000); if (s < 60) return 'just now'; const m = Math.floor(s / 60); return m < 60 ? m + ' min ago' : Math.floor(m / 60) + 'h ago'; };
    const out = [
      <span key="px"><span style={{color:M}}>XRP/USD </span><span style={{color:V,fontWeight:600}}>${xrpPrice ? xrpPrice.toFixed(4) : '—'}</span>{xrpChange != null && <span style={{color: xrpChange >= 0 ? G : R, marginLeft:6}}>{xrpChange >= 0 ? '▲' : '▼'}{Math.abs(xrpChange).toFixed(1)}%</span>}</span>,
    ];
    listings.slice(0,5).forEach((l, i) => out.push(
      <span key={'nl' + i}><span style={{color:M}}>NEW LISTING </span><span style={{color:V,fontWeight:600}}>{l.title}</span><span style={{color:M}}> · {Number(l.price_xrp).toLocaleString('en-US')} XRP</span></span>
    ));
    feed.filter(e => e.kind === 'released').forEach((e, i) => out.push(
      <span key={'sold' + i}><span style={{color:M}}>SOLD </span><span style={{color:V,fontWeight:600}}>{amt(e.xrp)} </span><span style={{color:G}}>XRP</span><span style={{color:M}}> · {ago(e.at)}</span></span>
    ));
    out.push(<span key="lg"><span style={{color:M}}>LEDGER </span><span style={{color:V,fontWeight:600}}>#{ledgerSeq ? grp(ledgerSeq) : '—'} </span><span style={{color:M}}>closed in {ledgerClose}s</span></span>);;
    return out;
  };

  return (
    <div className="xh-home">{showLogin && <XummLoginModal onClose={()=>setShowLogin(false)} />}
      <style>{`
        html[data-theme="light"]{
          --xh-bg:#F1F6FC; --xh-bg2:#E7EFFA; --xh-surface:#F7FAFE; --xh-surface2:#EAF1FB;
          --xh-text:#0A2342; --xh-text2:#3D5A80; --xh-text3:#7C92B2;
          --xh-border:rgba(10,35,66,.13); --xh-border2:rgba(10,35,66,.20); --xh-tint:#EAF1FB;
          --xh-accent:#2080F5; --xh-accent2:#2F8BFF;
        }
        html[data-theme="light"] body{ background:#FFFFFF !important; color:#0A1628 !important; }
        html[data-theme="dark"]{
          --xh-bg:#0A0E1A; --xh-bg2:#111827; --xh-surface:#151B2C; --xh-surface2:#1C2438;
          --xh-text:#F1F5F9; --xh-text2:#CBD5E1; --xh-text3:#94A3B8;
          --xh-border:#1F2937; --xh-border2:#2A3548; --xh-tint:rgba(255,255,255,0.04);
          --xh-accent:#3B82F6; --xh-accent2:#60A5FA;
        }
        html[data-theme="dark"] body{ background:#0A0E1A !important; color:#F1F5F9 !important; }
        @keyframes xhpulse{0%,100%{opacity:1}50%{opacity:.5}}
        .xh-btn-primary{background:var(--xh-accent);color:#fff;border:none;border-radius:10px;padding:13px 28px;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:transform .15s,box-shadow .15s;box-shadow:0 4px 14px rgba(21,114,232,0.25)}
        .xh-btn-primary:hover{transform:translateY(-1px);box-shadow:0 6px 18px rgba(21,114,232,0.35)}
        .xh-btn-secondary{background:var(--xh-surface);color:var(--xh-text);border:1px solid var(--xh-border2);border-radius:10px;padding:13px 28px;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:background .15s}
        .xh-btn-secondary:hover{background:var(--xh-surface2)}
        .xh-pill{display:inline-flex;align-items:center;gap:6px;padding:9px 18px;border-radius:22px;font-size:13.5px;font-weight:500;background:var(--xh-surface);color:var(--xh-text2);border:1px solid var(--xh-border);text-decoration:none;white-space:nowrap;transition:border-color .15s,color .15s}
        .xh-pill:hover{border-color:var(--xh-accent);color:var(--xh-text)}
        .xh-display{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Inter',sans-serif}
        .xh-mono{font-family:'DM Mono',monospace}
        .xh-faq{background:var(--xh-surface);border:1px solid var(--xh-border);border-radius:12px;overflow:hidden;margin-bottom:10px;box-shadow:0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)}
        .xh-faq summary{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:16px 20px;font-weight:600;font-size:14.5px;cursor:pointer;list-style:none;color:var(--xh-text)}
        .xh-faq summary::-webkit-details-marker{display:none}
        .xh-faq summary:hover{background:var(--xh-bg2)}
        .xh-faq[open] summary:hover{background:transparent}
        .xh-pm{flex:none;width:22px;height:22px;border-radius:7px;background:var(--xh-bg2);display:grid;place-items:center;color:var(--xh-text2);transition:transform .18s,background .18s}
        .xh-pm svg{width:14px;height:14px}
        .xh-faq[open] .xh-pm{background:var(--xh-accent);color:#fff;transform:rotate(135deg)}
        .xh-faq[open] .xh-pm svg{stroke:#fff}
        .xh-faq .xh-a{padding:0 20px 18px;font-size:13.5px;color:var(--xh-text2);line-height:1.62}
        .xh-faq .xh-a code{font-family:ui-monospace,monospace;font-size:12.5px;background:var(--xh-bg2);padding:1px 6px;border-radius:5px;color:var(--xh-accent)}
        .xh-faq .xh-a a{color:var(--xh-accent);font-weight:600}
        @keyframes xhsail{0%,12%{left:24px;transform:translateY(0) rotate(-3deg)}26%{transform:translateY(-2px) rotate(3deg)}40%,55%{left:calc(50% - 9px);transform:translateY(-1px) rotate(-2deg)}70%{transform:translateY(-2px) rotate(3deg)}85%,100%{left:calc(100% - 44px);transform:translateY(0) rotate(0deg)}}
        @keyframes xhdrift{from{transform:translateX(0)}to{transform:translateX(-50%)}}
        .xh-hero-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:44px;align-items:center;padding:48px 0 44px}
        .xh-hero-grid > *{min-width:0;max-width:100%}
        .xh-chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;max-width:100%}
        .xh-chips a{font-size:12.5px;font-weight:500;color:var(--xh-text2);border:1px solid var(--xh-border);border-radius:999px;padding:6px 13px;background:var(--xh-surface);text-decoration:none;transition:all .15s;white-space:nowrap;flex-shrink:0}
        .xh-chips a:hover{color:var(--xh-accent);border-color:var(--xh-accent)}
        .xh-escrow{--ec-bg:#fff;--ec-fg:#3D5A80;--ec-ink:#0A1628;--ec-sub:#3D5A80;--ec-mut:#7C92B2;--ec-line:rgba(10,35,66,.18);--ec-border:1px solid rgba(10,35,66,.12);--ec-shadow:0 1px 2px rgba(10,35,66,.05),0 24px 50px -24px rgba(10,35,66,.25);--ec-tile-bg:#EAF1FB;--ec-tile-bd:rgba(10,35,66,.12);--ec-tile-fg:#2080F5;--ec-done-bg:rgba(22,163,74,.12);--ec-done-bd:rgba(22,163,74,.30);--ec-done-fg:#16a34a;--ec-lbl:#7C92B2;--ec-lbl-b:#0A1628;--ec-sail:#000000;--ec-wave1:#d9e8fb;--ec-wave2:#c4dbf7;--ec-foot-bg:#F8FBFF;--ec-foot-bd:rgba(10,35,66,.12);--ec-foot-fg:#7C92B2;--ec-foot-link:#2080F5}
        html[data-theme="dark"] .xh-escrow{--ec-bg:#0b1b33;--ec-fg:#cfe0ff;--ec-ink:#fff;--ec-sub:#8fa6cc;--ec-mut:#7e96bf;--ec-line:#33507e;--ec-border:1px solid transparent;--ec-shadow:0 30px 60px -20px rgba(11,27,51,.45);--ec-tile-bg:#10264a;--ec-tile-bd:#2c4571;--ec-tile-fg:#7eb0ff;--ec-done-bg:rgba(16,185,129,.16);--ec-done-bd:rgba(16,185,129,.45);--ec-done-fg:#34d399;--ec-lbl:#aebfdd;--ec-lbl-b:#fff;--ec-sail:#bcd4ff;--ec-wave1:#10264a;--ec-wave2:#16335f;--ec-foot-bg:#091628;--ec-foot-bd:#21385f;--ec-foot-fg:#7e96bf;--ec-foot-link:#7e96bf}
        .xh-wave-1{fill:var(--ec-wave1)}.xh-wave-2{fill:var(--ec-wave2)}
        .xh-node{position:absolute;top:14px;width:46px;height:46px;border-radius:13px;display:flex;align-items:center;justify-content:center;background:var(--ec-tile-bg);border:1px solid var(--ec-tile-bd);transition:transform .2s,border-color .2s}
        .xh-node:hover{transform:translateY(-3px);border-color:var(--ec-tile-fg)}
        .xh-node svg{width:19px;height:19px;stroke:var(--ec-tile-fg);fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
        .xh-node.done{background:var(--ec-done-bg);border-color:var(--ec-done-bd)}
        .xh-node.done svg{stroke:var(--ec-done-fg)}
        .xh-node-label{position:absolute;top:70px;font-size:11.5px;color:var(--ec-lbl);width:120px;text-align:center;line-height:1.4}
        .xh-node-label b{display:block;color:var(--ec-lbl-b);font-weight:600;font-size:12px;margin-bottom:2px}
        .xh-cat-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:1fr;gap:14px;margin-bottom:40px}
        .xh-feat{grid-column:span 2}
        .xh-promo{grid-column:span 2;background:linear-gradient(135deg,#0A2342,#173A86);border-radius:14px;padding:20px;text-decoration:none;display:flex;flex-direction:column;justify-content:center;transition:all .18s ease;box-shadow:0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17);min-width:0}
        .xh-promo:hover{transform:translateY(-3px);box-shadow:0 18px 34px -16px rgba(10,35,66,.45)}
        .xh-cat{background:var(--xh-surface);border:1px solid var(--xh-border);border-radius:14px;padding:20px 16px;text-decoration:none;transition:all .18s ease;display:block;box-shadow:0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17);min-width:0}
        .xh-cat:hover{transform:translateY(-3px);border-color:var(--xh-accent);box-shadow:0 14px 28px -12px rgba(21,114,232,.25)}
        .xh-cat .ico{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;margin-bottom:13px;background:rgba(21,114,232,.10);color:var(--xh-accent);transition:all .18s}
        .xh-cat .ico svg{width:21px;height:21px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
        .xh-cat:hover .ico{background:var(--xh-accent);color:#fff;transform:scale(1.06)}
        .xh-ticker-in{animation:xhscroll 50s linear infinite}
        @keyframes xhscroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}
        @media (max-width:960px){
          .xh-hero-grid{grid-template-columns:minmax(0,1fr);gap:28px;padding:28px 0 32px}
          .xh-cat-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
          .xh-feat,.xh-promo{grid-column:span 2}
        }
        @media (max-width:768px){
          .xh-cat-grid{grid-template-columns:minmax(0,1fr);grid-auto-rows:auto;gap:12px}
          .xh-feat,.xh-promo{grid-column:span 1}
          .xh-chips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;padding-bottom:4px}
          .xh-chips::-webkit-scrollbar{display:none}
          .xh-escrow{padding:14px 16px 0 !important}
          .xh-node-label{width:92px;font-size:10.5px}
          .xh-node-label b{font-size:11px}
          .xh-node-label.lbl-left{left:0 !important;text-align:left}
          .xh-node-label.lbl-mid{left:calc(50% - 46px) !important}
          .xh-node-label.lbl-right{right:0 !important;text-align:right}
        }
        @media (prefers-reduced-motion:reduce){.xh-sail,.xh-wave-svg,.xh-ticker-in{animation:none !important}}
      `}
</style>

      {/* HERO — split: copy left, escrow waterline right */}
      <div className="xh-hero-grid">
        <div>
          <div className="xh-mono" style={{display:'inline-flex',alignItems:'center',gap:8,padding:'7px 14px',borderRadius:99,background:'var(--xh-tint)',border:'1px solid var(--xh-border)',fontSize:11.5,letterSpacing:'0.04em',fontWeight:600,color:'var(--xh-accent)',marginBottom:20,maxWidth:'100%',flexWrap:'wrap'}}>
            ⚓ 0% FEE · ON-CHAIN XRPL ESCROW
          </div>
          <h1 className="xh-display" style={{fontSize:'clamp(28px,4.6vw,50px)',fontWeight:800,letterSpacing:'-0.02em',lineHeight:1.12,color:'var(--xh-text)',marginBottom:16}}>
            The creator marketplace on the{' '}
            <span style={{background:'linear-gradient(90deg, var(--xh-accent) 0%, #38BDF8 100%)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>XRP Ledger</span>
          </h1>
          <p style={{fontSize:16,color:'var(--xh-text2)',maxWidth:520,marginBottom:24,lineHeight:1.55}}>
            3D models, shaders, UI templates, indie developer tools, audio packs, and digital goods — built for digital creators, 3D artists, UI designers, and indie builders. Every purchase is protected by non-custodial XRPL escrow with 0% platform fees.
          </p>
          <form onSubmit={(e)=>{e.preventDefault(); const t=heroQ.trim(); window.location.href='/listings'+(t?('?q='+encodeURIComponent(t)):'');}} style={{maxWidth:520,width:'100%',display:'flex',gap:8}}>
            <input value={heroQ} onChange={e=>setHeroQ(e.target.value)} placeholder="Search 3D shaders, UI kits, Blender assets, tools…" aria-label="Search listings" style={{flex:1,minWidth:0,height:48,borderRadius:12,border:'1px solid var(--xh-border)',background:'var(--xh-surface)',color:'var(--xh-text)',padding:'0 14px',fontSize:14.5,outline:'none'}} />
            <button type="submit" className="xh-btn-primary" style={{height:48,borderRadius:12,whiteSpace:'nowrap',padding:'0 20px'}}>Search</button>
          </form>
          <div className="xh-chips">
            <Link href="/listings">All</Link>
            {CATS.map(c => (
              <Link key={c.key} href={'/listings?category='+c.key}>{c.emoji} {c.label}</Link>
            ))}
          </div>
          <div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:22}}>
            <Link href="/listings" className="xh-btn-primary" style={{flex:'1 1 160px',padding:'13px 20px'}}>Browse marketplace</Link>
            {user ? (
              <Link href="/listings/new" style={{flex:'1 1 160px',background:'#2080F5',color:'#fff',border:'1px solid #60a5fa',boxShadow:'0 4px 14px rgba(32,128,245,0.35)',borderRadius:10,padding:'13px 20px',fontSize:14,fontWeight:700,textDecoration:'none',display:'inline-flex',alignItems:'center',justifyContent:'center',gap:6}}>+ List an item</Link>
            ) : (
              <button onClick={()=>setShowLogin(true)} style={{flex:'1 1 160px',background:'#2080F5',color:'#fff',border:'1px solid #60a5fa',boxShadow:'0 4px 14px rgba(32,128,245,0.35)',borderRadius:10,padding:'13px 20px',fontSize:14,fontWeight:700,cursor:'pointer',display:'inline-flex',alignItems:'center',justifyContent:'center',gap:6}}>+ List an item</button>
            )}
          </div>
        </div>

        {/* SIGNATURE: escrow waterline card (fixed dark — works in both themes) */}
        <aside aria-label="How escrow works" className="xh-escrow" style={{background:'var(--ec-bg)',borderRadius:20,padding:'14px 26px 0',color:'var(--ec-fg)',boxShadow:'var(--ec-shadow)',border:'var(--ec-border)',position:'relative',overflow:'hidden'}}>
          <div className="xh-display" style={{fontWeight:700,fontSize:17,color:'var(--ec-ink)',marginBottom:4}}>Every trade crosses the harbor</div>
          <div style={{fontSize:13,color:'var(--ec-sub)',marginBottom:9}}>Watch how your payment travels — start to finish, on-chain.</div>
          <div className="xh-mono" style={{display:'flex',justifyContent:'space-between',fontSize:10.5,letterSpacing:'0.08em',color:'var(--ec-mut)',padding:'0 4px'}}>
            <span>BUYER&nbsp;DOCK</span><span>SELLER&nbsp;DOCK</span>
          </div>
          <div style={{position:'relative',height:110,marginTop:6}}>
            <div style={{position:'absolute',top:36,left:16,right:16,height:2,background:'repeating-linear-gradient(90deg,var(--ec-line) 0 8px,transparent 8px 16px)'}}/>
            <div className="xh-node" style={{left:6}} title="EscrowCreate"><svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></div>
            <div className="xh-node" style={{left:'calc(50% - 23px)'}} title="Delivery"><svg viewBox="0 0 24 24"><path d="M21 8 12 3 3 8v8l9 5 9-5V8ZM3 8l9 5m0 0 9-5m-9 5v8"/></svg></div>
            <div className="xh-node done" style={{right:6}} title="EscrowFinish"><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg></div>
            <span className="xh-sail" aria-hidden="true" style={{position:'absolute',top:18,left:18,color:'var(--ec-sail)',filter:'drop-shadow(0 2px 4px rgba(11,27,51,.35))',animation:'xhsail 9s ease-in-out infinite'}}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M22 18H2a4 4 0 0 0 4 4h12a4 4 0 0 0 4-4Z"/><path d="M21 14 10 2 3 14h18Z"/><path d="M10 2v16"/></svg></span>
            <div className="xh-node-label lbl-left" style={{left:-22}}><b>Conditioned lock</b>PREIMAGE-SHA-256 escrow</div>
            <div className="xh-node-label lbl-mid" style={{left:'calc(50% - 60px)'}}><b>Vault unlocks</b>24h buyer protection</div>
            <div className="xh-node-label lbl-right" style={{right:-22}}><b>On-chain release</b>confirmed or undisputed</div>
          </div>
          <div style={{position:'relative',height:38,margin:'0 -26px'}}>
            <svg className="xh-wave-svg" style={{position:'absolute',bottom:0,left:0,width:'200%',height:38,animation:'xhdrift 12s linear infinite'}} viewBox="0 0 1200 54" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
              <path className="xh-wave-1" d="M0 30 Q 75 10 150 30 T 300 30 T 450 30 T 600 30 T 750 30 T 900 30 T 1050 30 T 1200 30 V54 H0 Z"/>
              <path className="xh-wave-2" d="M0 38 Q 75 22 150 38 T 300 38 T 450 38 T 600 38 T 750 38 T 900 38 T 1050 38 T 1200 38 V54 H0 Z" opacity=".8"/>
            </svg>
          </div>
          <div className="xh-mono" style={{display:'flex',justifyContent:'space-between',alignItems:'center',fontSize:11,color:'var(--ec-foot-fg)',borderTop:'1px solid var(--ec-foot-bd)',margin:'0 -26px',padding:'9px 26px',background:'var(--ec-foot-bg)',flexWrap:'wrap',gap:6}}>
            <span>XRPL ESCROW · <span style={{color:'#10b981'}}>NON-CUSTODIAL</span></span>
            <a href="#how-it-works" style={{color:'var(--ec-foot-link)',textDecoration:'none'}}>how it works ↓</a>
          </div>
        </aside>
      </div>

      {/* LIVE TICKER */}
      <div style={{background:'#0b1b33',overflow:'hidden',marginBottom:36,width:'100vw',maxWidth:'100vw',marginLeft:'calc(50% - 50vw)'}} aria-hidden="true">
        <div className="xh-mono xh-ticker-in" style={{display:'flex',gap:36,whiteSpace:'nowrap',padding:'11px 0 11px 24px',fontSize:12,letterSpacing:'.02em',color:'#9db4da',width:'max-content'}}>
          {(() => { const it = tickerItems(); const all=[...it,...it]; const kids=[]; all.forEach((node,i)=>{ kids.push(<span key={'i'+i} style={{display:'inline-flex',alignItems:'center'}}>{node}</span>); kids.push(<span key={'s'+i} style={{color:'#33507e'}}>·</span>); }); return kids; })()}
        </div>
      </div>

      {/* STATS BAR */}
      <div style={{background:'var(--xh-bg2)',border:'1px solid var(--xh-border)',borderRadius:14,padding:'22px 16px',boxShadow:'0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)',marginBottom:36,display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:12}}>
        {[
          ...((!stats || (stats.active_listings || 0) < 4) ? [ {v:'0%', l:'Listing fees'}, {v:'3–5s', l:'Settlement'}, {v:'XRPL', l:'Built on-chain'} ] : [ {v: fmtNum(stats.active_listings), l:'Active listings'}, {v: fmtNum(stats.items_traded), l:'Trades settled'}, {v: fmtNum(stats.total_users), l:'Traders'} ]),
          {v: '100%', l:'Escrow-protected', green:true},
        ].map((s,i)=>(
          <div key={i} style={{textAlign:'center',minWidth:0}}>
            <div style={{fontSize:24,fontWeight:800,letterSpacing:'-0.02em',color: s.green ? '#16A34A' : 'var(--xh-text)'}}>{s.v}</div>
            <div style={{fontSize:12,color:'var(--xh-text3)',marginTop:3}}>{s.l}</div>
          </div>
        ))}
      </div>

      {/* CATEGORY CARDS */}
      <div className="xh-cat-grid">
        {CATS.map((c,i)=>(
          <Link key={c.key} href={'/listings?category='+c.key} className={i===0?'xh-cat xh-feat':'xh-cat'}>
            <span className="ico">{CAT_ICONS[c.key]}</span>
            <span style={{display:'block',fontSize:i===0?20:14.5,fontWeight:600,color:'var(--xh-text)',marginBottom:3}}>{c.label}</span>
            <span className="xh-mono" style={{fontSize:11,color:'var(--xh-text3)'}}>{c.sub}</span>
          </Link>
        ))}
        <Link href="/listings/new" className="xh-promo">
          <span className="xh-mono" style={{fontSize:11,letterSpacing:'.1em',textTransform:'uppercase',color:'rgba(255,255,255,.8)',marginBottom:6}}>Got something to sell?</span>
          <span style={{fontSize:18,fontWeight:600,color:'#fff'}}>List your own item →</span>
        </Link>
      </div>

      {/* FEATURED */}
      {featured.length > 0 && (
        <div style={{marginBottom:40}}>
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap',marginBottom:16}}>
            <div>
              <div className="xh-mono" style={{display:'inline-flex',alignItems:'center',gap:6,fontSize:11,letterSpacing:'0.07em',color:'#f59e0b',fontWeight:600,marginBottom:5}}><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="m12 3.3 2.6 5.4 5.9.8-4.3 4.2 1 5.9L12 17l-5.2 2.6 1-5.9L3.5 9.5l5.9-.8z"/></svg> FEATURED · PINNED BY SELLERS</div>
              <span style={{display:'block',fontSize:22,fontWeight:700,color:'var(--xh-text)',letterSpacing:'-0.02em'}}>Today&rsquo;s catch</span>
            </div>
            <Link href="/listings" style={{fontSize:13,color:'var(--xh-accent)',textDecoration:'none',fontWeight:600,whiteSpace:'nowrap'}}>View all →</Link>
          </div>
          <div className="xh-catch-grid">
            {featured.map(l => <ListingCard key={l.id} listing={l}/>)}
          </div>
        </div>
      )}

      {/* LATEST */}
      {(() => {
        const featuredIds = new Set(featured.slice(0, 3).map(f => f.id));
        const freshListings = listings.filter(l => !featuredIds.has(l.id));
        return (
          <div style={{marginBottom:48}}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap',marginBottom:16}}>
              <span style={{fontSize:18,fontWeight:700,color:'var(--xh-text)'}}>Fresh off the boat</span>
              <Link href="/listings" style={{fontSize:13,color:'var(--xh-accent)',textDecoration:'none',fontWeight:600,whiteSpace:'nowrap'}}>Browse all →</Link>
            </div>
            {loading ? (
              <div className="xh-fresh-grid">
                {Array.from({length:8}).map((_,i)=><SkeletonCard key={i}/>)}
              </div>
            ) : freshListings.length===0 ? (
              <div style={{textAlign:'center',padding:'48px 20px',background:'rgba(21,114,232,0.04)',border:'1.5px dashed var(--xh-accent)',borderRadius:14}}>
                <div style={{fontSize:34,marginBottom:12}}>⚓</div>
                <div style={{fontSize:16,fontWeight:700,color:'var(--xh-text)',marginBottom:6}}>The harbor just opened</div>
                <div style={{fontSize:13,color:'var(--xh-text2)',marginBottom:16}}>Be one of the first creators on mainnet — 0% listing &amp; sales fees.</div>
                {user ? (<Link href="/listings/new" className="xh-btn-primary" style={{padding:'10px 22px',fontSize:13.5}}>+ List an item</Link>) : (<button onClick={()=>setShowLogin(true)} className="xh-btn-primary" style={{padding:'10px 22px',fontSize:13.5,border:'none',cursor:'pointer'}}>+ List an item</button>)}
              </div>
            ) : (
              <div className="xh-fresh-grid">
                {freshListings.slice(0,8).map(l => <ListingCard key={l.id} listing={l}/>)}{freshListings.length < 4 && (user ? <Link href="/listings/new" style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',textAlign:'center',gap:8,padding:'18px 14px',minHeight:215,border:'1.5px dashed var(--xh-border2, rgba(0,0,0,0.10))',borderRadius:14,background:'var(--xh-bg2, #fafbfc)',textDecoration:'none',cursor:'pointer'}}><div style={{width:40,height:40,borderRadius:12,background:'rgba(32,128,245,0.1)',color:'var(--xh-accent)',display:'grid',placeItems:'center',fontSize:22,fontWeight:300,lineHeight:1}}>+</div><div style={{fontSize:13.5,fontWeight:600,color:'var(--xh-text)'}}>List your item here</div><div style={{fontSize:11.5,color:'var(--xh-text3)',lineHeight:1.4}}>Few listings so far — be one of the first. 0 fees.</div></Link> : <div onClick={()=>setShowLogin(true)} style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',textAlign:'center',gap:8,padding:'18px 14px',minHeight:215,border:'1.5px dashed var(--xh-border2, rgba(0,0,0,0.10))',borderRadius:14,background:'var(--xh-bg2, #fafbfc)',textDecoration:'none',cursor:'pointer'}}><div style={{width:40,height:40,borderRadius:12,background:'rgba(32,128,245,0.1)',color:'var(--xh-accent)',display:'grid',placeItems:'center',fontSize:22,fontWeight:300,lineHeight:1}}>+</div><div style={{fontSize:13.5,fontWeight:600,color:'var(--xh-text)'}}>List your item here</div><div style={{fontSize:11.5,color:'var(--xh-text3)',lineHeight:1.4}}>Few listings so far — be one of the first. 0 fees.</div></div>)}
              </div>
            )}
          </div>
        );
      })()}

      {/* FOUNDING CREATOR LAUNCH CAMPAIGN BANNER */}
      <div
        onClick={() => { window.location.href = '/pro?claim=founding100'; }}
        style={{background:'linear-gradient(135deg, #0b1b33 0%, #1e3a8a 60%, #b45309 100%)',border:'1.5px solid rgba(245,158,11,0.55)',borderRadius:16,padding:'18px 20px',marginBottom:24,display:'flex',alignItems:'center',justifyContent:'space-between',gap:14,flexWrap:'wrap',boxShadow:'0 12px 30px -12px rgba(11,27,51,0.35)',minWidth:0,cursor:'pointer'}}
      >
        <div style={{display:'flex',alignItems:'flex-start',gap:12,flex:'1 1 240px',minWidth:0}}>
          <span style={{fontSize:26,lineHeight:1,flexShrink:0}}>🚀</span>
          <div style={{minWidth:0}}>
            <div className="xh-mono" style={{fontSize:10.5,fontWeight:800,letterSpacing:'0.06em',color:'#fbbf24',textTransform:'uppercase',marginBottom:3,overflowWrap:'anywhere'}}>FOUNDING 100 CREATORS LAUNCH CAMPAIGN</div>
            <div style={{fontSize:14.5,fontWeight:700,color:'#ffffff',lineHeight:1.4,overflowWrap:'anywhere'}}>
              Founding 100 Creators Promo: First 100 verified creators get 30 days of Pro + Featured Storefront placement for 0 XRP
            </div>
          </div>
        </div>
        <Link
          href="/pro?claim=founding100"
          onClick={(e) => e.stopPropagation()}
          style={{background:'#f59e0b',color:'#0b1b33',padding:'10px 18px',borderRadius:10,fontSize:13.5,fontWeight:800,textDecoration:'none',whiteSpace:'nowrap',boxShadow:'0 4px 12px rgba(245,158,11,0.35)'}}
        >
          Claim Free Pro →
        </Link>
      </div>

      {/* VERIFIED PRO STORES & TRUSTED CAPTAINS */}
      <div id="stores" style={{marginBottom:36,scrollMarginTop:76}}>
        <div className="xh-mono" style={{fontSize:11,letterSpacing:'0.08em',color:'#f59e0b',fontWeight:700,marginBottom:8,display:'flex',alignItems:'center',gap:7}}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="m12 3.3 2.6 5.4 5.9.8-4.3 4.2 1 5.9L12 17l-5.2 2.6 1-5.9L3.5 9.5l5.9-.8z"/></svg>
          VERIFIED PRO STORES · OFFICIAL DOCKS
        </div>
        <div style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between',gap:16,marginBottom:20,flexWrap:'wrap'}}>
          <div>
            <h2 className="xh-display" style={{fontSize:26,fontWeight:700,color:'var(--xh-text)',letterSpacing:'-0.02em',lineHeight:1.15}}>The harbor&rsquo;s verified Pro storefronts</h2>
            <p style={{fontSize:14,color:'var(--xh-text2)',marginTop:6,maxWidth:560}}>Custom branded docks operated by verified Pro members — featuring live announcements, pinned spotlights, and instant XRPL escrow.</p>
          </div>
          <div style={{display:'flex',alignItems:'center',gap:16,flexWrap:'wrap'}}>
            <Link href="/stores" style={{fontSize:13.5,fontWeight:600,color:'var(--xh-text2)',textDecoration:'none',whiteSpace:'nowrap',display:'inline-flex',alignItems:'center',gap:5}}>
              Browse all stores →
            </Link>
            <Link href="/pro" style={{fontSize:13.5,fontWeight:600,color:'var(--xh-accent)',textDecoration:'none',whiteSpace:'nowrap',display:'inline-flex',alignItems:'center',gap:6}}>Open your Pro Store <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></Link>
          </div>
        </div>
        <div className="xh-stores-grid">
          {(proStores.length > 0 ? proStores : [
            {
              handle: 'aether-forge',
              name: 'AetherForge 3D & Shaders',
              tagline: 'Production-ready Blender 4.2 shaders, Godot/Unity VFX & indie game asset packs',
              announcement: '🟢 v2.4 Cyberpunk Shader Pack is live — enter code HARBOR10 at checkout for an instant 10% creator discount!',
              accentColor: '#3b82f6',
              bannerUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1400&q=80',
              sellerUsername: 'aether_forge',
              sellerRating: 4.95,
              sellerTotalSales: 84,
              activeListingsCount: 3
            },
            {
              handle: 'prism-ui',
              name: 'Prism UI & Design Systems',
              tagline: 'Figma design systems, 3D glassmorphic icon kits & AI visual prompt libraries',
              announcement: '⚡ Instant Vault Delivery — use code PRISM15 or HARBOR10 at checkout for up to 15% off any design system!',
              accentColor: '#10b981',
              bannerUrl: 'https://images.unsplash.com/photo-1581291518633-83b4ebd1d83e?auto=format&fit=crop&w=1400&q=80',
              sellerUsername: 'prism_ui',
              sellerRating: 4.98,
              sellerTotalSales: 164,
              activeListingsCount: 3
            },
            {
              handle: 'xrpl-labs',
              name: 'XRPL Labs & Boilerplates',
              tagline: 'Production Next.js + XRPL SaaS starter kits, TypeScript SDKs & DEX engines',
              announcement: '🔥 Next.js 15 + Xaman SaaS Starter v2.1 released — 0% buyer fee & instant source archive download!',
              accentColor: '#6366f1',
              bannerUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1400&q=80',
              sellerUsername: 'xrpl_labs',
              sellerRating: 4.92,
              sellerTotalSales: 96,
              activeListingsCount: 2
            }
          ]).map(st => {
            const sObj = st.store || st;
            const selObj = st.seller || {};
            const storeName = sObj.name || st.name || st.handle;
            const storeTagline = sObj.tagline || sObj.about || st.tagline || st.bio || 'Official verified Pro storefront on XRPHarbor.';
            const storeAnnouncement = sObj.announcement || st.announcement || '';
            const accent = sObj.accentColor || st.accentColor || '#2563eb';
            const rawBanner = sObj.bannerUrl || st.bannerUrl || '';
            const rawLogo = sObj.logoUrl || st.logoUrl || '';
            const safeBanner = rawBanner ? sanitizeImageUrl(rawBanner) : '';
            const safeLogo = rawLogo ? sanitizeImageUrl(rawLogo) : '';
            const initial = (storeName || selObj.username || st.sellerUsername || st.handle || '?').slice(0, 1).toUpperCase();
            const trades = selObj.total_sales != null ? selObj.total_sales : (st.sellerTotalSales != null ? st.sellerTotalSales : 0);
            const ratingVal = selObj.reputation_score || st.sellerRating;
            const rating = ratingVal ? Number(ratingVal).toFixed(1) : '5.0';
            const itemsCount = st.activeListingsCount != null ? st.activeListingsCount : '—';
            return (
              <Link key={st.handle} href={`/store/${st.handle}`} style={{background:'var(--xh-surface)',border:'1.5px solid rgba(245,158,11,0.32)',borderRadius:16,boxShadow:'0 1px 2px rgba(10,35,66,.06),0 12px 28px -8px rgba(10,35,66,.16)',overflow:'hidden',display:'flex',flexDirection:'column',textDecoration:'none',transition:'transform .18s,box-shadow .18s'}}>
                <div style={{height:76,background: safeBanner ? `linear-gradient(180deg, rgba(10,22,40,0.25) 0%, rgba(10,22,40,0.72) 100%), url(${safeBanner}) center/cover no-repeat` : `linear-gradient(135deg, #0A1628 0%, ${accent} 100%)`,position:'relative',display:'flex',alignItems:'flex-start',justifyContent:'space-between',padding:'10px 14px'}}>
                  <span className="xh-mono" style={{fontSize:10,fontWeight:700,letterSpacing:'0.05em',background:'rgba(10,22,40,0.72)',backdropFilter:'blur(6px)',color:'#e2e8f0',padding:'3px 8px',borderRadius:6,border:'1px solid rgba(255,255,255,0.14)'}}>
                    @{st.handle}
                  </span>
                  <span className="xh-mono xh-pro" style={{fontSize:9.5,fontWeight:800,letterSpacing:'0.06em',padding:'3px 8px',borderRadius:6,boxShadow:'0 2px 8px rgba(245,158,11,0.35)'}}>
                    ★ PRO STORE
                  </span>
                </div>
                <div style={{padding:'0 18px 18px',display:'flex',flexDirection:'column',gap:12,flex:1}}>
                  <div style={{display:'flex',alignItems:'flex-end',gap:12,marginTop:-22,position:'relative',zIndex:2}}>
                    <div className={sObj.frameStyle !== 'none' ? `xh-pro-ring frame-${sObj.frameStyle || 'gold'}` : ''} style={{borderRadius:15,padding:3,flex:'none'}}>
                      <div style={{width:46,height:46,borderRadius:12,background:'linear-gradient(135deg, #2080F5, #f59e0b)',color:'#fff',fontWeight:800,fontSize:18,display:'grid',placeItems:'center',overflow:'hidden'}}>
                        {safeLogo ? <img src={safeLogo} alt={storeName} style={{width:'100%',height:'100%',objectFit:'cover'}} /> : (storeName || st.handle || 'ST').slice(0, 2).toUpperCase()}
                      </div>
                    </div>
                    <div style={{minWidth:0,paddingBottom:2}}>
                      <div style={{display:'flex',alignItems:'center',gap:6,fontWeight:800,fontSize:15.5,color:'var(--xh-text)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>
                        <span style={{overflow:'hidden',textOverflow:'ellipsis'}}>{storeName}</span>
                        <span style={{color:'#f59e0b',display:'inline-flex',flexShrink:0}} title="Verified Pro Storefront">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 5 6v5.2c0 4 2.9 7.2 7 8.8 4.1-1.6 7-4.8 7-8.8V6z"/><path d="m9.3 12 1.9 1.9L15 10"/></svg>
                        </span>
                      </div>
                    </div>
                  </div>
                  {storeAnnouncement && (
                    <div style={{fontSize:11.5,fontWeight:600,color:'#b45309',background:'rgba(245,158,11,0.10)',border:'1px solid rgba(245,158,11,0.25)',borderRadius:8,padding:'6px 10px',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>
                      {storeAnnouncement}
                    </div>
                  )}
                  <div style={{fontSize:12.5,color:'var(--xh-text2)',lineHeight:1.5,display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical',overflow:'hidden',flex:1}}>
                    {storeTagline}
                  </div>
                  <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',background:'var(--xh-bg2)',borderRadius:10,overflow:'hidden'}}>
                    {Number(trades) >= 5 ? (
                      <div style={{padding:'10px 6px',textAlign:'center',borderRight:'1px solid var(--xh-border)'}}><div style={{fontWeight:700,fontSize:14.5,color:'var(--xh-text)',lineHeight:1,marginBottom:4}}>{trades}</div><div className="xh-mono" style={{fontSize:9,letterSpacing:'0.04em',color:'var(--xh-text3)'}}>TRADES</div></div>
                    ) : (
                      <div style={{padding:'10px 6px',textAlign:'center',borderRight:'1px solid var(--xh-border)'}}><div style={{fontWeight:700,fontSize:12.5,color:'#10b981',lineHeight:1,marginBottom:4}}>✨ NEW</div><div className="xh-mono" style={{fontSize:9,letterSpacing:'0.04em',color:'var(--xh-text3)'}}>STORE</div></div>
                    )}
                    <div style={{padding:'10px 6px',textAlign:'center',borderRight:'1px solid var(--xh-border)'}}><div style={{fontWeight:700,fontSize:14.5,color:'#f59e0b',lineHeight:1,marginBottom:4}}>★ {rating}</div><div className="xh-mono" style={{fontSize:9,letterSpacing:'0.04em',color:'var(--xh-text3)'}}>RATING</div></div>
                    <div style={{padding:'10px 6px',textAlign:'center'}}><div style={{fontWeight:700,fontSize:14.5,color:'#10b981',lineHeight:1,marginBottom:4}}>{itemsCount}</div><div className="xh-mono" style={{fontSize:9,letterSpacing:'0.04em',color:'var(--xh-text3)'}}>ITEMS</div></div>
                  </div>
                  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',paddingTop:11,borderTop:'1px solid var(--xh-border)',fontSize:12.5,fontWeight:700,color:'var(--xh-accent)'}}>
                    <span>Visit Pro Storefront</span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* HOW ESCROW KEEPS YOU SAFE */}
      <div id="how-it-works" style={{background:'var(--xh-bg2)',borderRadius:18,padding:'36px 20px',marginBottom:36}}>
        <h2 className="xh-display" style={{fontSize:23,fontWeight:700,color:'var(--xh-text)',textAlign:'center',marginBottom:6,letterSpacing:'-0.02em'}}>Verified by the ledger</h2>
        <p style={{fontSize:14,color:'var(--xh-text3)',textAlign:'center',marginBottom:28,maxWidth:580,marginLeft:'auto',marginRight:'auto'}}>Every purchase uses cryptographically conditioned XRPL escrow (<code>PREIMAGE-SHA-256</code>) verifiable directly on-chain.</p>
        <div className="xh-steps-grid">
          {[
            {k:'STEP 1 · CONDITIONED ESCROWCREATE',title:'Buyer locks payment',desc:'XRP or RLUSD is locked in a PREIMAGE-SHA-256 conditioned XRPL escrow with a 14-day arbitration window — neither XRPHarbor nor the seller holds custody.'},
            {k:'STEP 2 · R2 VAULT & 24H PROTECTION',title:'Vault unlocks & buyer verifies',desc:'Once conditioned EscrowCreate is validated on-chain, the encrypted R2 Vault unlocks. Buyers can release funds immediately or report corrupted files within 24h (72h for physical/custom deliveries).'},
            {k:'STEP 3 · ON-CHAIN ESCROWFINISH',title:'Escrow settles on-chain',desc:'When the buyer confirms—or automatically once the 24h protection window clears with no dispute—the conditional escrow settles to the seller via EscrowFinish.'},
          ].map(s=>(
            <div key={s.k} style={{background:'var(--xh-surface)',border:'1px solid var(--xh-border)',borderRadius:14,boxShadow:'0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)',padding:'22px 22px',minWidth:0}}>
              <div className="xh-mono" style={{fontSize:10.5,letterSpacing:'0.08em',color:'var(--xh-accent)',marginBottom:11}}>{s.k}</div>
              <div className="xh-display" style={{fontSize:16,fontWeight:700,color:'var(--xh-text)',marginBottom:8}}>{s.title}</div>
              <div style={{fontSize:13.5,color:'var(--xh-text2)',lineHeight:1.6}}>{s.desc}</div>
            </div>
          ))}
        </div>
        <div style={{display:'flex',alignItems:'center',gap:10,marginTop:24,background:'var(--xh-surface)',border:'1px solid var(--xh-border)',borderLeft:'3px solid #f59e0b',borderRadius:12,padding:'13px 16px',boxShadow:'0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)',maxWidth:760,marginLeft:'auto',marginRight:'auto'}}>
          <span style={{fontSize:18}}>🛟</span>
          <span style={{fontSize:13,color:'var(--xh-text2)',lineHeight:1.5}}>Corrupted file or non-delivery? Open a dispute within the <b>24h digital</b> (or <b>72h physical</b>) protection window to freeze fulfillment release for admin R2 inspection — approved refunds reclaim 100% on-chain via <code>EscrowCancel</code> after the 14-day hold.</span>
        </div>
      </div>

      {/* WHY HARBOR */}
      <div style={{marginBottom:36}}>
        <div style={{marginBottom:20}}>
          <h2 className="xh-display" style={{fontSize:26,fontWeight:700,color:'var(--xh-text)',letterSpacing:'-0.02em',lineHeight:1.15}}>Built differently for digital goods</h2>
          <p style={{fontSize:14,color:'var(--xh-text2)',marginTop:6,maxWidth:520}}>Why solo developers, traders and digital artists are docking here.</p>
        </div>
        <div className="xh-why-grid">
          {[
            {bg:'rgba(21,114,232,.09)',fg:'var(--xh-accent)',t:'On-chain escrow',p:'Every trade locked in the XRP Ledger’s native escrow. No intermediary holding funds — verifiable on-chain forever.',ic:'lock'},
            {bg:'rgba(16,185,129,.1)',fg:'#10b981',t:'Instant settlement',p:'XRP settles in 3–5 seconds for a fraction of a cent. No card chargebacks, no fourteen-day holds.',ic:'bolt'},
            {bg:'rgba(245,158,11,.12)',fg:'#d97706',t:'0% fee — keep 100%',p:'Zero sales commission, no payment-processor cuts. Most platforms stack 13–20% in fees — here sellers keep 100%.',ic:'coin'},
            {bg:'rgba(239,68,68,.09)',fg:'#ef4444',t:'Borderless by default',p:'XRP settles the same everywhere — no conversion fees, no regional account limits.',ic:'globe'},
            {bg:'rgba(139,92,246,.11)',fg:'#8b5cf6',t:'Encrypted asset vault',p:'Files stored in private R2 vault storage with instant post-escrow delivery and SHA-256 buyer download verification.',ic:'vault'},
            {bg:'rgba(20,184,166,.11)',fg:'#0d9488',t:'1-click creator migration & Pro docks',p:'Import existing products from Gumroad or itch.io in seconds, price in USD or XRP, and launch a verified Pro storefront.',ic:'dock'}
          ].map(w => (
            <div key={w.t} style={{background:'var(--xh-surface)',border:'1px solid var(--xh-border)',borderRadius:14,boxShadow:'0 1px 2px rgba(10,35,66,.06),0 9px 24px -8px rgba(10,35,66,.17)',padding:22,minWidth:0,height:'100%',display:'flex',flexDirection:'column'}}>
              <div style={{width:44,height:44,borderRadius:12,display:'grid',placeItems:'center',marginBottom:14,background:w.bg,color:w.fg,flexShrink:0}}>
                {w.ic==='lock' && <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9" rx="2.2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/></svg>}
                {w.ic==='bolt' && <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M13 3 4.5 13.5H11l-1 7.5 8.5-10.5H12z"/></svg>}
                {w.ic==='coin' && <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><ellipse cx="12" cy="6.5" rx="7" ry="3.2"/><path d="M5 6.5v5.5c0 1.8 3.1 3.2 7 3.2s7-1.4 7-3.2V6.5"/><path d="M5 12v5.5c0 1.8 3.1 3.2 7 3.2s7-1.4 7-3.2V12"/></svg>}
                {w.ic==='globe' && <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8.8"/><path d="M3.4 12h17.2M12 3.2c2.4 2.4 2.4 15.2 0 17.6M12 3.2c-2.4 2.4-2.4 15.2 0 17.6"/></svg>}
                {w.ic==='vault' && <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 5 6v5.2c0 4 2.9 7.2 7 8.8 4.1-1.6 7-4.8 7-8.8V6z"/><path d="m9.3 12 1.9 1.9L15 10"/></svg>}
                {w.ic==='dock' && <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-6 9 6v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21V12h6v9"/></svg>}
              </div>
              <h3 style={{fontSize:15.5,fontWeight:650,marginBottom:7,color:'var(--xh-text)'}}>{w.t}</h3>
              <p style={{fontSize:13,color:'var(--xh-text2)',lineHeight:1.55,margin:0}}>{w.p}</p>
            </div>
          ))}
        </div>
      </div>

      {/* FAQ */}
      <div style={{marginBottom:36}}>
        <div style={{textAlign:'center',marginBottom:24}}>
          <h2 className="xh-display" style={{fontSize:26,fontWeight:700,color:'var(--xh-text)',letterSpacing:'-0.02em',marginBottom:8}}>Common questions</h2>
          <p style={{fontSize:14,color:'var(--xh-text2)'}}>Quick answers about escrow, fees and getting started.</p>
        </div>
        <div style={{maxWidth:760,margin:'0 auto'}}>
          {[
            {q:'What is XRPL escrow and why should I trust it?',a:(<>XRPL escrow is a native feature of the XRP Ledger that locks XRP or RLUSD on-chain between buyer and seller via a cryptographically conditioned <code>EscrowCreate</code> (<code>PREIMAGE-SHA-256</code>) transaction. Neither XRPHarbor nor the seller holds custody of your funds. Once verified on-chain, the encrypted R2 Vault unlocks and you have a <b>24-hour Buyer Protection Window</b> (72h for physical/custom items) to release immediately or open a corrupted-file dispute before automatic on-chain release.</>),open:false},
            {q:'What fees does XRPHarbor charge?',a:(<><b>0% commission on all sales</b> — sellers receive <b>100% of the sale price</b> directly via on-chain escrow. No buyer fees, no listing fees, no withdrawal fees. Optional visibility upgrades include <code>Featured</code> listings (10 XRP for seven days) and <code>Pro</code> membership (50 XRP for 30 days).</>),open:false},
            {q:'How do I get XRP to buy something?',a:(<>Install Xaman, buy XRP from an exchange like Coinbase or Binance, then withdraw to your Xaman address. Connect Xaman here and you’re ready to trade — about fifteen minutes the first time.</>),open:false},
            {q:'How do buyer protection, disputes & refunds work?',a:(<>Every order locks XRP/RLUSD in a <code>PREIMAGE-SHA-256</code> conditioned XRPL escrow. For digital vault items, you can release funds right away or open a verified corrupted/mismatched-file dispute within the <b>24-hour Buyer Protection Window</b> (<b>72 hours</b> for physical/custom items). If no dispute is opened within that window, the conditional escrow automatically approves and settles to the seller on-chain — preventing download-and-refund abuse while protecting buyers against broken deliveries. If a seller never delivers (e.g. non-vault order) or a dispute is resolved in the buyer’s favor, 100% of funds are refundable on-chain via <code>EscrowCancel</code> once the <b>14-day</b> <code>CancelAfter</code> expiration passes.</>),open:false},
            {q:'How do encrypted vault delivery & promo codes work?',a:(<>Digital creators upload <code>.ZIP</code>, <code>.PDF</code>, <code>.BLEND</code>, or <code>.GLB</code> archives and license keys into XRPHarbor’s private R2 Vault. Downloads are gated strictly behind authenticated, on-chain verified conditioned <code>EscrowCreate</code> proof with SHA-256 integrity logging. Buyers can also apply store promo codes (such as <code>HARBOR10</code>) at checkout for an instant automatic escrow discount.</>),open:false}
          ].map((f,i) => (
            <details key={i} className="xh-faq" open={f.open}>
              <summary>{f.q}<span className="xh-pm"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14"/></svg></span></summary>
              <div className="xh-a">{f.a}</div>
            </details>
          ))}
        </div>
      </div>

      {/* CTA */}
      <div style={{background:'linear-gradient(135deg, #0b1b33 0%, #142b52 55%, #1d4ed8 100%)',borderRadius:18,padding:'40px 20px 48px',textAlign:'center',marginBottom:24,color:'#fff',position:'relative',overflow:'hidden'}}>
        <h2 className="xh-display" style={{fontSize:28,fontWeight:800,letterSpacing:'-0.02em',marginBottom:12,position:'relative',zIndex:1}}>Ready to drop anchor?</h2>
        <p style={{fontSize:15,color:'#bcd2f7',maxWidth:520,margin:'0 auto 24px',lineHeight:1.55,position:'relative',zIndex:1}}>{user ? 'List your first item and start trading in under a minute.' : 'Connect your Xaman wallet and start trading in under a minute.'}</p>
        <div style={{display:'flex',gap:12,justifyContent:'center',flexWrap:'wrap',position:'relative',zIndex:1}}>
          {!user && (
            <button onClick={()=>setShowLogin(true)} style={{background:'#fff',color:'#0b1b33',padding:'13px 24px',borderRadius:10,fontSize:14,fontWeight:700,border:'none',cursor:'pointer'}}>Connect wallet</button>
          )}
          <Link href="/listings/new" style={{background:'#2080F5',color:'#fff',padding:'13px 24px',borderRadius:10,fontSize:14,fontWeight:700,textDecoration:'none',border:'1px solid #60a5fa',boxShadow:'0 4px 14px rgba(32,128,245,0.35)'}}>+ List an item</Link>
          {!user && (<Link href="/listings" style={{background:'rgba(255,255,255,0.12)',color:'#fff',padding:'13px 24px',borderRadius:10,fontSize:14,fontWeight:600,textDecoration:'none',border:'1px solid rgba(255,255,255,0.2)'}}>Browse first</Link>)}
        </div>
        <svg style={{position:'absolute',left:0,right:0,bottom:-2,width:'100%',height:44,opacity:.16}} viewBox="0 0 1200 60" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><path d="M0 30 Q 100 5 200 30 T 400 30 T 600 30 T 800 30 T 1000 30 T 1200 30 V60 H0 Z" fill="#fff"/></svg>
      </div>

      {/* FOOTER */}
      <footer style={{marginTop:40,paddingTop:28,background:'var(--bg)',borderTop:'1px solid var(--border)',width:'100vw',maxWidth:'100vw',marginLeft:'calc(50% - 50vw)'}}>
        <div className="xh-footer-grid" style={{maxWidth:1200,margin:'0 auto',padding:'0 16px',fontSize:14}}>
          <div>
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:12,fontWeight:700,fontSize:16}}><svg width="22" height="22" viewBox="0 0 34 34" fill="none" style={{color:'#2080F5',flexShrink:0}} aria-hidden="true"><circle className="xh-logo-ring" cx="17" cy="17" r="15.5" stroke="#0A1628" strokeWidth="1.6"/><circle cx="17" cy="9.4" r="2.6" stroke="currentColor" strokeWidth="1.6"/><path d="M17 12v13.4M12.4 15.2h9.2M9.2 20.2c.6 3.6 3.8 6 7.8 6s7.2-2.4 7.8-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><path d="M9.2 20.2l-1.9-1.4M9.2 20.2l2.3-.4M24.8 20.2l1.9-1.4M24.8 20.2l-2.3-.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg><span>XRP<span style={{color:'#2080F5'}}>Harbor</span></span></div>
            <p style={{color:'var(--xh-text3, #6b7280)',lineHeight:1.6,margin:0,maxWidth:320}}>The creator marketplace on the XRP Ledger. Buy and sell 3D models, shaders, UI kits, indie tools, and digital assets with 0% fees and XRPL escrow protection.</p>
            <div style={{display:'flex',alignItems:'center',gap:14,marginTop:16}}>
              <a href="https://x.com/xrpharbor" target="_blank" rel="noopener" aria-label="X / Twitter" style={{color:'var(--xh-text3, #6b7280)',textDecoration:'none',fontSize:18}}>𝕏</a>
              <a href="https://discord.gg/xrpharbor" target="_blank" rel="noopener noreferrer" aria-label="Discord Community" style={{color:'var(--xh-text3, #6b7280)',textDecoration:'none',display:'inline-flex',alignItems:'center'}}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M20.3 4.4A18.8 18.8 0 0 0 15.7 3l-.6 1.2a17.3 17.3 0 0 0-6.2 0L8.3 3A18.8 18.8 0 0 0 3.7 4.4C.8 8.7 0 12.9.4 17.1a19 19 0 0 0 5.7 2.9l1.2-1.9a12.3 12.3 0 0 1-1.9-.9l.5-.4a13.5 13.5 0 0 0 12.2 0l.5.4c-.6.4-1.2.7-1.9.9l1.2 1.9a19 19 0 0 0 5.7-2.9c.5-4.8-.8-9-3.3-12.7zM8.5 14.5c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2zm7 0c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2z"/>
                </svg>
              </a>
            </div>
          </div>
          <div>
            <div style={{fontSize:12,fontWeight:600,textTransform:'uppercase',color:'var(--xh-text3, #6b7280)',marginBottom:12,letterSpacing:'0.04em'}}>Marketplace</div>
            <div style={{display:'flex',flexDirection:'column',gap:8}}>
              <Link href="/listings" style={{color:'var(--xh-text2, #374151)',textDecoration:'none'}}>Browse</Link>
              <Link href="/stores" style={{color:'var(--xh-text2, #374151)',textDecoration:'none'}}>Stores</Link>
              <Link href="/listings/new" style={{color:'var(--xh-text2, #374151)',textDecoration:'none'}}>List item</Link>
              <Link href="/pro" style={{color:'var(--xh-text2, #374151)',textDecoration:'none'}}>XRPHarbor Pro</Link>
            </div>
          </div>
          <div>
            <div style={{fontSize:12,fontWeight:600,textTransform:'uppercase',color:'var(--xh-text3, #6b7280)',marginBottom:12,letterSpacing:'0.04em'}}>Resources</div>
            <div style={{display:'flex',flexDirection:'column',gap:8}}>
              <a href="#how-it-works" style={{color:'var(--xh-text2, #374151)',textDecoration:'none'}}>How escrow works</a>
              <Link href="/pro#pricing" style={{color:'var(--xh-text2, #374151)',textDecoration:'none'}}>Fees</Link>
              <a href="mailto:support@xrpharbor.com" style={{color:'var(--xh-text2, #374151)',textDecoration:'none'}}>Support</a>
            </div>
          </div>
          <div>
            <div style={{fontSize:12,fontWeight:600,textTransform:'uppercase',color:'var(--xh-text3, #6b7280)',marginBottom:12,letterSpacing:'0.04em'}}>Legal</div>
            <div style={{display:'flex',flexDirection:'column',gap:8}}>
              <Link href="/tos" style={{color:'var(--xh-text2, #374151)',textDecoration:'none'}}>Terms</Link>
              <Link href="/privacy" style={{color:'var(--xh-text2, #374151)',textDecoration:'none'}}>Privacy</Link>
              <a href="mailto:contact@xrpharbor.com" style={{color:'var(--xh-text2, #374151)',textDecoration:'none'}}>Contact</a>
            </div>
          </div>
        </div>
        <div style={{maxWidth:1200,margin:'22px auto 0',padding:'16px 16px 20px',display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:12,fontSize:13,color:'var(--xh-text3, #6b7280)'}}>
          <div>© 2026 XRPHarbor · Built on the XRP Ledger</div>
        </div>
      </footer>
    </div>
  );
}
