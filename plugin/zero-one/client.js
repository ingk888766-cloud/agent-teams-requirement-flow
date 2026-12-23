window.__ModuleLoader__.load({
  id: 'agent-teams-requirement-flow',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useMemo, useCallback } = React;
    const PANEL = 'zero-one-company';
    const API = '/api/plugins/zero-one-company';
    const STYLE = "/* zero-one-company-evolution · 面板样式 v6（深色卡片化，对齐参考 A/B）\n   方向：近黑中性底 + 1px 边框卡片 + 等宽数字 + 克制的强调色 + 中等信息密度。\n   来源：本文件即 client.js 内 STYLE 常量的镜像（apply-panel-v6.mjs 双向同步）。 */\n.zoc{\n  height:100%;min-height:520px;display:flex;flex-direction:column;position:relative;\n  color:var(--zoc-text);overflow:hidden;-webkit-font-smoothing:antialiased;\n  background:linear-gradient(180deg,#0a0b0f 0%,#08090c 46%,#07080a 100%);\n  font:12.5px/1.5 'Segoe UI Variable Text','Microsoft YaHei UI',-apple-system,'Segoe UI',sans-serif;\n  --zoc-bg:#08090c;--zoc-card:#0d0f13;--zoc-card-2:#111419;--zoc-chip:#14171d;\n  --zoc-line:rgba(255,255,255,.07);--zoc-line-2:rgba(255,255,255,.13);\n  --zoc-muted:#8b91a0;--zoc-dim:#5d6373;--zoc-text:#e7e9ef;\n  --zoc-accent:#b9a6ff;--zoc-accent-2:#5ad7ea;\n  --zoc-ok:#4bd39b;--zoc-warn:#e9b45c;--zoc-err:#f4728a;\n  --zoc-r:12px;--zoc-r-sm:8px;\n  --zoc-mono:ui-monospace,'JetBrains Mono','Cascadia Mono',Consolas,monospace\n}\n.zoc *{box-sizing:border-box}\n.zoc :focus-visible{outline:1px solid var(--zoc-accent);outline-offset:1px}\n.zoc ::-webkit-scrollbar{width:8px;height:8px}\n.zoc ::-webkit-scrollbar-track{background:transparent}\n.zoc ::-webkit-scrollbar-thumb{background:rgba(255,255,255,.09);border-radius:8px}\n.zoc ::-webkit-scrollbar-thumb:hover{background:rgba(255,255,255,.16)}\n\n/* ---------- 控件基线 ---------- */\n.zoc button,.zoc input,.zoc select{\n  font:inherit;font-size:12px;color:var(--zoc-text);background:var(--zoc-card-2);\n  border:1px solid var(--zoc-line);border-radius:var(--zoc-r-sm);padding:5px 9px;\n  transition:border-color .15s,background .15s,color .15s\n}\n.zoc button{cursor:pointer}\n.zoc button:hover{border-color:var(--zoc-line-2);background:#171b22}\n.zoc input::placeholder{color:var(--zoc-dim)}\n.zoc input:focus,.zoc select:focus{border-color:rgba(185,166,255,.45);background:#14181f}\n\n/* ---------- 头部 ---------- */\n.zoc-top{\n  display:flex;align-items:center;gap:12px;padding:13px 16px 12px;\n  border-bottom:1px solid var(--zoc-line);background:linear-gradient(180deg,#0c0e12,#090a0d);flex:0 0 auto\n}\n.zoc-kicker{font-size:9.5px;letter-spacing:.18em;text-transform:uppercase;color:#6c7284}\n.zoc-title{margin:3px 0 2px;font-size:17px;line-height:1.2;font-weight:600;letter-spacing:.01em;color:#f2f4f8}\n.zoc-subtitle{font-size:11.5px;color:var(--zoc-muted)}\n.zoc-spacer{flex:1 1 auto}\n.zoc-state{\n  display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;\n  border:1px solid var(--zoc-line);border-radius:999px;background:rgba(255,255,255,.025);\n  font-size:11px;color:#b9bfcb;white-space:nowrap\n}\n.zoc-dot{width:6px;height:6px;border-radius:50%;background:var(--zoc-dim);flex:0 0 auto}\n.zoc-state-live .zoc-dot{background:var(--zoc-ok);box-shadow:0 0 0 3px rgba(75,211,155,.13)}\n.zoc-state-stale .zoc-dot{background:var(--zoc-warn);box-shadow:0 0 0 3px rgba(233,180,92,.13)}\n.zoc-state-error .zoc-dot{background:var(--zoc-err);box-shadow:0 0 0 3px rgba(244,114,138,.13)}\n.zoc-state-loading .zoc-dot{background:var(--zoc-accent-2);animation:zoc-pulse 1.2s ease-in-out infinite}\n@keyframes zoc-pulse{0%,100%{opacity:.35}50%{opacity:1}}\n.zoc-top>button{height:26px;padding:0 10px;background:transparent;border-color:var(--zoc-line);color:#c3c8d2;font-size:11.5px}\n.zoc-top>button:hover{background:rgba(255,255,255,.04)}\n\n/* ---------- 提示条 ---------- */\n.zoc-error,.zoc-warnchips{margin:10px 16px 0;border-radius:var(--zoc-r-sm);font-size:11.5px;flex:0 0 auto}\n.zoc-error{padding:7px 10px;border:1px solid rgba(244,114,138,.35);background:rgba(244,114,138,.08);color:#ffb9c6}\n.zoc-warnchips{padding:6px 10px;border:1px solid rgba(233,180,92,.26);background:rgba(233,180,92,.055);color:#e4c286}\n.zoc-warnchips summary{cursor:pointer;list-style:none}\n.zoc-warnchips summary::-webkit-details-marker{display:none}\n.zoc-warnchips summary:before{content:'▲ ';font-size:9px}\n.zoc-warnchips[open] summary:before{content:'▼ '}\n.zoc-warnchips ul{margin:7px 0 2px 16px;padding:0;font-size:11px;color:#d8b578}\n.zoc-warnchips li{margin:2px 0}\n\n/* ---------- 三栏骨架 ---------- */\n.zoc-body{\n  flex:1 1 auto;min-height:0;display:grid;grid-template-columns:232px minmax(0,1fr) 308px;\n  gap:12px;padding:12px 16px 10px;overflow:hidden\n}\n.zoc-section-title{\n  font-size:9.5px;letter-spacing:.14em;text-transform:uppercase;color:#6c7284;\n  display:flex;align-items:center;gap:6px\n}\n\n/* ---------- 左栏：主体 ---------- */\n.zoc-roster{\n  min-height:0;display:flex;flex-direction:column;gap:2px;padding:10px 8px 8px;\n  background:var(--zoc-card);border:1px solid var(--zoc-line);border-radius:var(--zoc-r);overflow:hidden\n}\n.zoc-roster>.zoc-section-title{padding:0 4px 8px;flex:0 0 auto}\n.zoc-support{flex:0 0 auto;padding:0 4px 8px;border-bottom:1px solid var(--zoc-line);margin-bottom:6px}\n.zoc-support .zoc-section-title{padding-bottom:5px}\n.zoc-support-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 0;font-size:11px}\n.zoc-support-id{color:#9aa1b1;font-family:var(--zoc-mono);font-size:10.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.zoc-support-owner{color:var(--zoc-dim);font-size:10.5px;flex:0 0 auto}\n.zoc-owner-list{\n  flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:2px;\n  overflow-y:auto;overflow-x:hidden;padding:2px 0 0;\n  -webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 16px),transparent);\n  mask-image:linear-gradient(180deg,#000 calc(100% - 16px),transparent)\n}\n.zoc-owner{\n  display:grid;grid-template-columns:22px minmax(0,1fr) auto;align-items:center;gap:8px;\n  width:100%;padding:6px 8px;text-align:left;background:transparent;border:1px solid transparent;\n  border-radius:var(--zoc-r-sm);flex:0 0 auto\n}\n.zoc-owner:hover{background:rgba(255,255,255,.032);border-color:var(--zoc-line)}\n.zoc-owner[aria-pressed=true]{\n  background:rgba(255,255,255,.055);border-color:var(--zoc-line-2);\n  box-shadow:inset 2px 0 0 var(--zoc-accent)\n}\n.zoc-avatar{\n  width:22px;height:22px;display:flex;align-items:center;justify-content:center;\n  border-radius:6px;background:#151920;border:1px solid var(--zoc-line);\n  font-size:10.5px;color:#9aa1b1;flex:0 0 auto\n}\n.zoc-owner[aria-pressed=true] .zoc-avatar{background:#1b1f28;color:#e2d9ff;border-color:rgba(185,166,255,.35)}\n.zoc-owner-name{font-size:12px;color:#dfe3ea;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.zoc-owner-role{font-size:10.5px;color:var(--zoc-dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.zoc-owner-count{\n  font-family:var(--zoc-mono);font-variant-numeric:tabular-nums;font-size:10.5px;color:#6f7585;flex:0 0 auto\n}\n.zoc-owner[aria-pressed=true] .zoc-owner-count{color:#b9a6ff}\n.zoc-empty{\n  margin:6px 4px;padding:10px 10px;border:1px dashed rgba(255,255,255,.1);border-radius:var(--zoc-r-sm);\n  font-size:11.5px;color:#7d8393;line-height:1.65\n}\n\n/* ---------- 中栏 ---------- */\n.zoc-center{min-width:0;min-height:0;display:flex;flex-direction:column;gap:10px}\n.zoc-tools{\n  flex:0 0 auto;display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px;\n  background:var(--zoc-card);border:1px solid var(--zoc-line);border-radius:var(--zoc-r)\n}\n.zoc-tools .zoc-search{flex:1 1 140px;min-width:118px;display:flex}\n.zoc-tools .zoc-search input{width:100%;height:28px;padding:0 9px;background:#0b0d11}\n.zoc-tools select{height:28px;padding:0 5px;background:#0b0d11;font-size:11px;color:#c6cbd5;max-width:106px}\n.zoc-mobile-select{display:none}\n\n.zoc-canvas-wrap{\n  position:relative;flex:1 1 auto;min-height:280px;border:1px solid var(--zoc-line);\n  border-radius:var(--zoc-r);overflow:hidden;\n  background:\n    radial-gradient(620px 300px at 50% 44%,rgba(128,116,190,.055),transparent 70%),\n    linear-gradient(180deg,#0b0d11,#08090c)\n}\n.zoc-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}\n.zoc-graph-caption{\n  position:absolute;top:9px;left:11px;display:flex;align-items:baseline;gap:8px;\n  padding:4px 9px;border-radius:999px;border:1px solid var(--zoc-line);\n  background:rgba(8,9,12,.72);font-size:11px;color:#949bab;pointer-events:none\n}\n.zoc-graph-caption strong{font-size:11.5px;font-weight:600;color:#dde1e9}\n.zoc-legend{\n  position:absolute;left:11px;bottom:9px;display:flex;align-items:center;gap:10px;\n  padding:4px 9px;border-radius:999px;border:1px solid var(--zoc-line);\n  background:rgba(8,9,12,.72);font-size:10.5px;color:#8b91a0;pointer-events:none\n}\n.zoc-legend span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}\n.zoc-legend span:before{content:'';width:5px;height:5px;border-radius:50%;background:var(--dot);box-shadow:0 0 6px var(--dot)}\n.zoc-view-tools{\n  position:absolute;top:8px;right:9px;display:flex;align-items:center;gap:3px;padding:3px;\n  border-radius:var(--zoc-r-sm);border:1px solid var(--zoc-line);\n  background:rgba(8,9,12,.86);backdrop-filter:blur(6px)\n}\n.zoc-view-tools button{\n  height:23px;min-width:23px;padding:0 7px;background:transparent;border:1px solid transparent;\n  border-radius:6px;font-size:11px;color:#9aa1b1;line-height:1\n}\n.zoc-view-tools button:hover{background:rgba(255,255,255,.06);color:#e7e9ef}\n.zoc-view-tools button[aria-pressed=true]{background:rgba(185,166,255,.14);border-color:rgba(185,166,255,.32);color:#e2d9ff}\n.zoc-zoom{font-family:var(--zoc-mono);font-size:10.5px;color:#6f7585;padding:0 3px;font-variant-numeric:tabular-nums}\n\n/* ---------- KPI ---------- */\n.zoc-stats{\n  flex:0 0 auto;display:flex;flex-direction:column;gap:8px;padding:9px 10px;\n  background:var(--zoc-card);border:1px solid var(--zoc-line);border-radius:var(--zoc-r)\n}\n.zoc-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}\n.zoc-kpi{\n  display:flex;flex-direction:column;justify-content:center;gap:2px;padding:7px 10px;min-height:58px;min-width:0;\n  background:#0b0d11;border:1px solid var(--zoc-line);border-radius:var(--zoc-r-sm)\n}\n.zoc-kpi-label{\n  font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:#6c7284;\n  white-space:nowrap;overflow:hidden;text-overflow:ellipsis\n}\n.zoc-kpi-value{\n  font-family:var(--zoc-mono);font-variant-numeric:tabular-nums;font-size:20px;line-height:1.15;\n  font-weight:600;color:#f0f2f7;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis\n}\n.zoc-kpi-value.is-text{font-size:12.5px;letter-spacing:0;color:#c9ceda;font-weight:500}\n.zoc-kpi-sub{font-size:10px;color:#6f7585;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.zoc-stats-foot{display:flex;align-items:center;gap:10px;min-width:0}\n.zoc-formula{\n  flex:1 1 auto;min-width:0;font-family:var(--zoc-mono);font-size:10.5px;color:#6a7080;\n  white-space:nowrap;overflow:hidden;text-overflow:ellipsis\n}\n.zoc-stats-foot>button{\n  flex:0 0 auto;height:24px;padding:0 10px;font-size:11px;background:transparent;\n  border-color:var(--zoc-line);color:#b6bcc8\n}\n.zoc-stats-foot>button[aria-pressed=true]{background:rgba(185,166,255,.12);border-color:rgba(185,166,255,.32);color:#e2d9ff}\n.zoc-ledger{\n  flex:0 0 auto;padding:6px 10px;border:1px solid var(--zoc-line);border-radius:var(--zoc-r-sm);\n  background:rgba(255,255,255,.018);font-family:var(--zoc-mono);font-size:10.5px;color:#767c8c;\n  white-space:nowrap;overflow:hidden;text-overflow:ellipsis\n}\n\n/* ---------- 增长历史 ---------- */\n.zoc-history{\n  flex:0 1 auto;min-height:0;max-height:180px;display:flex;flex-direction:column;\n  background:var(--zoc-card);border:1px solid var(--zoc-line);border-radius:var(--zoc-r);overflow:hidden\n}\n.zoc-history-head{\n  flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;\n  padding:8px 11px 7px;border-bottom:1px solid var(--zoc-line)\n}\n.zoc-history-count{font-family:var(--zoc-mono);font-size:10.5px;color:#6f7585;font-variant-numeric:tabular-nums}\n.zoc-history ol{\n  flex:1 1 auto;min-height:0;margin:0;padding:2px 0;list-style:none;overflow-y:auto;overflow-x:hidden;\n  -webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 14px),transparent);\n  mask-image:linear-gradient(180deg,#000 calc(100% - 14px),transparent)\n}\n.zoc-history li{border-bottom:1px solid rgba(255,255,255,.045)}\n.zoc-history li:last-child{border-bottom:0}\n.zoc-history-row{\n  display:grid;grid-template-columns:104px minmax(0,1fr) 14px;align-items:center;gap:10px;\n  width:100%;padding:6px 11px;text-align:left;background:transparent;border:0;border-radius:0;\n  font-size:11.5px;color:#a9afbd\n}\n.zoc-history-row:hover{background:rgba(255,255,255,.035);color:#e7e9ef}\n.zoc-history-row[aria-pressed=true]{background:rgba(185,166,255,.1);color:#efeaff}\n.zoc-history-row time{font-family:var(--zoc-mono);font-size:10.5px;color:#6f7585}\n.zoc-history-row>span:nth-child(2){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.zoc-history-mark{color:#5d6373;font-size:9px;text-align:right}\n.zoc-history .zoc-empty{margin:10px 11px}\n\n/* ---------- 右栏：来源与修订 ---------- */\n.zoc-detail{\n  min-height:0;display:flex;flex-direction:column;gap:8px;padding:10px 12px 12px;\n  background:var(--zoc-card);border:1px solid var(--zoc-line);border-radius:var(--zoc-r);\n  overflow-y:auto;overflow-x:hidden;font-size:11.5px;color:#a9afbd\n}\n.zoc-detail>.zoc-section-title{flex:0 0 auto;padding-bottom:2px}\n.zoc-detail p{margin:0 0 4px;line-height:1.7;color:#949bab}\n.zoc-detail h3{margin:2px 0;font-size:13px;line-height:1.4;font-weight:600;color:#f0f2f7}\n.zoc-detail strong{color:#dfe3ea;font-weight:600}\n.zoc-kv{\n  display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:baseline;gap:8px;\n  padding:7px 0;border-bottom:1px dashed rgba(255,255,255,.07)\n}\n.zoc-kv:last-of-type{border-bottom:0}\n.zoc-kv-k{font-size:11px;color:#7d8393;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.zoc-kv-v{font-family:var(--zoc-mono);font-variant-numeric:tabular-nums;font-size:17px;color:#eef0f5;font-weight:600}\n.zoc-kmeta{font-size:10.5px;color:#6f7585;line-height:1.7}\n.zoc-badge{\n  display:inline-flex;align-items:center;height:18px;padding:0 6px;margin:0 4px 4px 0;\n  border:1px solid var(--zoc-line);border-radius:5px;background:rgba(255,255,255,.03);\n  font-size:10px;color:#9aa1b1;white-space:nowrap\n}\n.zoc-rev{display:flex;flex-direction:column;gap:2px}\n.zoc-rev-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:2px 0 4px}\n.zoc-rev-row{\n  display:grid;grid-template-columns:78px minmax(0,1fr);gap:8px;align-items:baseline;\n  padding:5px 0;border-bottom:1px dashed rgba(255,255,255,.06)\n}\n.zoc-rev-row>span{font-size:10.5px;color:#6f7585}\n.zoc-rev-row code{\n  font-family:var(--zoc-mono);font-size:10.5px;color:#c4cad6;word-break:break-all;\n  background:transparent;padding:0\n}\n.zoc-rev-note{margin:6px 0 0;font-size:10.5px;color:#6f7585;line-height:1.65}\n.zoc-knowledge,.zoc-krefs{display:flex;flex-direction:column;gap:6px;margin-top:4px}\n.zoc-kcard{\n  padding:8px 9px;border:1px solid var(--zoc-line);border-radius:var(--zoc-r-sm);background:#0b0d11\n}\n.zoc-ktitle{font-size:11.5px;color:#dfe3ea;margin-bottom:2px}\n.zoc-kcard code{font-family:var(--zoc-mono);font-size:10px;color:#7d8393}\n.zoc-krefs{flex-direction:row;flex-wrap:wrap}\n.zoc-source{\n  padding:8px 9px;border:1px solid var(--zoc-line);border-radius:var(--zoc-r-sm);\n  background:#0b0d11;margin-bottom:6px\n}\n.zoc-source strong{font-size:11px;color:#c9ceda;display:block;margin-bottom:2px}\n.zoc-source>div{font-size:10px;color:#7d8393;word-break:break-all}\n.zoc-source code{display:block;font-family:var(--zoc-mono);font-size:9.5px;color:#6f7585;word-break:break-all;margin-top:2px}\n.zoc-source blockquote{\n  margin:6px 0 0;padding:4px 0 4px 8px;border-left:2px solid rgba(185,166,255,.45);\n  font-size:10.5px;color:#9aa1b1;line-height:1.65\n}\n.zoc-node-list{margin-top:2px}\n.zoc-node-list summary{\n  cursor:pointer;font-size:10.5px;color:#7d8393;padding:4px 0;list-style:none\n}\n.zoc-node-list summary::-webkit-details-marker{display:none}\n.zoc-node-list summary:before{content:'▸ ';font-size:9px}\n.zoc-node-list[open] summary:before{content:'▾ '}\n.zoc-node-list[open]{max-height:260px;overflow-y:auto}\n.zoc-node-list button{\n  display:block;width:100%;text-align:left;padding:4px 6px;margin:1px 0;background:transparent;\n  border:1px solid transparent;border-radius:6px;font-size:10.5px;color:#9aa1b1;\n  white-space:nowrap;overflow:hidden;text-overflow:ellipsis\n}\n.zoc-node-list button:hover{background:rgba(255,255,255,.04);color:#e7e9ef}\n.zoc-node-list button[aria-pressed=true]{background:rgba(185,166,255,.12);color:#efeaff}\n\n/* ---------- 页脚 ---------- */\n.zoc-notice{\n  flex:0 0 auto;padding:7px 16px 9px;border-top:1px solid var(--zoc-line);\n  font-family:var(--zoc-mono);font-size:10px;color:#5b6070;\n  white-space:nowrap;overflow:hidden;text-overflow:ellipsis\n}\n\n/* ---------- 自适应 ---------- */\n@media (max-width:1440px){\n  .zoc-body{grid-template-columns:216px minmax(0,1fr) 292px;gap:10px;padding:10px 14px 8px}\n}\n@media (max-width:1280px){\n  .zoc-body{grid-template-columns:204px minmax(0,1fr) 272px}\n  .zoc-kpi-value{font-size:18px}\n}\n@media (max-width:1180px){\n  .zoc-body{\n    display:flex;flex-direction:column;overflow-y:auto;overflow-x:hidden;gap:10px\n  }\n  .zoc-roster{flex:0 0 auto}\n  .zoc-roster>.zoc-section-title{padding-bottom:4px}\n  .zoc-support{display:none}\n  .zoc-owner-list{flex-direction:row;flex-wrap:wrap;overflow-y:auto;overflow-x:hidden;max-height:96px;gap:4px;padding-bottom:2px}\n  .zoc-owner{width:auto;min-width:140px;flex:0 0 auto}\n  .zoc-center{flex:1 1 auto;min-height:520px}\n  .zoc-canvas-wrap{min-height:300px}\n  .zoc-detail{flex:0 0 auto;max-height:280px}\n  .zoc-history{max-height:none;flex:0 0 auto}\n  .zoc-history ol{max-height:190px}\n}\n@media (max-width:1180px) and (min-width:901px){\n  .zoc-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}\n}\n@media (max-width:900px){\n  .zoc-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}\n  .zoc-top{flex-wrap:wrap;gap:8px}\n  .zoc-center{min-height:460px}\n}\n@media (prefers-reduced-motion:reduce){\n  .zoc-state-loading .zoc-dot{animation:none}\n}\n\n/* ---------- 右栏概览元信息 ---------- */\n.zoc-meta-kv{display:flex;flex-direction:column;margin:2px 0 8px;border-top:1px solid var(--zoc-line)}\n.zoc-meta-kv .zoc-kv{padding:5px 0;border-bottom:1px dashed rgba(255,255,255,.055)}\n.zoc-kv-v.is-small{font-size:11.5px;font-weight:500;color:#c9ceda;letter-spacing:0}\n\n/* ---------- 3D 视图 HUD（t197 质感重做） ---------- */\n.zoc-fps{position:absolute;right:10px;bottom:10px;z-index:3;pointer-events:none;opacity:0;transition:opacity .45s;font:10.5px/1 var(--zoc-mono);color:#8fa3c8;background:rgba(8,11,18,.66);border:1px solid rgba(255,255,255,.09);border-radius:6px;padding:3px 8px;letter-spacing:.02em}";
    const zh = {support:'支援席',supportTemp:'临时席',supportRef:'归属岗位',knowledge:'知识卡与来源',formula:'构成',positions:'岗位',memoryVisible:'本会话可见',seatNote:'应急席',
      title:'成长神经元', kicker:'ZERO ONE · COLLECTIVE INTELLIGENCE', subtitle:'每个主体独立成长，每条经验保留来处。',
      entry:'公司成长图谱', all:'全员视角', roster:'主体 / OWNERS', refresh:'刷新证据', loading:'正在读取真实快照…', live:'快照已连接', stale:'连接失败 · 保留旧快照', unknown:'UNKNOWN · 尚无快照',
      search:'搜索主体、知识、场景…', layer:'全部层级', domain:'全部领域', scene:'全部场景', kind:'全部节点类型', visibility:'全部可见分区', shared:'共享', private:'私有元数据',
      graph:'全员知识网络', filtered:'当前筛选', nodes:'节点', edges:'关联', subjects:'主体', observed:'观测', history:'增长历史', noHistory:'尚无可见增长事件；岗位基线不计为经验增长。',
      source:'来源与修订', select:'选择一个节点', selectHint:'点击网络中的节点查看来源。也可使用下方的可访问节点列表。', denied:'详情读取失败', noNodes:'没有匹配节点。调整筛选后重试。',
      privacy:'人类管理视图 ≠ Agent 读取授权。私有正文不进入公开快照；当前仅显示 Host 授权的数据。', declared:'声明基线', experience:'经验', reviewed:'独立复核',
      reset:'视角复位', zoomIn:'放大', zoomOut:'缩小', rotate:'旋转视角', canvas:'知识图谱；拖动平移，拖动节点调整布局，滚轮缩放；方向键平移，加减缩放，R复位',
      noSource:'暂无可展示来源', request:'读取来源中…', conditions:'适用条件', exceptions:'反例 / 边界', revision:'修订', status:'状态', version:'快照版本', historical:'历史节点 / 已替代',
      noOwners:'Host 尚未提供主体', noData:'没有可见节点', list:'可访问节点列表', allHistory:'全部可见事件', unknownTime:'未知时间', update:'读取更新',
      view3d:'3D 视图', view2d:'2D 视图', layout:'切换布局', layoutSphere:'球壳', layoutTower:'环塔', layoutPlane:'平面', layoutTree:'树',
      canvas3d:'3D 知识图谱；拖动旋转，滚轮缩放，点击节点查看来源',
      historyHint:'点开查看该修订详情',warnings:'证据告警',warningsKinds:'类',warningsItems:'条',warningsHint:'点击展开', revDetail:'修订详情', revKindEntry:'条目修订', revKindGraph:'图重建', revAt:'时间', revPrev:'上一修订', revHash:'修订哈希', revSummaryHash:'摘要哈希', revGraphNodes:'该版节点', revGraphEdges:'该版关联', revSourceHash:'来源哈希', revOwner:'归属', revCurrentOnly:'成员条目：显示当前版正文与来源；逐版正文全链回看为后续。', revGraphNote:'图重建条目：以上是该版图的摘要（节点/关联/来源哈希），不重放旧图画面。',
      ledger:'自治台账', dispatch:'派工', created:'创建', claimed:'认领', completed:'完成', failed:'失败', cancelled:'取消', ledgerSource:'源', ledgerObserved:'观测',
      userInterventions:'用户介入', times:'次',
      stop:'停止', redirect:'改派', rework:'返工', uncategorized:'未归类', noInterventionRecord:'无记录'
    };
    const en = {
      ...zh,support:'SUPPORT SEATS',supportTemp:'temporary',supportRef:'role owner',knowledge:'Knowledge cards',formula:'Make-up',positions:'positions',memoryVisible:'visible to this session',seatNote:'support seats',title:'Growth Neurons',subtitle:'Independent growth. Traceable evidence.',entry:'Company knowledge graph',all:'All owners',roster:'OWNERS',refresh:'Refresh evidence',loading:'Reading snapshot…',live:'Snapshot connected',stale:'Disconnected · old snapshot retained',unknown:'UNKNOWN · no snapshot',search:'Search owners, knowledge, scenes…',layer:'All layers',domain:'All domains',scene:'All scenes',kind:'All node types',visibility:'All visible partitions',shared:'Shared',private:'Private metadata',graph:'Collective knowledge network',filtered:'Filtered view',nodes:'Nodes',edges:'Edges',subjects:'Owners',observed:'Observed',history:'Growth history',noHistory:'No visible growth events. Declared baselines are not experience growth.',source:'Sources & revisions',select:'Select a node',selectHint:'Select a node in the graph or use the accessible node list below.',denied:'Unable to read details',noNodes:'No matching nodes. Adjust filters.',privacy:'Human management view does not grant Agent read access. Private text is excluded from public snapshots.',declared:'Declared baseline',experience:'Experience',reviewed:'Independent review',reset:'Reset view',zoomIn:'Zoom in',zoomOut:'Zoom out',rotate:'Rotate',canvas:'Knowledge graph. Drag to pan, drag nodes to reposition, wheel to zoom. Arrow keys pan, +/- zoom, R resets.',noSource:'No visible sources',request:'Reading sources…',conditions:'Conditions',exceptions:'Exceptions / boundaries',revision:'Revision',status:'Status',version:'Snapshot version',historical:'Historical / superseded',noOwners:'Host has not provided owners',noData:'No visible nodes',list:'Accessible node list',allHistory:'All visible events',unknownTime:'Unknown time',update:'Read updates',view3d:'3D view',view2d:'2D view',layout:'Switch layout',layoutSphere:'Sphere',layoutTower:'Ring tower',layoutPlane:'Plane',layoutTree:'Tree',canvas3d:'3D knowledge graph. Drag to rotate, wheel to zoom, select a node for sources.',historyHint:'Open this revision',warnings:'Evidence warnings',warningsKinds:'kinds',warningsItems:'entries',warningsHint:'click to expand',revDetail:'Revision detail',revKindEntry:'Entry revision',revKindGraph:'Graph rebuild',revAt:'at',revPrev:'previous',revHash:'revision hash',revSummaryHash:'summary hash',revGraphNodes:'nodes in that graph',revGraphEdges:'edges in that graph',revSourceHash:'source hash',revOwner:'owner',revCurrentOnly:'Entry revisions: showing the current text and sources; per-revision full-text replay is follow-up work.',revGraphNote:'Graph rebuild: the summary above describes that graph revision (nodes/edges/source hash); the old picture is not replayed.',ledger:'Autonomy ledger',dispatch:'dispatched',created:'created',claimed:'claimed',completed:'completed',failed:'failed',cancelled:'cancelled',ledgerSource:'source',ledgerObserved:'observed'
    };
    const array = value => Array.isArray(value) ? value : value == null ? [] : [value];
    const text = value => typeof value === 'string' ? value : value == null ? '' : String(value);
    const label = node => text(node.label || node.title || node.name || node.id);
    const kindColor = kind => ({member:'#8fdfe8',owner:'#8fdfe8',persona:'#8fdfe8',profile:'#8fdfe8',capability:'#c0a8ee',boundary:'#e2b275',domain:'#78c1eb',scene:'#99c9a2',experience:'#60dec1',memory:'#60dec1',source:'#9aabc2'}[kind] || '#91aec8');
    const hash = id => { let n=2166136261; for(const c of text(id)) {n^=c.charCodeAt(0);n=Math.imul(n,16777619);} return n>>>0; };
    const kindTally=(arr,field)=>arr.reduce((m,x)=>{const k=text(x&&x[field]||'unknown');m[k]=(m[k]||0)+1;return m;},{});const tally=(arr,field)=>Object.entries(kindTally(arr,field)).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+v).join(' + ');
/* ===== t218 roster projection (generated) ===== */
// t218 · 神经元 ↔ 现役名册自动投影（纯函数，无 I/O、无时钟）
//
// 语义（与 README 的「口径」一节一一对应）：
//   1. 权威现役名册 = 插件已读的 team.json 投影 snapshot.company.members。
//      readCompany 已经在该层过滤 status==='removed'，所以出现在这里的每条成员都是「现役席位」；
//      状态（idle/working/…）只作展示，不参与增删判定 —— 否则一个新状态值就会让真席位从画面上消失。
//   2. 岗位神经元（kind='position' 的 member 节点）严格由名册推导：
//        现役 = 名册里有的；退役 = 目录里有档案、名册里没有的。
//      没有任何硬编码的 id 清单，未来加席/退席只改 team.json。
//   3. 非席位身份（zero-one 这类 persona/lead）恒在，不算席位，也不受名册删减。
//   4. 退役席位：不再渲染 member/capability/scene 节点；但「记忆」节点保留并标 retiredOwner=true，
//      名下知识卡/能力/场景/记忆节点数进入 roster.retired[].retained 计数。
//      本模块不读也不写任何记忆文件 —— 历史证据与记忆在磁盘上原样保留。
//   5. 缺源（拿不到 members）或空册：**不改造**服务器载荷，只追加显式 warning 与 roster.state，
//      绝不按目录补位（复活），也绝不显示成 0 岗（假报空）。
//   6. 输出对同一输入完全确定（无时钟、无随机），30s 轮询不会因投影本身抖动；重复投影幂等
//      （同名告警只保留一条）。

const ROSTER_SCHEMA = 'company/roster-projection-v1';
const SAFE_OWNER_ID = /^[a-z0-9][a-z0-9-]{1,63}$/;
// 已知状态仅用于标注；未识别状态不改变现役判定（见语义 1）。
const KNOWN_MEMBER_STATUSES = ['idle', 'working', 'active', 'busy', 'waiting', 'paused', 'blocked', 'error', 'failed', 'restarting', 'starting', 'provisioning', 'initializing', 'deploying', 'ready', 'online'];

const asArray = value => (Array.isArray(value) ? value : []);
const asText = value => (typeof value === 'string' ? value : '');
const normName = value => asText(value).trim();

// 低风险哈希：只为 30s 轮询去抖提供一个稳定指纹（FNV-1a），不做安全用途。
function rosterDigest(value = {}) {
  const sorted = list => asArray(list).map(item => String(item)).sort();
  const input = JSON.stringify({
    state: value.state ?? null,
    active: sorted(value.activeIds),
    retired: sorted(value.retiredIds),
    unknown: sorted(asArray(value.unknownStatus).map(item => `${item.id}:${item.status}`)),
  });
  let n = 2166136261;
  for (const ch of input) { n ^= ch.charCodeAt(0); n = Math.imul(n, 16777619); }
  return (n >>> 0).toString(16).padStart(8, '0');
}

// 从 role 文本里取中文岗位名：「工程与样机｜衡机：机电与嵌入式…」→ 衡机；取不到就退回 id。
function displayNameFromRole(role, fallbackId) {
  const text = asText(role);
  const hit = text.match(/[｜|]\s*([^：:|]{1,24})\s*[：:]/);
  const name = hit ? hit[1].trim() : '';
  return name || fallbackId;
}

function readSource(snapshot) {
  // 未来服务端若已带 roster 段（schema 匹配且有 active/retired 数组），以它为准。
  const serverRoster = snapshot && snapshot.roster;
  if (serverRoster && serverRoster.schema === ROSTER_SCHEMA && Array.isArray(serverRoster.active) && Array.isArray(serverRoster.retired)) {
    return {
      state: asText(serverRoster.state) || 'ready',
      origin: 'snapshot.roster',
      // 防御：即使服务端 roster 里混入 status=removed 的记录，也不许把它变回现役神经元。
      members: asArray(serverRoster.active)
        .map(item => ({ id: normName(item && item.id) || normName(item && item.name), role: asText(item && item.role), status: asText(item && item.status) }))
        .filter(item => item.status !== 'removed'),
      // 已投影结果再投影时，退役名单由上一轮投影负责携带（不能因为目录里已没有退役 owner 就丢掉）。
      carriedRetired: asArray(serverRoster.retired),
      source: serverRoster.source ?? null,
    };
  }
  const company = snapshot && snapshot.company;
  if (!company || !Array.isArray(company.members)) {
    return { state: 'unavailable', origin: 'none', members: [], carriedRetired: null, source: null };
  }
  return {
    state: 'ready',
    origin: 'snapshot.company.members',
    // 只认 name：name 为空/非法就是不可用记录（不回退到会话 id，避免用易变的 session id 当神经元主键）。
    members: company.members.map(member => ({ id: normName(member && member.name), role: asText(member && member.role), status: asText(member && member.status) })),
    carriedRetired: null,
    source: company.source ?? null,
  };
}

function placeholders(snapshot) {
  const owners = asArray(snapshot && snapshot.owners);
  const lead = owners.filter(owner => owner && typeof owner.id === 'string' && owner.kind && owner.kind !== 'position');
  const catalogPositions = owners.filter(owner => owner && typeof owner.id === 'string' && owner.kind === 'position');
  return { lead, catalogPositions };
}

function countOwnerNodes(snapshot, kind, ownerId) {
  return asArray(snapshot && snapshot.nodes).filter(node => node && node.kind === kind && node.ownerId === ownerId).length;
}

function unknownOwnerPlaceholder(member) {
  return {
    id: member.id,
    displayName: displayNameFromRole(member.role, member.id),
    role: member.role || '名册席位（尚无证据档案）',
    kind: 'position',
    layer: [],
    domain: [],
    scenes: [],
    memoryRefs: [],
    knowledge: [],
    capabilities: [],
    boundaries: [],
    sources: [],
    aliases: [],
    declarationStatus: 'roster-only-no-evidence-profile',
  };
}

function pushWarnings(existing, notes) {
  // 去重：同一句告警只保留一条，重复投影（幂等）不会滚雪球。
  const out = [];
  for (const item of [...asArray(existing), ...asArray(notes)]) {
    if (item === null || item === undefined || item === '') continue;
    const key = typeof item === 'string' ? item : JSON.stringify(item);
    if (out.some(seen => (typeof seen === 'string' ? seen : JSON.stringify(seen)) === key)) continue;
    out.push(item);
  }
  return out;
}

// 主投影：输入服务器 snapshot，输出「神经元随现役名册」的新 snapshot（不改原对象）。
function applyRosterProjection(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return snapshot;
  const source = readSource(snapshot);
  const { lead, catalogPositions } = placeholders(snapshot);

  const seen = new Set();
  const invalid = [];
  const unknownStatus = [];
  const active = [];
  for (const member of asArray(source.members)) {
    const id = normName(member.id);
    if (!SAFE_OWNER_ID.test(id)) { invalid.push({ id: id || '(empty)', reason: 'INVALID_MEMBER_NAME' }); continue; }
    if (seen.has(id)) continue; // 同名重复只保留第一条（team.json 里同名历史记录不进现役）
    seen.add(id);
    active.push({ id, displayName: displayNameFromRole(member.role, id), role: asText(member.role), status: asText(member.status) || 'unknown' });
    if (!KNOWN_MEMBER_STATUSES.includes(asText(member.status))) unknownStatus.push({ id, status: asText(member.status) || '(missing)' });
  }

  const activeIds = active.map(item => item.id);
  // ready 但一条合法成员都没有 → 空册（显式状态，不改造载荷）。
  const state = source.state === 'ready' && !active.length ? 'empty' : source.state;
  // 缺源时没有任何名册可比对：不宣布任何人退役（宁可少说，不可凭目录臆断）。
  const retiredOwners = source.state === 'unavailable' ? [] : catalogPositions.filter(owner => !seen.has(owner.id));
  const sourceSha = asText(source.source && source.source.sha256);
  const sourceRef = sourceSha ? `${asText(source.source.kind) || 'team.json'}@${sourceSha.slice(0, 12)}` : (asText(source.source && source.source.kind) || 'team.json');

  // 退役名单：优先沿用上一轮投影携带的（保证重复投影幂等），否则由「目录有档案、名册没有」推导。
  const retired = Array.isArray(source.carriedRetired) && source.carriedRetired.length
    ? source.carriedRetired
        .filter(item => item && SAFE_OWNER_ID.test(normName(item.id)) && !seen.has(normName(item.id)))
        .map(item => ({
          id: normName(item.id),
          displayName: asText(item.displayName) || normName(item.id),
          role: asText(item.role),
          ...(item.provisional ? { provisional: true } : {}),
          retained: { knowledgeCards: 0, memoryRefs: 0, declaredCapabilities: 0, declaredScenes: 0, visibleMemoryNodes: 0, ...(item.retained ?? {}) },
          retainedNote: asText(item.retainedNote) || '记忆条目与知识卡仍在存储与投影中保留（memory 节点保留、文件不删）；只是不再作为现役岗位神经元渲染。',
        }))
    : retiredOwners.map(owner => ({
        id: owner.id,
        displayName: owner.displayName || owner.id,
        role: owner.role || '',
        // 空册未经确认：这些只是「若名册为空则会退席」的候选，标 provisional，不当作已发生的退役。
        provisional: state === 'empty' || undefined,
        retained: {
          knowledgeCards: asArray(owner.knowledge).length,
          memoryRefs: asArray(owner.memoryRefs).length,
          declaredCapabilities: asArray(owner.capabilities).length,
          declaredScenes: asArray(owner.scenes).length,
          visibleMemoryNodes: countOwnerNodes(snapshot, 'memory', owner.id),
        },
        retainedNote: '记忆条目与知识卡仍在存储与投影中保留（memory 节点保留、文件不删）；只是不再作为现役岗位神经元渲染。',
      }));
  const retiredIds = retired.map(item => item.id);

  const notes = [];
  if (state === 'unavailable') {
    notes.push('名册源缺失（snapshot.company.members 不可读）——保持服务器载荷原样，不按历史名册补位、不显示 0 岗。');
  } else if (state === 'empty') {
    notes.push('权威名册报告 0 名现役成员——保持服务器载荷原样并显式告警：不按目录补位（不复活退役岗），也不把空册当成「没有数据」。');
  } else {
    notes.push(`名册投影：现役 ${active.length} 岗（${sourceRef}）${retiredIds.length ? `；已退役 ${retired.map(item => `${item.displayName}(${item.id})`).join('、')} 的岗位神经元不再渲染，其记忆与证据保留` : ''}。`);
  }
  if (unknownStatus.length) notes.push(`名册投影：${unknownStatus.length} 名成员状态值未识别（${unknownStatus.map(item => `${item.id}:${item.status}`).join('、')}）——仍计入现役（team.json 该层已过滤 removed），仅状态展示不可信。`);
  if (invalid.length) notes.push(`名册投影：${invalid.length} 条成员记录没有合法 id（${invalid.map(item => item.id).join('、')}），无法建神经元，已跳过。`);

  const roster = {
    schema: ROSTER_SCHEMA,
    state,
    origin: source.origin,
    source: source.source,
    active,
    activeCount: active.length,
    activeIds,
    retired,
    retiredCount: retired.length,
    retiredIds,
    unknownStatus,
    invalidEntries: invalid,
    leadOwnerIds: lead.map(owner => owner.id),
    notes,
    digest: rosterDigest({ state, activeIds: [...activeIds].sort(), retiredIds: [...retiredIds].sort(), unknownStatus }),
    boundary: [
      '只按权威名册投影；不读缓存名册、不按目录补位。',
      '退役 = 目录有档案、名册没有；只影响岗位神经元渲染，不删记忆/证据。',
      '状态值只做展示；缺源与空册保持原样并显式告警。',
    ],
  };
  roster.digest = rosterDigest(roster);

  // 缺源/空册：不动服务器载荷，只加 roster 与告警（不假报空、不复活）。
  if (state === 'unavailable' || state === 'empty') {
    return { ...snapshot, roster, warnings: pushWarnings(snapshot.warnings, notes) };
  }

  const activeSet = new Set(activeIds);
  const leadSet = new Set(lead.map(owner => owner.id));
  const owners = asArray(snapshot.owners).filter(owner => owner && (leadSet.has(owner.id) || activeSet.has(owner.id)));
  for (const member of active) {
    if (owners.some(owner => owner.id === member.id)) continue;
    owners.push(unknownOwnerPlaceholder(member));
  }

  const retiredSet = new Set(retiredIds);
  const statusById = new Map(active.map(item => [item.id, item.status]));
  const nodes = [];
  for (const node of asArray(snapshot.nodes)) {
    if (!node || typeof node !== 'object') continue;
    if (node.kind === 'member') {
      // 岗位神经元只留现役席位；主控（persona/lead，如 zero-one）不是席位，恒在。
      if (!activeSet.has(node.ownerId) && !leadSet.has(node.ownerId)) continue;
      nodes.push({ ...node, rosterActive: activeSet.has(node.ownerId), rosterStatus: statusById.get(node.ownerId) ?? null, rosterSource: sourceSha || null });
      continue;
    }
    if (activeSet.has(node.ownerId) || leadSet.has(node.ownerId)) { nodes.push(node); continue; }
    if (retiredSet.has(node.ownerId)) {
      if (node.kind === 'memory') nodes.push({ ...node, retiredOwner: true });
      continue; // 退役席位的 capability/scene 声明不再进现役图
    }
    nodes.push(node);
  }
  const nodeIds = new Set(nodes.map(node => node.id));
  // 名册里有、服务器还没建的席位（如刚加入的 hengji）：补一个「只声明名册、无证据档案」的神经元。
  for (const member of active) {
    const id = `member:${member.id}`;
    if (nodeIds.has(id)) continue;
    const owner = owners.find(item => item.id === member.id) ?? unknownOwnerPlaceholder(member);
    nodes.push({
      id,
      ownerId: member.id,
      kind: 'member',
      type: 'member',
      label: owner.displayName || member.id,
      status: 'declared',
      visibility: 'public-profile',
      domain: asArray(owner.domain),
      scenes: asArray(owner.scenes),
      sourceIds: [],
      rosterActive: true,
      rosterProjected: true,
      rosterStatus: member.status,
      rosterSource: sourceSha || null,
    });
    nodeIds.add(id);
  }
  const edges = asArray(snapshot.edges).filter(edge => edge && nodeIds.has(edge.from ?? edge.source) && nodeIds.has(edge.to ?? edge.target));

  const metrics = {
    ...(snapshot.metrics ?? {}),
    owners: owners.length,
    nodes: nodes.length,
    edges: edges.length,
    activeSeats: active.length,
    retiredSeats: retired.length,
  };

  return { ...snapshot, owners, nodes, edges, metrics, roster, warnings: pushWarnings(snapshot.warnings, notes) };
}

// 给「连接失败/保留旧快照」用：把上一次成功投影标记为 stale，不把它当成新真值。
function markRosterStale(snapshot, reason = '') {
  if (!snapshot || !snapshot.roster) return snapshot;
  if (snapshot.roster.state === 'stale') return snapshot; // 幂等：连续失败不滚雪球加 warning
  return {
    ...snapshot,
    roster: { ...snapshot.roster, state: 'stale', staleReason: reason || 'snapshot fetch failed; showing last successful projection' },
    warnings: pushWarnings(snapshot.warnings, ['名册投影：本次拉取失败，画面为上一有效快照（已标记 stale），不代表当前名册。']),
  };
}
/* ===== /t218 roster projection ===== */
    function filterGraph(snapshot, filters) {
      if (!snapshot) return { nodes:[], edges:[] };
      const owners = new Map(snapshot.owners.map(o=>[o.id,o]));
      const q=filters.query.trim().toLocaleLowerCase();
      const nodes=snapshot.nodes.filter(n=>{
        const o=owners.get(n.ownerId);
        const domains=array(n.domain).concat(array(o?.domain)); const layers=array(n.layer).concat(array(o?.layer));
        const scenes=array(n.scene).concat(array(n.scenes),array(o?.scenes));
        const hay=[label(n),n.id,n.kind,n.status,n.visibility,o?.displayName,o?.role,...domains,...scenes,...layers].map(text).join(' ').toLocaleLowerCase();
        return (!filters.owner || n.ownerId===filters.owner || (n.kind==='owner' && n.id===filters.owner)) && (!q || hay.includes(q)) && (!filters.domain || domains.includes(filters.domain)) && (!filters.scene || scenes.includes(filters.scene)) && (!filters.layer || layers.includes(filters.layer)) && (!filters.kind || n.kind===filters.kind) && (!filters.visibility || n.visibility===filters.visibility);
      });
      const ids=new Set(nodes.map(n=>n.id));
      return { nodes,edges:snapshot.edges.filter(e=>ids.has(e.from??e.source)&&ids.has(e.to??e.target)) };
    }
    function validateSnapshot(data) {
      if (!data || !Array.isArray(data.owners)||!Array.isArray(data.nodes)||!Array.isArray(data.edges)||!Array.isArray(data.history)) throw new Error('SNAPSHOT_SCHEMA: owners/nodes/edges/history must be arrays');
      const ids=new Set();
      for(const n of data.nodes){if(typeof n.id!=='string'||ids.has(n.id))throw new Error('SNAPSHOT_SCHEMA: invalid or duplicate node id');ids.add(n.id);}
      return data;
    }
    async function request(path, signal, body) {
      const boundedSignal=AbortSignal.any([signal,AbortSignal.timeout(15000)]);
      const res=await fetch(API+path,{signal:boundedSignal,credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
      let data;try{data=await res.json();}catch{throw new Error(`HTTP ${res.status}: response is not JSON`);}
      if(!res.ok || data.ok===false)throw new Error(`${data.error?.code || 'HTTP '+res.status}: ${data.error?.message || res.statusText}`);
      return data;
    }
    // —— 面板 v3 · 2D 图谱：主体放射式布局（11 瓣花）+ 中心辐条 + 自适应椭圆 + 发光节点 + 径向标签 ——
    const GRAPH_STRETCH = 1.9;                      // 横纵各向异性上限（宽扁画布下避免压成一条线）
    const GRAPH_MARGIN = 16;
    const isOwnerKind = kind => ['member','owner','persona','profile'].includes(kind);
    const layerRank = kind => kind === 'capability' ? 1 : kind === 'scene' ? 2 : (kind === 'memory' || kind === 'experience' ? 3 : 1);
    const rgba = (hex, a) => {
      const s = text(hex).replace('#', '');
      const n = s.length === 3 ? s.split('').map(c => c + c).join('') : s;
      const v = parseInt(n.slice(0, 6), 16);
      if (!Number.isFinite(v)) return 'rgba(145,174,200,' + a + ')';
      return 'rgba(' + ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + a + ')';
    };
    // 布局：主体均分在半径 140 的环上；其下辖节点在该主体扇区内做一次紧凑展开 → 11 瓣花形
    function layoutGraph(nodes, owners, cache) {
      const ownerIds = owners.map(o => o.id);
      const total = Math.max(ownerIds.length, 1);
      const R0 = 140, sector = Math.PI * 2 / total;
      const kids = new Map();
      for (const n of nodes) {
        if (isOwnerKind(n.kind)) continue;
        const key = ownerIds.includes(n.ownerId) ? n.ownerId : '';
        if (!kids.has(key)) kids.set(key, []);
        kids.get(key).push(n);
      }
      const out = [];
      for (const n of nodes) {
        if (isOwnerKind(n.kind)) {
          // 真数据里主体节点 id 是 member:<ownerId>，owner 名单里是裸 ownerId：按 ownerId 查，查不到再退回 id。
          const oi = Math.max(0, ownerIds.indexOf(n.ownerId ?? n.id) >= 0 ? ownerIds.indexOf(n.ownerId ?? n.id) : ownerIds.indexOf(n.id));
          const a = -Math.PI / 2 + oi * sector;
          const p = { x: Math.cos(a) * R0, y: Math.sin(a) * R0 };
          cache.set(n.id, p);
          out.push({ ...n, ...p, isOwner: true });
          continue;
        }
        const key = ownerIds.includes(n.ownerId) ? n.ownerId : '';
        const list = kids.get(key) || [];
        const card = Math.max(list.length, 1);
        const idx = Math.max(0, list.indexOf(n));
        const a0 = key ? -Math.PI / 2 + Math.max(0, ownerIds.indexOf(key)) * sector : 0;
        const spread = sector * 0.92;
        const off = card > 1 ? (idx / (card - 1) - 0.5) * spread : 0;
        const k = hash(n.id);
        const r = R0 + 36 + (layerRank(n.kind) - 1) * 20 + (k % 12);
        const angle = a0 + off + (((k >>> 7) % 100) / 100 - 0.5) * 0.10;
        const p = cache.get(n.id) || { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
        cache.set(n.id, p);
        out.push({ ...n, ...p, isOwner: false });
      }
      return out;
    }
    function Graph({nodes,edges,owners,selected,onSelect,t,view,setView,positions}) {
      const ref = useRef(null), size = useRef({ w: 600, h: 500 }), drag = useRef(null), points = useRef([]), draw = useRef(null), hover = useRef('');
      const placed = useMemo(() => layoutGraph(nodes, owners, positions.current), [nodes, owners, positions]);
      // 屏幕映射：世界坐标 → 画布椭圆（纵向吃满，横向最多拉伸 1.9 倍）
      const metrics = () => {
        const { w, h: ht } = size.current;
        let extent = 0;
        for (const p of placed) extent = Math.max(extent, Math.hypot(p.x, p.y));
        extent = Math.max(80, extent + GRAPH_MARGIN);
        const availY = Math.max(40, ht / 2 - 22), availX = Math.max(60, w / 2 - 28);
        const sy = availY / extent;
        const sx = Math.min(availX / extent, sy * GRAPH_STRETCH);
        return { w, ht, extent, sx: sx * view.zoom, sy: sy * view.zoom, cx: w / 2 + view.x, cy: ht / 2 + view.y };
      };
      useEffect(() => {
        const canvas = ref.current; if (!canvas) return;
        const render = () => {
          const { w, ht, sx, sy, cx, cy } = metrics();
          const dpr = Math.min(window.devicePixelRatio || 1, 2), ctx = canvas.getContext('2d');
          canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(ht * dpr));
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(w, ht) * .8);
          bg.addColorStop(0, '#0d1624'); bg.addColorStop(.5, '#0a0f18'); bg.addColorStop(1, '#05070c');
          ctx.fillStyle = bg; ctx.fillRect(0, 0, w, ht);
          const co = Math.cos(view.angle), si = Math.sin(view.angle);
          const toScreen = p => ({ x: cx + (p.x * co - p.y * si) * sx, y: cy + (p.x * si + p.y * co) * sy });
          // 导引椭圆环 + 极细点阵
          ctx.save();
          ctx.strokeStyle = 'rgba(122,150,200,.05)'; ctx.lineWidth = 1;
          for (const rr of [140, 200, 258]) { ctx.beginPath(); ctx.ellipse(cx, cy, rr * sx, rr * sy, 0, 0, Math.PI * 2); ctx.stroke(); }
          ctx.fillStyle = 'rgba(122,150,200,.07)';
          const step = Math.max(22, 46 * Math.min(sx, sy));
          for (let x = ((cx % step) + step) % step; x < w; x += step)
            for (let y = ((cy % step) + step) % step; y < ht; y += step) ctx.fillRect(x, y, 1, 1);
          ctx.restore();
          // 中枢微光：让中心不至于空成黑洞
          const hub = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(28, 34 * Math.min(sx, sy)));
          hub.addColorStop(0, 'rgba(139,124,255,.10)'); hub.addColorStop(1, 'rgba(139,124,255,0)');
          ctx.fillStyle = hub; ctx.beginPath(); ctx.arc(cx, cy, Math.max(28, 34 * Math.min(sx, sy)), 0, Math.PI * 2); ctx.fill();
          const pts = placed.map(p => { const pos = positions.current.get(p.id) || p; return { ...p, ...toScreen(pos) }; });
          points.current = pts;
          const byId = new Map(pts.map(p => [p.id, p]));
          const near = new Set();
          if (selected) {
            near.add(selected);
            for (const e of edges) {
              const a = e.from ?? e.source, b = e.to ?? e.target;
              if (a === selected && b) near.add(b); else if (b === selected && a) near.add(a);
            }
          }
          const fading = Boolean(selected);
          // 中心辐条：给 11 个主体各拉一条极淡的径向线，形成「中枢 → 星群」的骨架
          // v5.1 花瓣底光：每瓣一圈极淡径向光，给 11 瓣体积感（替代"蜘蛛网"观感）
          for (const p of pts) {
            if (!p.isOwner) continue;
            const pr = Math.max(40, 78 * Math.min(sx, sy));
            const petal = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, pr);
            petal.addColorStop(0, rgba(kindColor(p.kind), .07));
            petal.addColorStop(1, rgba(kindColor(p.kind), 0));
            ctx.fillStyle = petal; ctx.beginPath(); ctx.arc(p.x, p.y, pr, 0, Math.PI * 2); ctx.fill();
          }
          for (const p of pts) {
            if (!p.isOwner) continue;
            const dim = fading && !near.has(p.id), hot = p.id === hover.current;
            const g = ctx.createLinearGradient(cx, cy, p.x, p.y);
            g.addColorStop(0, hot ? 'rgba(139,124,255,.30)' : 'rgba(139,124,255,.07)');
            g.addColorStop(1, 'rgba(139,124,255,.01)');
            ctx.strokeStyle = g; ctx.globalAlpha = dim ? .22 : 1; ctx.lineWidth = hot ? 1.6 : .9;
            ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p.x, p.y); ctx.stroke();
          }
          ctx.globalAlpha = 1;
          // 连线：二次贝塞尔微弧 + 两端染色渐变
          for (const e of edges) {
            const a = byId.get(e.from ?? e.source), b = byId.get(e.to ?? e.target);
            if (!a || !b) continue;
            const hot = Boolean(selected) && (a.id === selected || b.id === selected);
            const dim = fading && !hot;
            const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
            const bend = (((hash(a.id + '|' + b.id) % 200) / 100) - 1) * 0.11 * len;
            const qx = (a.x + b.x) / 2 - dy / len * bend, qy = (a.y + b.y) / 2 + dx / len * bend;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(qx, qy, b.x, b.y);
            if (hot) {
              const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
              g.addColorStop(0, rgba(kindColor(a.kind), .62)); g.addColorStop(1, rgba(kindColor(b.kind), .62));
              ctx.strokeStyle = g; ctx.lineWidth = 1.35; ctx.globalAlpha = .95;
            } else {
              ctx.strokeStyle = dim ? 'rgba(110,150,200,.05)' : 'rgba(120,162,208,.30)';
              ctx.lineWidth = dim ? .7 : .85; ctx.globalAlpha = 1;
            }
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          // 节点：外发光 + 实心核 + 高光点（主体加环）
          for (const p of pts) {
            const isOwner = p.isOwner, active = p.id === selected, isHover = p.id === hover.current;
            const dim = fading && !near.has(p.id), color = kindColor(p.kind);
            const r = (active ? 7.8 : isOwner ? 7 : 3.6) * (isHover ? 1.22 : 1);
            const halo = r * (active ? 7 : isOwner ? 5.4 : 4.4);
            ctx.globalAlpha = dim ? .22 : 1;
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, halo);
            g.addColorStop(0, rgba(color, active ? .6 : .44));
            g.addColorStop(.45, rgba(color, .13));
            g.addColorStop(1, rgba(color, 0));
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, halo, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,.82)';
            ctx.beginPath(); ctx.arc(p.x - r * .32, p.y - r * .32, Math.max(.7, r * .3), 0, Math.PI * 2); ctx.fill();
            if (isOwner || active || isHover) {
              ctx.strokeStyle = rgba(color, active ? .9 : .48); ctx.lineWidth = 1.1;
              ctx.beginPath(); ctx.arc(p.x, p.y, r + 3.9, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.globalAlpha = 1;
          }
          // v5: 选中涟漪（两层同心环，低 alpha，静态截图也能看到选中焦点）
          for (const p of pts) {
            if (p.id !== selected) continue;
            const rc = kindColor(p.kind);
            ctx.strokeStyle = rgba(rc, .22); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = rgba(rc, .10); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p.x, p.y, 24, 0, Math.PI * 2); ctx.stroke();
          }
          // 标签：沿径向朝外摆放，带底衬；同一帧内做矩形去重，避免互相压死
          ctx.textBaseline = 'middle';
          const showAll = view.zoom > 1.25, taken = [];
          const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
          const order = pts.slice().sort((m, n) => (n.isOwner ? 1 : 0) - (m.isOwner ? 1 : 0));
          for (const p of order) {
            const isOwner = p.isOwner, active = p.id === selected, isHover = p.id === hover.current;
            if (!(isOwner || active || isHover || showAll || p.kind === 'capability')) continue;
            if (fading && !near.has(p.id)) continue;
            const full = label(p).replace(/^(neuron|dispatch|memory|capability|scene):/, ''); const raw = full.length > 12 ? full.slice(0, 11) + '…' : full;
            if (!raw) continue;
            const ang = Math.atan2(p.y - cy, p.x - cx), ca = Math.cos(ang), sa = Math.sin(ang);
            const right = ca >= -0.2;
            ctx.font = (active ? '600 12px' : isOwner ? '600 11.5px' : '10.5px') + ' "Microsoft YaHei UI",-apple-system,sans-serif';
            const tw = ctx.measureText(raw).width, bw = tw + 12, bh = 19;
            const gap = isOwner ? 12 : 9;
            const ax = p.x + ca * gap, ay = p.y + sa * gap;
            const box = { x: right ? ax : ax - bw, y: ay - bh / 2, w: bw, h: bh }; box.x = Math.min(Math.max(4, box.x), w - bw - 4);
            if (!isOwner && !active && taken.some(r => overlaps(box, r))) continue;
            taken.push(box);
            ctx.fillStyle = isOwner || active ? 'rgba(6,9,14,.84)' : 'rgba(6,9,14,.70)';
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(box.x, box.y, bw, bh, 7); else ctx.rect(box.x, box.y, bw, bh);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1; ctx.stroke();
            if (active) { ctx.strokeStyle = 'rgba(139,124,255,.7)'; ctx.lineWidth = 1; ctx.stroke(); }
            ctx.fillStyle = active ? '#f2fdff' : isOwner ? '#dde7f4' : '#9fb0c6';
            ctx.textAlign = right ? 'left' : 'right';
            ctx.fillText(raw, right ? box.x + 6 : box.x + bw - 6, box.y + bh / 2 + .5);
          }
          if (!pts.length) {
            ctx.fillStyle = '#93a3b8'; ctx.font = '13px "Microsoft YaHei UI",sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(t('noNodes'), w / 2, ht / 2);
          }
        };
        draw.current = render;
        const resize = new ResizeObserver(entries => { const r = entries[0].contentRect; size.current = { w: Math.max(1, r.width), h: Math.max(1, r.height) }; render(); });
        resize.observe(canvas); render();
        return () => { resize.disconnect(); draw.current = null; };
      }, [placed, edges, selected, view, t, positions]);
      const local = e => { const r = ref.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const hit = (p, pad) => points.current.find(n => Math.hypot(n.x - p.x, n.y - p.y) < (pad || 13));
      const down = e => {
        if (e.button !== 0) return;
        const p = local(e), node = hit(p);
        drag.current = { start: p, last: p, node: node && node.id, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      };
      const move = e => {
        const d = drag.current, p = local(e);
        if (!d) {
          const node = hit(p), id = node ? node.id : '';
          if (id !== hover.current) { hover.current = id; ref.current.style.cursor = id ? 'pointer' : 'grab'; draw.current && draw.current(); }
          return;
        }
        const dx = p.x - d.last.x, dy = p.y - d.last.y;
        d.moved = d.moved || Math.hypot(p.x - d.start.x, p.y - d.start.y) > 4;
        d.last = p;
        const { sx, sy } = metrics();
        const co = Math.cos(view.angle), si = Math.sin(view.angle);
        if (d.node) {
          const old = positions.current.get(d.node);
          if (old) positions.current.set(d.node, { x: old.x + (dx * co + dy * si) / sx, y: old.y + (-dx * si + dy * co) / sy });
          draw.current && draw.current();
        } else setView(v => ({ ...v, x: v.x + dx, y: v.y + dy }));
      };
      const up = () => { const d = drag.current; drag.current = null; if (d && !d.moved && d.node) onSelect(d.node); };
      const leave = () => { if (!drag.current && hover.current) { hover.current = ''; draw.current && draw.current(); } };
      useEffect(() => { const el = ref.current; const wheel = e => { e.preventDefault(); setView(v => ({ ...v, zoom: Math.max(.35, Math.min(4, v.zoom * Math.exp(-e.deltaY * .001))) })); }; el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel); }, [setView]);
      return h('canvas', { ref, className: 'zoc-canvas', role: 'img', tabIndex: 0, 'aria-label': t('canvas'), onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerLeave: leave, onPointerCancel: () => { drag.current = null; }, onKeyDown: e => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', 'r', 'R'].includes(e.key)) { e.preventDefault(); setView(v => e.key.toLowerCase() === 'r' ? { x: 0, y: 0, zoom: 1, angle: 0 } : { ...v, x: v.x + (e.key === 'ArrowLeft' ? -25 : e.key === 'ArrowRight' ? 25 : 0), y: v.y + (e.key === 'ArrowUp' ? -25 : e.key === 'ArrowDown' ? 25 : 0), zoom: Math.max(.35, Math.min(4, v.zoom * (e.key === '+' || e.key === '=' ? 1.2 : e.key === '-' ? 1 / 1.2 : 1))) }); } } });
    }
    // —— 3D 视图（t197 质感重做）：真实透视景深 + 球体材质（径向渐变/rim/接触阴影）+ 深度分层微弧边 + 星空暗角背景 + 分层两行标签 + rAF 动效（自转/拖拽惯性/缩放阻尼/FPS 读数）——
    const SHAPES=['sphere','tower','plane','tree'];
    const SHAPE_LABEL={sphere:'layoutSphere',tower:'layoutTower',plane:'layoutPlane',tree:'layoutTree'};
    const SHELL_R=[0.52,0.98,1.38,1.72];
    const layerOf=kind=>['member','owner','persona','profile'].includes(kind)?0:kind==='capability'?1:kind==='scene'?2:(kind==='memory'||kind==='experience'?3:1);
    function place3D(nodes,shape){
      const groups=[[],[],[],[]];
      for(const n of nodes)groups[layerOf(n.kind)].push(n);
      const out=new Map();
      groups.forEach((list,li)=>{
        const total=list.length||1,R=SHELL_R[li];
        list.forEach((n,i)=>{
          const k=hash(n.id),t=((k>>>3)%997)/997,u=((k>>>13)%997)/997;
          let p;
          if(shape==='tower'){const a=(i/total)*Math.PI*2+li*.35,RR=.62+li*.52;p={x:Math.cos(a)*RR,y:1.1-li*.56,z:Math.sin(a)*RR};}
          else if(shape==='plane'){const cols=Math.ceil(Math.sqrt(total)),gx=(i%cols)/Math.max(1,cols-1)-.5,gy=Math.floor(i/cols)/Math.max(1,Math.ceil(total/cols)-1)-.5;p={x:gx*1.7,y:(1.5-li)*.42,z:gy*1.5+(t-.5)*.03};}
          else if(shape==='tree'){const spread=.18+li*.34;p={x:(i/Math.max(1,total-1)-.5)*(1.1+spread)+(u-.5)*.12,y:1.28-li*.72,z:(t-.5)*.55};}
          else {const phi=Math.acos(1-2*((i+.5)/total)),theta=Math.PI*(1+Math.sqrt(5))*(i+.5)+li*.7;p={x:R*Math.sin(phi)*Math.cos(theta),y:R*Math.cos(phi),z:R*Math.sin(phi)*Math.sin(theta)};}
          out.set(n.id,p);
        });
      });
      return out;
    }
    // 材质颜色工具：hex → 通道；深度 d∈[0,1] 下做降饱和 + 明度向背景靠（降对比）
    const hexRgb=hex=>{const s=text(hex).replace('#','');const n=s.length===3?s.split('').map(c=>c+c).join(''):s;const v=parseInt(n.slice(0,6),16);if(!Number.isFinite(v))return[145,174,200];return[(v>>16)&255,(v>>8)&255,v&255];};
    const mix3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
    const rgbStr=(c,a)=>{a=a==null?1:a;return'rgba('+(c[0]|0)+','+(c[1]|0)+','+(c[2]|0)+','+a+')';};
    const depthColor=(hex,d)=>{const c=hexRgb(hex),desat=mix3(c,[96,106,122],.72*d),lift=mix3(desat,[9,12,20],.5*d);
      return{base:lift,hi:mix3(lift,[255,255,255],.66*(1-.5*d)),lo:mix3(lift,[2,4,9],.6),rim:mix3(lift,[205,220,245],.45*(1-d))};};
    // 深度颜色缓存：按 hex+深度分桶复用（避免每帧数百次数组/字符串分配引发 GC 长帧）
    const colCache=new Map();
    const depthColCached=(hex,d)=>{const key=hex+'@'+Math.round(d*24);let c=colCache.get(key);if(!c){c=depthColor(hex,d);colCache.set(key,c);}return c;};
    // 标签排版缓存：全文×字号×字重×最大宽 → 两行截断结果（消除每帧逐字符 measureText 的长帧风险）
    const labelCache=new Map();
    const labelMetrics=(ctx,full,fs,weight,maxW)=>{
      const key=full+'\u0001'+fs+'\u0001'+weight+'\u0001'+maxW;
      let lm=labelCache.get(key);
      if(!lm){
        lm={line1:full,line2:'',wText:0};
        if(ctx.measureText(full).width>maxW){
          let cut=full.length;
          while(cut>1&&ctx.measureText(full.slice(0,cut)).width>maxW)cut--;
          lm.line1=full.slice(0,cut);
          let rest=full.slice(cut);
          if(rest){while(rest.length&&ctx.measureText(rest+'…').width>maxW)rest=rest.slice(0,-1);lm.line2=rest+'…';}
          else{lm.line1=lm.line1.slice(0,-1)+'…';}
        }
        lm.wText=Math.max(ctx.measureText(lm.line1).width,lm.line2?ctx.measureText(lm.line2).width:0);
        if(labelCache.size>400)labelCache.clear();
        labelCache.set(key,lm);
      }
      return lm;
    };
    function Graph3D({nodes,edges,selected,onSelect,t,cam,setCam,shape}) {
      const ref=useRef(null),hudRef=useRef(null),size=useRef({w:600,h:500}),drag=useRef(null),hits=useRef([]),hoverId=useRef('');
      const placed=useMemo(()=>place3D(nodes,shape),[nodes,shape]);
      const dataRef=useRef({nodes,edges,placed,selected});dataRef.current={nodes,edges,placed,selected};
      const onSelectRef=useRef(onSelect);onSelectRef.current=onSelect;
      const camRef=useRef(cam);camRef.current=cam;
      const syncSent=useRef(null);
      const st=useRef({yaw:cam.yaw??-0.62,pitch:cam.pitch??0.34,zoom:cam.zoom??1,targetZoom:cam.zoom??1,velYaw:0,velPitch:0,down:false,lastInteract:performance.now()});
      useEffect(()=>{
        const canvas=ref.current;if(!canvas)return;
        const ctx=canvas.getContext('2d');
        canvas.style.cursor='grab';
        const AUTO=0.024;
        let seed=hash('zoc3d-stars');
        const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
        const stars=[];for(let i=0;i<150;i++)stars.push({x:rnd(),y:rnd(),r:.6+rnd()*1.5,a:.08+rnd()*.4,layer:rnd()>.55?1:0,ph:rnd()*6.283,sp:.4+rnd()*1.7});
        const win={ms:[],on:true};
        const lfBuf=[];
        const rmRing=[];
        const resetFps=()=>{win.ms.length=0;lfBuf.length=0;rmRing.length=0;win.on=true;setTimeout(()=>{win.on=false;},4200);};
        const dbg={fps:0,frame:0,cam:{},nodes:[],nodeCount:0,edgeCount:0,edgeSample:null,labelSample:null,fpsWin:win.ms,longFrames:lfBuf,renderMsRing:rmRing,_resetFps:resetFps};
        window.__zoc3d=dbg;
        let last=performance.now(),frameNo=0,lastSync=0,raf=0,spaceCache=null,vigCache=null;
        const render=now=>{
          const t0=performance.now();
          const{edges:ed,placed:pl,selected:sel}=dataRef.current;
          const allNodes=dataRef.current.nodes;
          const{w,h:ht}=size.current;
          const dpr=Math.min(window.devicePixelRatio||1,2);
          const cw=Math.max(1,Math.round(w*dpr)),ch=Math.max(1,Math.round(ht*dpr));
          if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
          ctx.setTransform(dpr,0,0,dpr,0,0);
          const cst=st.current;
          const S=Math.min(w,ht)*.56*cst.zoom,CX=w/2,CY=ht/2;
          const cy=Math.cos(cst.yaw),sy=Math.sin(cst.yaw),cp=Math.cos(cst.pitch),sp=Math.sin(cst.pitch),dist=5.2,focal=3.3;
          const project=p=>{const x1=p.x*cy+p.z*sy,z1=-p.x*sy+p.z*cy,y2=p.y*cp-z1*sp,z2=p.y*sp+z1*cp,k=focal/Math.max(.35,dist-z2);return{x:CX+x1*k*S,y:CY-y2*k*S,z:z2,k};};
          // 1) 背景：深空渐变 + 双星云微光（静态 → 离屏缓存，帧内只 drawImage）
          if(!spaceCache||spaceCache.w!==Math.round(w)||spaceCache.h!==Math.round(ht)){
            if(!spaceCache)spaceCache={w:0,h:0,img:null};
            spaceCache.w=Math.round(w);spaceCache.h=Math.round(ht);
            const sc=document.createElement('canvas');
            sc.width=Math.max(2,Math.round(w));sc.height=Math.max(2,Math.round(ht));
            const sg=sc.getContext('2d');
            const bg2=sg.createLinearGradient(0,0,0,ht);
            bg2.addColorStop(0,'#0a1120');bg2.addColorStop(.55,'#070b14');bg2.addColorStop(1,'#04070c');
            sg.fillStyle=bg2;sg.fillRect(0,0,w,ht);
            const neb2=(nx,ny,nr,nc)=>{const g=sg.createRadialGradient(nx,ny,0,nx,ny,nr);g.addColorStop(0,nc);g.addColorStop(1,'rgba(0,0,0,0)');sg.fillStyle=g;sg.fillRect(0,0,w,ht);};
            neb2(w*.78,ht*.22,Math.max(w,ht)*.52,'rgba(88,118,190,.05)');
            neb2(w*.16,ht*.84,Math.max(w,ht)*.56,'rgba(150,108,205,.038)');
            spaceCache.img=sc;
          }
          ctx.drawImage(spaceCache.img,0,0);
          // 星尘：150 颗直接逐帧绘制（每帧仅 150 次 fillRect，消除 500ms 整层离屏重建的周期性长帧；near 层带 yaw 视差卷绕）
          for(const sd of stars){
            const tw=.68+.32*Math.sin(now*.001*sd.sp+sd.ph);
            let X=sd.x*w;if(sd.layer)X=(X+(cst.yaw*.03%1+1)%1*w)%w;
            ctx.fillStyle='rgba(205,222,255,'+(sd.a*tw).toFixed(3)+')';
            ctx.fillRect(X,sd.y*ht,sd.r,sd.r);
          }
          ctx.lineWidth=1;
          const ga=z=>Math.max(.018,.115-((z+1.8)/3.6)*.1);
          const gridLine=(p0,p1)=>{let pv=null;for(let i=0;i<=8;i++){const tt=i/8;const P=project({x:p0.x+(p1.x-p0.x)*tt,y:p0.y,z:p0.z+(p1.z-p0.z)*tt});if(pv){ctx.strokeStyle='rgba(120,154,214,'+ga((P.z+pv.z)/2).toFixed(3)+')';ctx.beginPath();ctx.moveTo(pv.x,pv.y);ctx.lineTo(P.x,P.y);ctx.stroke();}pv=P;}};
          for(let g=-5;g<=5;g++){gridLine({x:-1.6,y:-1.45,z:g*.32},{x:1.6,y:-1.45,z:g*.32});gridLine({x:g*.32,y:-1.45,z:-1.6},{x:g*.32,y:-1.45,z:1.6});}
          // 2) 投影 + 深度归一
          const proj=new Map();
          for(const n of allNodes){const p=pl.get(n.id);if(p)proj.set(n.id,Object.assign(project(p),{node:n}));}
          let zmin=1e9,zmax=-1e9;
          for(const p of proj.values()){if(p.z<zmin)zmin=p.z;if(p.z>zmax)zmax=p.z;}
          const zspan=Math.max(.6,zmax-zmin);
          // d=0 近（z 最大）→ 1 远（z 最小）：所有材质/透明度/饱和度公式按“d 越大越远”计算
          const depthOf=z=>Math.min(1,Math.max(0,1-(z-zmin)/zspan));
          // 3) 边：全部画在节点之前（z 序在后），微弧 + 线宽/透明度随深度衰减
          let edgeCount=0,edgeBest=null,edgeBestD=1e9;
          for(const e of ed){
            const a=proj.get(e.from??e.source),b=proj.get(e.to??e.target);
            if(!a||!b)continue;
            edgeCount++;
            const d=depthOf((a.z+b.z)/2);
            const hot=sel&&(a.node.id===sel||b.node.id===sel);
            const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
            const bend=Math.min(len*.16,22)*(.3+.7*d);
            const qx=(a.x+b.x)/2-dy/len*bend,qy=(a.y+b.y)/2+dx/len*bend;
            ctx.strokeStyle=rgbStr((hot?depthColCached('#7fe3ee',d):depthColCached('#6f92b8',d)).base,hot?.8:Math.max(.10,.5-.42*d));
            ctx.lineWidth=hot?1.5:Math.max(.5,1.55-1.08*d);
            ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(qx,qy,b.x,b.y);ctx.stroke();
            const mx=.25*a.x+.5*qx+.25*b.x,my=.25*a.y+.5*qy+.25*b.y;
            const dd=Math.hypot(mx-CX,my-CY);
            if(dd<edgeBestD){edgeBestD=dd;edgeBest={x:Math.round(mx),y:Math.round(my)};}
          }
          // 4) 节点：远→近画家顺序（z 小=远，先画远、后画近，近的压住远的）；材质 = 左上径向高光 + rim + 底部接触阴影；主节点极淡呼吸环（无大范围 glow）
          const order=[...proj.values()].sort((p,q)=>p.z-q.z);
          const hitsNear=[];
          const dbgNodes=[];
          let labelSample=null;
          const taken=[];
          const discs=[],queue=[],labelInfo=new Map();
          for(const p of order){
            const n=p.node,isOwner=layerOf(n.kind)===0,active=n.id===sel,isHover=n.id===hoverId.current;
            const d=depthOf(p.z);
            const r=Math.max(1.2,(active?9.6:isOwner?7.4:4.7)*p.k*cst.zoom);
            const col=depthColCached(kindColor(n.kind),d);
            const alpha=active?1:Math.max(.4,.95-.46*d);
            hitsNear.push({id:n.id,x:p.x,y:p.y,z:p.z,r:r+4});
            ctx.globalAlpha=alpha;
            // 外层光晕（t197 验收：极淡叠加，不许大范围 glow 糊；用户 2026-11-19 仍要「一点发光」）：
            // 半径收到 1.55~1.95r（贴着 rim，不成雾团），峰值 alpha ≤.16，随深度衰减；悬停/选中才微抬。
            if(r>=1.6){
              const gr=r*(1.55+.40*(1-d));
              const ga=Math.min(.16,(.045+.075*(1-d))*(isHover?1.7:1)*(active?1.45:1));
              const gh=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,gr);
              gh.addColorStop(0,rgbStr(col.hi,ga));
              gh.addColorStop(.38,rgbStr(col.base,ga*.42));
              gh.addColorStop(1,'rgba(0,0,0,0)');
              ctx.fillStyle=gh;ctx.beginPath();ctx.arc(p.x,p.y,gr,0,Math.PI*2);ctx.fill();
            }
            if(r>=2.5){
              const shX=p.x+r*.34,shY=p.y+r*.52;
              const shd=ctx.createRadialGradient(shX,shY,0,shX,shY,r*1.02);
              shd.addColorStop(0,'rgba(0,0,0,.32)');shd.addColorStop(1,'rgba(0,0,0,0)');
              ctx.fillStyle=shd;ctx.beginPath();ctx.ellipse(shX,shY,r*.98,r*.4,0,0,Math.PI*2);ctx.fill();
            }
            if(isOwner||active){
              const ph=.5+.5*Math.sin(now*.0016);
              const hr=r*(2.05+.15*ph);
              const hg=ctx.createRadialGradient(p.x,p.y,hr*.8,p.x,p.y,hr);
              hg.addColorStop(0,'rgba(0,0,0,0)');
              hg.addColorStop(.6,rgbStr(col.hi,.085*(1-d)));
              hg.addColorStop(1,'rgba(0,0,0,0)');
              ctx.fillStyle=hg;ctx.beginPath();ctx.arc(p.x,p.y,hr,0,Math.PI*2);ctx.fill();
            }
            const gx=p.x-r*.36,gy=p.y-r*.38;
            const g=ctx.createRadialGradient(gx,gy,r*.05,gx,gy,r*1.04);
            g.addColorStop(0,rgbStr(col.hi,.98));
            g.addColorStop(.3,rgbStr(col.base,.96));
            g.addColorStop(.68,rgbStr(col.lo,.95));
            g.addColorStop(1,rgbStr(mix3(col.lo,[1,2,6],.45),.9));
            ctx.fillStyle=g;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();
            if(r>=3){
              ctx.save();
              ctx.beginPath();ctx.arc(p.x,p.y,r*.97,0,Math.PI*2);ctx.clip();
              const bs=ctx.createRadialGradient(p.x+r*.22,p.y+r*.42,0,p.x+r*.22,p.y+r*.42,r*.95);
              bs.addColorStop(0,'rgba(0,0,0,.36)');bs.addColorStop(.72,'rgba(0,0,0,.10)');bs.addColorStop(1,'rgba(0,0,0,0)');
              ctx.fillStyle=bs;ctx.fillRect(p.x-r,p.y-r,r*2,r*2);
              ctx.restore();
            }
            if(r>=4){
              const sp2=ctx.createRadialGradient(gx,gy,0,gx,gy,r*.32);
              sp2.addColorStop(0,'rgba(255,255,255,.88)');sp2.addColorStop(1,'rgba(255,255,255,0)');
              ctx.fillStyle=sp2;ctx.beginPath();ctx.arc(gx,gy,r*.32,0,Math.PI*2);ctx.fill();
            }else{
              ctx.fillStyle='rgba(255,255,255,.55)';
              ctx.beginPath();ctx.arc(gx,gy,Math.max(.6,r*.28),0,Math.PI*2);ctx.fill();
            }
            if(r>=3){
              ctx.strokeStyle=rgbStr(col.rim,.55*(1-d)+.06);ctx.lineWidth=Math.max(.6,r*.13);
              ctx.beginPath();ctx.arc(p.x,p.y,r*.8,-2.5,-.5);ctx.stroke();
              ctx.strokeStyle='rgba(255,255,255,.07)';ctx.lineWidth=Math.max(.5,r*.09);
              ctx.beginPath();ctx.arc(p.x,p.y,r*.68,0,Math.PI*2);ctx.stroke();
            }
            ctx.strokeStyle='rgba(2,6,12,.6)';ctx.lineWidth=1;
            ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.stroke();
            if(active){
              ctx.strokeStyle=rgbStr(col.rim,.85);ctx.lineWidth=1.3;
              ctx.beginPath();ctx.arc(p.x,p.y,r+3.2,0,Math.PI*2);ctx.stroke();
            }
            dbgNodes.push({id:n.id,kind:n.kind,owner:isOwner,z:+p.z.toFixed(3),r:+r.toFixed(2),alpha:+alpha.toFixed(2),sat:+(1-.72*d).toFixed(2),x:Math.round(p.x),y:Math.round(p.y)});
            ctx.globalAlpha=1;
            discs.push({x:p.x,y:p.y,r});
            // 标签：只给主节点/选中/悬浮；统一收集，节点画完后单独排版（可与所有节点圆、其它标签去重叠）
            if(isOwner||active||isHover)queue.push({p,r,d,isOwner,active,isHover,n});
          }
          hits.current=hitsNear.reverse();
          // 4b) 标签层（在节点之后 → 永远压在节点/连线之上）：按“选中 > 悬浮 > 近→远”取位，
          //     六个候选位（径向外摆/反向/右/左/上/下）逐个试，避开所有可见节点圆与已占用标签；都不行则退回不压标签的位置
          queue.sort((a,b)=>(b.active?1:0)-(a.active?1:0)||(b.isHover?1:0)-(a.isHover?1:0)||a.d-b.d);
          for(const L of queue){
            const full=label(L.n).replace(/^(neuron|dispatch|memory|capability|scene):/,'');
            if(!full)continue;
            const lAlpha=L.active?1:Math.max(.3,.95-.6*L.d);
            const fs=L.active||L.isHover?11.5:10.5,lh=fs+3.5;
            ctx.font=(L.active?'600':'500')+' '+fs+'px "Microsoft YaHei UI",-apple-system,sans-serif';
            const maxW=Math.max(62,Math.min(150,fs*9.5));
            const lm=labelMetrics(ctx,full,fs,L.active?'600':'500',maxW);
            const bw=Math.ceil(lm.wText)+12,bh=lm.line2?lh*2+8:lh+8;
            const rad=Math.hypot(L.p.x-CX,L.p.y-CY)||1,ux=(L.p.x-CX)/rad,uy=(L.p.y-CY)/rad;
            const gap=L.r+5;
            const cands=[
              [L.p.x+ux*gap+(ux>=0?0:-bw),L.p.y+uy*gap-bh/2],
              [L.p.x-ux*gap-(ux>=0?bw:0),L.p.y-uy*gap-bh/2],
              [L.p.x+L.r+6,L.p.y-bh/2],
              [L.p.x-L.r-6-bw,L.p.y-bh/2],
              [L.p.x-bw/2,L.p.y-L.r-6-bh],
              [L.p.x-bw/2,L.p.y+L.r+6],
            ];
            const put=(x,y)=>({x:Math.round(Math.max(4,Math.min(w-4-bw,x))),y:Math.round(Math.max(4,Math.min(ht-4-bh,y))),w:bw,h:bh});
            const onDisc=b=>discs.some(k=>k.r>=2.2&&b.x<k.x+k.r&&k.x-k.r<b.x+bw&&b.y<k.y+k.r&&k.y-k.r<b.y+bh);
            const onBox=b=>taken.some(t=>b.x-3<t.x+t.w&&t.x<b.x+bw+3&&b.y-3<t.y+t.h&&t.y<b.y+bh+3);
            let box=null;
            for(const c of cands){const b=put(c[0],c[1]);if(onBox(b)||onDisc(b))continue;box=b;break;}
            if(!box)for(const c of cands){const b=put(c[0],c[1]);if(onBox(b))continue;box=b;break;}
            if(!box)continue;
            taken.push(box);labelInfo.set(L.n.id,{tr:!!lm.line2});
            ctx.globalAlpha=lAlpha;
            ctx.fillStyle=L.active?'rgba(9,12,20,.93)':'rgba(8,11,18,.84)';
            ctx.beginPath();
            if(ctx.roundRect)ctx.roundRect(box.x,box.y,bw,bh,6);else ctx.rect(box.x,box.y,bw,bh);
            ctx.fill();
            ctx.strokeStyle=L.active?'rgba(185,166,255,.55)':'rgba(255,255,255,.12)';ctx.lineWidth=1;ctx.stroke();
            ctx.fillStyle=L.active?'#f2fdff':'#d5deec';
            ctx.textAlign='left';ctx.textBaseline='middle';
            ctx.fillText(lm.line1,box.x+6,box.y+(lm.line2?lh/2+4:bh/2+.5));
            if(lm.line2)ctx.fillText(lm.line2,box.x+6,box.y+lh/2+4+lh);
            ctx.globalAlpha=1;
            if(!labelSample||lAlpha>labelSample.a)labelSample={x:Math.round(box.x+bw/2),y:Math.round(box.y+bh/2),a:lAlpha};
          }
          // 5) 暗角 vignette（压四角，给纵深；静态 → 离屏缓存，帧内只 drawImage）
          if(!vigCache||vigCache.w!==Math.round(w)||vigCache.h!==Math.round(ht)){
            if(!vigCache)vigCache={w:0,h:0,img:null};
            vigCache.w=Math.round(w);vigCache.h=Math.round(ht);
            const vc=document.createElement('canvas');
            vc.width=Math.max(2,Math.round(w));vc.height=Math.max(2,Math.round(ht));
            const vx=vc.getContext('2d');
            const vg=vx.createRadialGradient(CX,CY*.92,Math.min(w,ht)*.38,CX,ht*.5,Math.max(w,ht)*.78);
            vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,.42)');
            vx.fillStyle=vg;vx.fillRect(0,0,w,ht);
            vigCache.img=vc;
          }
          ctx.drawImage(vigCache.img,0,0);
          // 6) 悬浮全称 tooltip（置顶，不截断）
          const hv=hoverId.current?proj.get(hoverId.current):null;
          const hvi=hv?labelInfo.get(hv.node.id):null;
          // 只在「标签被截断」或「该节点本来没标签」时才弹全称，避免和完整标签重复成两个一模一样的胶囊
          if(hv&&(!hvi||hvi.tr)){
            const full=label(hv.node).replace(/^(neuron|dispatch|memory|capability|scene):/,'');
            ctx.font='500 12px "Microsoft YaHei UI",-apple-system,sans-serif';
            const tw=Math.ceil(ctx.measureText(full).width)+14;
            let tx=hv.x+14,ty=hv.y-30;
            if(tx+tw>w-4)tx=hv.x-tw-14;
            tx=Math.max(4,tx);ty=Math.max(4,ty);
            ctx.fillStyle='rgba(10,13,20,.93)';
            ctx.beginPath();if(ctx.roundRect)ctx.roundRect(tx,ty,tw,22,6);else ctx.rect(tx,ty,tw,22);ctx.fill();
            ctx.strokeStyle='rgba(255,255,255,.16)';ctx.lineWidth=1;ctx.stroke();
            ctx.fillStyle='#eef2f8';ctx.textAlign='left';ctx.textBaseline='middle';
            ctx.fillText(full,tx+7,ty+11.5);
          }
          if(!order.length){ctx.fillStyle='#a4b9ca';ctx.font='13px sans-serif';ctx.textAlign='center';ctx.fillText(t('noNodes'),w/2,ht/2);}
          dbg.frame=frameNo;
          dbg.cam={yaw:+cst.yaw.toFixed(3),pitch:+cst.pitch.toFixed(3),zoom:+cst.zoom.toFixed(3)};
          dbg.nodes=dbgNodes;dbg.nodeCount=proj.size;dbg.edgeCount=edgeCount;
          dbg.edgeSample=edgeBest;dbg.labelSample=labelSample&&{x:labelSample.x,y:labelSample.y};
          dbg.hover=hoverId.current||'';
          dbg.renderMs=performance.now()-t0;
          dbg.maxRenderMs=Math.max(dbg.maxRenderMs||0,dbg.renderMs);
          if(rmRing.length>400)rmRing.shift();rmRing.push(dbg.renderMs);
        };
        const loop=now=>{
          const dt=Math.min(.25,Math.max(.0005,(now-last)/1000));last=now;
          const c=camRef.current,ck=syncSent.current;
          const sameSync=ck&&Math.abs(c.yaw-ck.yaw)<1e-3&&Math.abs(c.pitch-ck.pitch)<1e-3&&Math.abs(c.zoom-ck.zoom)<1e-3;
          if(!st.current.down&&!sameSync&&(Math.abs(c.yaw-st.current.yaw)>.02||Math.abs(c.pitch-st.current.pitch)>.02||Math.abs(c.zoom-st.current.zoom)>.02)){
            st.current.yaw=c.yaw;st.current.pitch=c.pitch;st.current.zoom=c.zoom;st.current.targetZoom=c.zoom;st.current.velYaw=0;st.current.velPitch=0;
          }
          const idle=(now-st.current.lastInteract)/1000;
          const ease=st.current.down?0:Math.min(1,idle/1.4);
          if(!st.current.down){
            st.current.yaw+=AUTO*ease*dt;
            st.current.velYaw*=Math.pow(.10,dt);st.current.velPitch*=Math.pow(.10,dt);
            if(Math.abs(st.current.velYaw)<.0006)st.current.velYaw=0;
            if(Math.abs(st.current.velPitch)<.0006)st.current.velPitch=0;
            st.current.yaw+=st.current.velYaw*dt;
            st.current.pitch=Math.max(-1.35,Math.min(1.35,st.current.pitch+st.current.velPitch*dt));
          }
          st.current.zoom+=(st.current.targetZoom-st.current.zoom)*Math.min(1,dt*7);
          // 完全静止（纯自转、无惯性、无缩放过渡）时隔帧渲染：自转极慢，30fps 足够平滑；交互/惯性时满帧
          const fullyIdle=!st.current.down&&ease>=1&&Math.abs(st.current.velYaw)<.0006&&Math.abs(st.current.velPitch)<.0006&&Math.abs(st.current.targetZoom-st.current.zoom)<.001;
          frameNo++;
          const rendered=!(fullyIdle&&frameNo%2===0);
          if(rendered)render(now);
          const inst=1/dt;
          if(win.on&&rendered)win.ms.push(dt*1000);
          if(rendered&&dt*1000>34){lfBuf.push({t:+now.toFixed(0),dt:+dt.toFixed(3),down:st.current.down,renderMs:+dbg.renderMs.toFixed(1)});if(lfBuf.length>24)lfBuf.shift();}
          dbg.fps=inst;
          if(hudRef.current&&frameNo%4===0){
            const interact=st.current.down||idle<2.5||Math.abs(st.current.velYaw)>.004||Math.abs(st.current.velPitch)>.004;
            hudRef.current.style.opacity=interact?'1':'0';
            if(interact)hudRef.current.textContent=Math.round(Math.min(inst,999))+' fps';
          }
          if(Math.abs(st.current.zoom-c.zoom)>.005&&now-lastSync>150){
            lastSync=now;
            const sent={yaw:+st.current.yaw.toFixed(4),pitch:+st.current.pitch.toFixed(4),zoom:+st.current.zoom.toFixed(3)};
            syncSent.current=sent;
            setCam(x=>({...x,...sent}));
          }
          raf=requestAnimationFrame(loop);
        };
        raf=requestAnimationFrame(loop);
        const resize=new ResizeObserver(entries=>{const r=entries[0].contentRect;size.current={w:Math.max(1,r.width),h:Math.max(1,r.height)};});
        resize.observe(canvas);
        const wheel=e=>{e.preventDefault();const cst=st.current;cst.targetZoom=Math.max(.4,Math.min(4,cst.targetZoom*Math.exp(-e.deltaY*.001)));cst.lastInteract=performance.now();};
        canvas.addEventListener('wheel',wheel,{passive:false});
        return()=>{cancelAnimationFrame(raf);resize.disconnect();canvas.removeEventListener('wheel',wheel);window.__zoc3d=null;};
      },[]);
      const local=e=>{const r=ref.current.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
      const hitTest=p=>{for(const h2 of hits.current){if(Math.hypot(h2.x-p.x,h2.y-p.y)<Math.max(10,h2.r+6))return h2.id;}return null;};
      const down=e=>{
        if(e.button!==0)return;
        const cst=st.current;
        cst.down=true;cst.lastInteract=performance.now();
        drag.current={sx:e.clientX,sy:e.clientY,yaw0:cst.yaw,pitch0:cst.pitch,moved:false,lx:e.clientX,ly:e.clientY,lt:performance.now(),vYaw:0,vPitch:0};
        try{e.currentTarget.setPointerCapture(e.pointerId);}catch(err){}
        if(ref.current)ref.current.style.cursor='grabbing';
      };
      const move=e=>{
        const d=drag.current;
        if(!d){
          const p=local(e),id=hitTest(p);
          if(id!==hoverId.current){hoverId.current=id;if(ref.current)ref.current.style.cursor=id?'pointer':'grab';}
          return;
        }
        const cst=st.current,now=performance.now();
        const dx=e.clientX-d.sx,dy=e.clientY-d.sy;
        if(Math.abs(dx)+Math.abs(dy)>3)d.moved=true;
        const yaw=d.yaw0+dx*.008,pitch=Math.max(-1.35,Math.min(1.35,d.pitch0+dy*.006));
        const dt=Math.max(8,now-d.lt)/1000;
        d.vYaw=(yaw-cst.yaw)/dt;d.vPitch=(pitch-cst.pitch)/dt;
        cst.yaw=yaw;cst.pitch=pitch;cst.lastInteract=now;d.lt=now;
      };
      const up=e=>{
        const d=drag.current;drag.current=null;
        const cst=st.current;
        cst.down=false;cst.lastInteract=performance.now();
        if(d){const aged=performance.now()-d.lt;if(aged<=150){cst.velYaw=Math.max(-1.2,Math.min(1.2,d.vYaw||0));cst.velPitch=Math.max(-.8,Math.min(.8,d.vPitch||0));}}
        if(ref.current)ref.current.style.cursor='grab';
        if(!d||!d.moved){const id=hitTest(local(e));if(id)onSelectRef.current(id);}
        const sent={yaw:+cst.yaw.toFixed(4),pitch:+cst.pitch.toFixed(4),zoom:+cst.zoom.toFixed(3)};
        syncSent.current=sent;
        setCam(x=>({...x,...sent}));
      };
      const leave=()=>{if(!drag.current&&hoverId.current){hoverId.current='';if(ref.current)ref.current.style.cursor='grab';}};
      const cancel=()=>{drag.current=null;const cst=st.current;cst.down=false;cst.velYaw=0;cst.velPitch=0;if(ref.current)ref.current.style.cursor='grab';};
      return h(React.Fragment,null,
        h('canvas',{ref,className:'zoc-canvas',role:'img',tabIndex:0,'aria-label':t('canvas3d'),onPointerDown:down,onPointerMove:move,onPointerUp:up,onPointerLeave:leave,onPointerCancel:cancel}),
        h('div',{className:'zoc-fps',ref:hudRef,'aria-hidden':true})
      );
    }
    function App({t}) {
      const [snapshot,setSnapshot]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
      const [filters,setFilters]=useState({owner:'',query:'',domain:'',scene:'',layer:'',kind:'',visibility:''});
      const [selected,setSelected]=useState(null),[detail,setDetail]=useState(null),[detailError,setDetailError]=useState(''),[reading,setReading]=useState(false);
      const [view,setView]=useState({x:0,y:0,zoom:1.12,angle:0}),[showHistory,setShowHistory]=useState(true),[historySel,setHistorySel]=useState(null);
      // 默认 3D（t197/用户口径：打开第一眼就是 3D，2D 由用户自己切）。
      const [mode,setMode]=useState('3d'),[cam,setCam]=useState({yaw:-0.62,pitch:0.34,zoom:1}),[shape,setShape]=useState('sphere');
      const positions=useRef(new Map()),snapshotRequest=useRef(null),detailRequest=useRef(null),generation=useRef(0);
      // 快照轮询去抖（t197）：30s 轮询拿到的内容与上次同签名时不 setSnapshot →
      // 避免整板无意义重渲染（实测每次全板重渲染会让 3D 动画掉 1~2 帧、主线程阻塞 100ms 级）
      const snapshotSig=useRef('');
      const refresh=useCallback(async()=>{snapshotRequest.current?.abort();const controller=new AbortController();snapshotRequest.current=controller;setLoading(true);setError('');setSelected(null);setDetail(null);detailRequest.current?.abort();generation.current++;try{const data=applyRosterProjection(validateSnapshot(await request('/snapshot',controller.signal)));if(!controller.signal.aborted)setSnapshot(data);}catch(e){if(!controller.signal.aborted){setError(e.message);setSnapshot(s=>markRosterStale(s,e.message));}}finally{if(!controller.signal.aborted)setLoading(false);}},[]);
      useEffect(()=>{refresh();return()=>{snapshotRequest.current?.abort();detailRequest.current?.abort();generation.current++;};},[refresh]);
      useEffect(()=>{
        let alive=true;let active=null;
        const timer=setInterval(async()=>{
          if(document.hidden || loading || active)return;
          const controller=new AbortController();active=controller;
          try{const data=applyRosterProjection(validateSnapshot(await request('/snapshot',controller.signal)));if(alive&&!controller.signal.aborted){const sig=[data.revision,data.observedAt,data.version,(data.warnings||[]).length,data.roster&&data.roster.digest||'',data.dispatchLedger&&data.dispatchLedger.generatedAt||''].join('|');if(sig!==snapshotSig.current){snapshotSig.current=sig;setSnapshot(data);}setError('');}}
          catch(e){if(alive&&!controller.signal.aborted){setError(e.message);setSnapshot(s=>markRosterStale(s,e.message));}}
          finally{active=null;}
        },30000);
        return()=>{alive=false;clearInterval(timer);active?.abort();};
      },[loading]);
      useEffect(()=>{detailRequest.current?.abort();generation.current++;setSelected(null);setDetail(null);setReading(false);setDetailError('');setHistorySel(null);},[snapshot?.revision]);
      const change=(key,value)=>{detailRequest.current?.abort();generation.current++;setSelected(null);setDetail(null);setDetailError('');setReading(false);setFilters(f=>({...f,[key]:value,...(key==='owner'?{domain:'',scene:''}:{})}));};
      const choose=useCallback(async id=>{detailRequest.current?.abort();const controller=new AbortController();detailRequest.current=controller;const g=++generation.current;setSelected(id);setDetail(null);setDetailError('');setReading(true);try{const result=await request('/action',controller.signal,{action:'read',id});if(!controller.signal.aborted&&generation.current===g)setDetail(result.value);}catch(e){if(!controller.signal.aborted&&generation.current===g)setDetailError(e.message);}finally{if(!controller.signal.aborted&&generation.current===g)setReading(false);}},[]);
      // t80：历史条目点开 —— 数字 revision 的是条目修订（读当前版正文+来源），40 位 hex 的是图重建（用记录自带摘要）
      isEntryRevision=e=>e!=null&&/^\d+$/.test(text(e.revision));
      const openHistory=e=>{
        setHistorySel(e);
        if(isEntryRevision(e)){
          const id=text(e.nodeId||'').startsWith('memory:')?text(e.nodeId):(e.entryId?'memory:'+text(e.entryId):'');
          if(id){choose(id);return;}
        }
        detailRequest.current?.abort();generation.current++;setSelected(null);setDetail(null);setDetailError('');setReading(false);
      };
      const graph=useMemo(()=>filterGraph(snapshot,filters),[snapshot,filters]);
      const owners=(snapshot?.owners||[]).filter(o=>text(o&&o.id)),seatIds=new Set((snapshot?.supportIdentities||[]).map(s=>text(s&&s.id))),seatCount=owners.filter(o=>seatIds.has(text(o.id))).length,node=graph.nodes.find(n=>n.id===selected),owner=owners.find(o=>o.id===filters.owner);
      const current=detail?.node||node;
      const sources=array(detail?.sourceRefs||detail?.sources||detail?.owner?.sources||detail?.record?.sources);
      const domains=[...new Set(owners.flatMap(o=>array(o.domain)).concat((snapshot?.nodes||[]).flatMap(n=>array(n.domain))))].filter(Boolean);
      const scenes=[...new Set(owners.flatMap(o=>array(o.scenes)).concat((snapshot?.nodes||[]).flatMap(n=>array(n.scene).concat(array(n.scenes)))))].filter(Boolean);
      const kinds=[...new Set((snapshot?.nodes||[]).map(n=>n.kind))].filter(Boolean),visibilities=[...new Set((snapshot?.nodes||[]).map(n=>n.visibility))].filter(Boolean);
      const history=(snapshot?.history||[]).filter(e=>!filters.owner||e.ownerId===filters.owner).sort((a,b)=>String(b.at||b.recordedAt||"").localeCompare(String(a.at||a.recordedAt||"")));
      const select=(key,title,values,cls)=>h('select',{className:cls,value:filters[key],'aria-label':t(title),onChange:e=>change(key,e.target.value)},h('option',{value:''},t(title)),values.map(v=>h('option',{key:v,value:v},v)));
      const btn=(key,fn,content)=>h('button',{type:'button',title:t(key),'aria-label':t(key),onClick:fn},content||t(key));
      const bumpZoom=f=>mode==='3d'?setCam(c=>({...c,zoom:Math.max(.4,Math.min(4,f(c.zoom)))})):setView(v=>({...v,zoom:Math.max(.35,Math.min(4,f(v.zoom)))}));
      const rotateView=()=>mode==='3d'?setCam(c=>({...c,yaw:c.yaw+Math.PI/12})):setView(v=>({...v,angle:v.angle+Math.PI/10}));
      const resetView=()=>{positions.current.clear();layoutGraph(graph.nodes,owners,positions.current);setView({x:0,y:0,zoom:1,angle:0});setCam({yaw:-0.62,pitch:0.34,zoom:1});};
      const time=value=>{if(!value)return t('unknownTime');const d=new Date(value);return Number.isNaN(d.getTime())?text(value):d.toLocaleString(undefined,{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});};
      // C-17/t82：自治台账行（服务端 snapshot.dispatchLedger；缺字段时整行不渲染，不编 0）
      // C-15/t86 + C-23/t92：行尾追加「介入 N 次（停止 x · 改派 y）」；
      // 服务端缺字段/空数组时显示「介入 0 次（无记录）」——默认安全选项＝显式零，不再整段隐藏。
      const ledger=snapshot?.dispatchLedger??null,lc=ledger?.counts??null,ui=ledger?.userInterventions??null;
      const uiEvents=Array.isArray(ui?.events)?ui.events:[];
      const uiCount=typeof ui?.count==='number'?ui.count:uiEvents.length;
      const uiCat=cat=>{const fromServer=ui?.byCategory?.[cat];if(typeof fromServer==='number')return fromServer;return uiEvents.filter(e=>text(e?.category||'unknown')===cat).length;};
      const uiText=uiCount>0
        ?[t('userInterventions')+' '+text(uiCount)+' '+t('times')+'（'+t('stop')+' '+text(uiCat('stop'))+' · '+t('redirect')+' '+text(uiCat('redirect'))
          +(uiCat('rework')>0?' · '+t('rework')+' '+text(uiCat('rework')):'')
          +(uiCat('unknown')>0?' · '+t('uncategorized')+' '+text(uiCat('unknown')):'')+'）'].join('')
        :t('userInterventions')+' 0 '+t('times')+'（'+t('noInterventionRecord')+'）';
      const ledgerText=lc?[t('ledger')+' · '+t('dispatch')+' '+text(lc.created??'?')+' '+t('created')+' / '+text(lc.claimed??'?')+' '+t('claimed')+' / '+text(lc.completed??'?')+' '+t('completed')+' / '+text(lc.failed??'?')+' '+t('failed')+' / '+text(lc.cancelled??'?')+' '+t('cancelled'),t('ledgerSource')+' team.json@'+text(ledger?.source?.sha256??'').slice(0,12),t('ledgerObserved')+' '+time(ledger?.generatedAt??ledger?.observedAt),uiText].filter(Boolean).join(' · '):'';
      const ownerNodeCountMap=(()=>{const m=new Map();for(const n of (snapshot?.nodes||[])){const k=text(n&&n.ownerId);if(k)m.set(k,(m.get(k)||0)+1);}return m;})();const ownerNodeCount=id=>id&&ownerNodeCountMap.has(id)?ownerNodeCountMap.get(id):0;return h('section',{className:'zoc','aria-label':t('entry')},h('style',null,STYLE),
        h('header',{className:'zoc-top'},h('div',null,h('div',{className:'zoc-kicker'},t('kicker')),h('h1',{className:'zoc-title'},t('title')),h('div',{className:'zoc-subtitle'},t('subtitle'))),h('div',{className:'zoc-spacer'}),h('a',{className:'zoc-state',href:'/requirement-flow/',target:'_blank',rel:'noopener',title:'requirement flow dashboard'},'需求流水线 ↗'),h('span',{className:'zoc-state zoc-state-'+(loading?'loading':error?(snapshot?'stale':'error'):snapshot?'live':'unknown'),role:'status'},h('i',{className:'zoc-dot','aria-hidden':true}),loading?t('loading'):error?(snapshot?t('stale'):t('unknown')):snapshot?t('live'):t('unknown')),h('button',{onClick:refresh,disabled:loading,type:'button'},t('refresh'))),
        Array.isArray(snapshot&&snapshot.requirements)&&snapshot.requirements.length&&h('div',{style:{display:'flex',gap:'8px',flexWrap:'wrap',alignItems:'center',padding:'10px 16px',borderBottom:'1px solid rgba(255,255,255,.08)'}},h('span',{style:{fontSize:'12px',opacity:.7}},'需求流水线'),snapshot.requirements.map(r=>h('a',{key:r.requirementId,className:'zoc-state',href:'/requirement-flow/',target:'_blank',rel:'noopener',style:{textDecoration:'none'}},`${r.requirementId} · ${r.title} · ${r.phase} · ${(r.tasks||[]).filter(x=>x.status==='DONE').length}/${(r.tasks||[]).length}`))),
        Array.isArray(snapshot&&snapshot.taskInteractions)&&snapshot.taskInteractions.length>0&&h('details',{style:{padding:'8px 16px',borderBottom:'1px solid rgba(255,255,255,.08)'}},h('summary',{style:{cursor:'pointer',fontSize:'12px',opacity:.85}},'任务交互证据 · '+snapshot.taskInteractions.length+' 条'),h('div',{style:{maxHeight:'280px',overflowY:'auto',display:'flex',flexDirection:'column',gap:'6px',marginTop:'8px',fontSize:'11.5px'}},snapshot.taskInteractions.map(t=>h('div',{key:t.id,style:{border:'1px solid rgba(255,255,255,.12)',borderRadius:'8px',padding:'6px 8px'}},h('div',{style:{fontWeight:600}},[t.id,' · ',t.subject,' · ',t.assigneeName||t.assignee||'-',' · ',t.status].join('')),t.acceptance&&t.acceptance.length?h('div',{style:{opacity:.8}},'验收：'+t.acceptance.map(a=>(a.status||a.exitCode)+' '+(a.evidence||'')).join(' | ').slice(0,240)):null,t.commands&&t.commands.length?h('div',{style:{opacity:.65}},'命令：'+t.commands.map(c=>(c.command||'')+' → '+c.exitCode).join(' ; ').slice(0,240)):null,t.output?h('div',{style:{opacity:.65}},'output：'+t.output.slice(0,200)):null)))),error&&h('div',{className:'zoc-error',role:'alert'},error),snapshot?.warnings?.length>0&&(()=>{const msgs=snapshot.warnings.map(w=>typeof w==='string'?w:w.message||w.code);const uniq=[...new Set(msgs)];return h('details',{className:'zoc-warnchips','data-zoc-warnings':msgs.length},h('summary',null,t('warnings'),' · ',uniq.length,' ',t('warningsKinds'),' / ',msgs.length,' ',t('warningsItems'),'（',t('warningsHint'),'）'),h('ul',null,uniq.map((m,i)=>h('li',{key:i},m))))})(),
        h('div',{className:'zoc-body'},h('nav',{className:'zoc-roster','aria-label':t('roster')},h('div',{className:'zoc-section-title'},t('roster')),Array.isArray(snapshot?.supportIdentities)&&snapshot.supportIdentities.length>0&&h('div',{className:'zoc-support'},h('div',{className:'zoc-section-title'},t('support'),' ',snapshot.supportIdentities.length),snapshot.supportIdentities.map(s=>h('div',{key:text(s.id),className:'zoc-support-row',title:`${t('supportRef')}: ${text(s.roleOwner||t('supportTemp'))}`},h('span',{className:'zoc-support-id'},text(s.id)),h('span',{className:'zoc-support-owner'},text(s.roleOwner||t('supportTemp')))))),h('div',{className:'zoc-owner-list'},h('button',{className:'zoc-owner',type:'button','aria-pressed':!filters.owner,onClick:()=>change('owner','')},h('span',{className:'zoc-avatar'},'◎'),h('div',null,h('div',{className:'zoc-owner-name'},t('all')),h('div',{className:'zoc-owner-role'},`${owners.length} ${t('subjects')}`)),h('span',{className:'zoc-owner-count','data-zoc-count':String(graph.nodes.length)},String(graph.nodes.length))),owners.map(o=>h('button',{key:o.id,className:'zoc-owner',type:'button','aria-pressed':filters.owner===o.id,onClick:()=>change('owner',o.id)},h('span',{className:'zoc-avatar'},text(o.displayName||o.id).slice(0,1)),h('div',null,h('div',{className:'zoc-owner-name'},o.displayName||o.id),h('div',{className:'zoc-owner-role',title:o.role},o.role)),h('span',{className:'zoc-owner-count','data-zoc-count':String(ownerNodeCount(o.id))},String(ownerNodeCount(o.id))))),!owners.length&&h('div',{className:'zoc-empty'},t('noOwners')))),
        h('main',{className:'zoc-center'},h('div',{className:'zoc-tools'},h('label',{className:'zoc-search'},h('input',{type:'search',placeholder:t('search'),'aria-label':t('search'),value:filters.query,onChange:e=>change('query',e.target.value)})),h('select',{className:'zoc-mobile-select',value:filters.owner,'aria-label':t('roster'),onChange:e=>change('owner',e.target.value)},h('option',{value:''},t('all')),owners.map(o=>h('option',{key:o.id,value:o.id},o.displayName||o.id))),select('domain','domain',domains),select('scene','scene',scenes),select('layer','layer',[...new Set(owners.flatMap(o=>array(o.layer)).concat((snapshot?.nodes||[]).flatMap(n=>array(n.layer))))].filter(Boolean)),select('kind','kind',kinds),select('visibility','visibility',visibilities)),
        h('div',{className:'zoc-canvas-wrap'},mode==='3d'?h(Graph3D,{nodes:graph.nodes,edges:graph.edges,selected,onSelect:choose,t,cam,setCam,shape}):h(Graph,{nodes:graph.nodes,edges:graph.edges,owners,selected,onSelect:choose,t,view,setView,positions}),h('div',{className:'zoc-graph-caption'},h('strong',null,owner?.displayName||t('graph')),`${graph.nodes.length} ${t('nodes')} / ${graph.edges.length} ${t('edges')}`),h('div',{className:'zoc-legend'},[['declared','#c0a8ee'],['experience','#60dec1'],['source','#9aabc2']].map(([k,c])=>h('span',{key:k,style:{'--dot':c}},t(k)))),h('div',{className:'zoc-view-tools'},h('button',{type:'button','aria-pressed':mode==='3d',title:t('view3d'),'aria-label':t('view3d'),onClick:()=>setMode(m=>m==='3d'?'2d':'3d')},mode==='3d'?t('view2d'):t('view3d')),mode==='3d'&&h('button',{type:'button',title:t('layout'),'aria-label':t('layout'),onClick:()=>setShape(s=>SHAPES[(SHAPES.indexOf(s)+1)%SHAPES.length])},t(SHAPE_LABEL[shape])),h('span',{className:'zoc-zoom','aria-live':'polite',title:t('zoomIn')},'×'+(mode==='3d'?cam.zoom:view.zoom).toFixed(2)),btn('zoomOut',()=>bumpZoom(1/1.2),'−'),btn('zoomIn',()=>bumpZoom(1.2),'+'),btn('rotate',rotateView,'↻'),btn('reset',resetView,'⌾'))),
        h('div',{className:'zoc-stats'},h('div',{className:'zoc-kpis'},h('div',{className:'zoc-kpi zoc-subjects','data-zoc-subjects':`live ${owners.length} = ${owners.length-seatCount} ${t('positions')} + ${seatCount} ${t('seatNote')}`},h('span',{className:'zoc-kpi-label'},t('subjects')),h('strong',{className:'zoc-kpi-value'},owners.length),h('span',{className:'zoc-kpi-sub'},`${owners.length-seatCount} ${t('positions')} + ${seatCount} ${t('seatNote')}`)),h('div',{className:'zoc-kpi'},h('span',{className:'zoc-kpi-label'},t('nodes')),h('strong',{className:'zoc-kpi-value'},graph.nodes.length)),h('div',{className:'zoc-kpi'},h('span',{className:'zoc-kpi-label'},t('edges')),h('strong',{className:'zoc-kpi-value'},graph.edges.length)),h('div',{className:'zoc-kpi'},h('span',{className:'zoc-kpi-label'},t('observed')),h('strong',{className:'zoc-kpi-value is-text'},time(snapshot?.observedAt)),snapshot?.version?h('span',{className:'zoc-kpi-sub'},'v'+text(snapshot.version)):null)),h('div',{className:'zoc-stats-foot'},h('span',{className:'zoc-formula','data-zoc-formula':`nodes ${graph.nodes.length} = ${tally(graph.nodes,'kind')}; edges ${graph.edges.length} = ${tally(graph.edges,'kind')}`,title:`${t('formula')}: nodes = ${tally(graph.nodes,'kind')} | edges = ${tally(graph.edges,'kind')}`},`${t('formula')} · ${graph.nodes.length} ${t('nodes')} · ${graph.edges.length} ${t('edges')}`),h('button',{onClick:()=>setShowHistory(v=>!v),'aria-pressed':showHistory,type:'button'},t('history')))),ledgerText&&h('div',{className:'zoc-ledger','data-zoc-ledger':ledgerText,role:'note'},ledgerText),showHistory&&h('section',{className:'zoc-history','aria-label':t('history')},h('div',{className:'zoc-history-head'},h('div',{className:'zoc-section-title'},t('history')),h('span',{className:'zoc-history-count'},history.length)),history.length?h('ol',null,history.map((e,i)=>h('li',{key:e.id||`${e.nodeId}-${e.revision}-${i}`},h('button',{type:'button',className:'zoc-history-row','aria-pressed':historySel&&historySel.id===e.id,title:t('historyHint'),'data-zoc-history':text(e.id||e.nodeId||e.revision||i),onClick:()=>openHistory(e)},h('time',null,time(e.at||e.recordedAt||e.createdAt)),h('span',null,text(e.action||e.type||e.kind),' · ',text(e.label||e.title||e.nodeId||e.entryId),isEntryRevision(e)?` · r${e.revision}`:(/^[0-9a-f]{16,}$/i.test(text(e.revision))?` · ${text(e.revision).slice(0,8)}`:'')),h('span',{className:'zoc-history-mark','aria-hidden':true},historySel&&historySel.id===e.id?'▾':'▸'))))):h('div',{className:'zoc-empty'},t('noHistory')))),
        h('aside',{className:'zoc-detail','aria-label':t('source')},h('div',{className:'zoc-section-title'},t('source')),!current&&!historySel&&h('div',{className:'zoc-overview','data-zoc-overview':'1'},[[owners.length,t('subjects')],[graph.nodes.length,t('nodes')],[graph.edges.length,t('edges')]].map(([v,k])=>h('div',{key:k,className:'zoc-kv','data-zoc-kv':k},h('span',{className:'zoc-kv-k'},k),h('strong',{className:'zoc-kv-v'},String(v)))),h('div',{className:'zoc-meta-kv'},h('div',{className:'zoc-kv','data-zoc-kv':'version'},h('span',{className:'zoc-kv-k'},t('version')),h('strong',{className:'zoc-kv-v is-small'},text(snapshot?.version||snapshot?.schema||'UNKNOWN'))),h('div',{className:'zoc-kv','data-zoc-kv':'observed'},h('span',{className:'zoc-kv-k'},t('observed')),h('strong',{className:'zoc-kv-v is-small'},time(snapshot?.observedAt))),snapshot?.revision?h('div',{className:'zoc-kv','data-zoc-kv':'revision'},h('span',{className:'zoc-kv-k'},t('revision')),h('strong',{className:'zoc-kv-v is-small'},text(snapshot.revision).slice(0,16))):null),h('div',{className:'zoc-kmeta'},t('selectHint'))),historySel&&h('section',{className:'zoc-rev','data-zoc-rev':text(historySel.id||''),'aria-label':t('revDetail')},h('div',{className:'zoc-section-title'},t('revDetail')),h('div',{className:'zoc-rev-head'},h('strong',null,isEntryRevision(historySel)?t('revKindEntry')+' r'+text(historySel.revision):t('revKindGraph')),h('span',{className:'zoc-badge'},text(historySel.action||historySel.status||''))),h('div',{className:'zoc-rev-row'},h('span',null,t('revAt')),h('code',null,text(historySel.at||historySel.recordedAt||''))),historySel.previousRevision!==undefined&&h('div',{className:'zoc-rev-row'},h('span',null,t('revPrev')),h('code',null,text(historySel.previousRevision))),historySel.revisionHash&&h('div',{className:'zoc-rev-row'},h('span',null,t('revHash')),h('code',null,text(historySel.revisionHash))),historySel.summaryHash&&h('div',{className:'zoc-rev-row'},h('span',null,t('revSummaryHash')),h('code',null,text(historySel.summaryHash))),Array.isArray(historySel.nodeIds)&&h('div',{className:'zoc-rev-row'},h('span',null,t('revGraphNodes')),h('code',null,text(historySel.nodeIds.length)+' '+t('nodes'))),Array.isArray(historySel.edgeIds)&&h('div',{className:'zoc-rev-row'},h('span',null,t('revGraphEdges')),h('code',null,text(historySel.edgeIds.length)+' '+t('edges'))),historySel.sourceHash&&h('div',{className:'zoc-rev-row'},h('span',null,t('revSourceHash')),h('code',null,text(historySel.sourceHash))),historySel.ownerId&&h('div',{className:'zoc-rev-row'},h('span',null,t('revOwner')),h('code',null,text(historySel.ownerId))),isEntryRevision(historySel)&&h('p',{className:'zoc-rev-note'},t('revCurrentOnly')),!isEntryRevision(historySel)&&h('p',{className:'zoc-rev-note'},t('revGraphNote'))),(!current&&!historySel?null:h('h3',null,current?label(current):t('select'))),current&&h('div',null,[current.kind,current.status,current.visibility,current.revision?`r${current.revision}`:null].filter(Boolean).map((v,i)=>h('span',{className:'zoc-badge',key:i},v)),owner&&Array.isArray(owner.knowledge)&&owner.knowledge.length>0&&h('div',{className:'zoc-knowledge'},h('div',{className:'zoc-section-title'},t('knowledge')),owner.knowledge.map((k,i)=>h('div',{className:'zoc-kcard',key:i},h('div',{className:'zoc-ktitle'},text(k.title||k.scene||'')),h('div',{className:'zoc-kmeta'},text(k.scene||''),k.status?' · '+text(k.status):'',k.sha256?h('code',null,'sha256:'+text(k.sha256).slice(0,12)):null))),Array.isArray(owner.memoryRefs)&&owner.memoryRefs.length>0&&h('div',{className:'zoc-krefs'},owner.memoryRefs.map((r,i)=>h('span',{className:'zoc-badge',key:i},text(r)))))),reading&&h('p',{role:'status'},t('request')),detailError&&h('p',{role:'alert'},`${t('denied')}: ${detailError}`),!selected&&!snapshot?.history?.length&&h('p',null,t('selectHint')),detail&&h(React.Fragment,null,h('p',null,text(detail.text||detail.record?.text||detail.record?.summary||detail.owner?.role||detail.description)),array(detail.owner?.domain).length>0&&h('p',null,array(detail.owner.domain).join(' / ')),(detail.conditions||detail.record?.conditions)&&h('p',null,t('conditions'),': ',text(detail.conditions||detail.record.conditions)),(detail.exceptions||detail.record?.exceptions)&&h('p',null,t('exceptions'),': ',text(detail.exceptions||detail.record.exceptions)),sources.length?sources.map((s,i)=>h('div',{className:'zoc-source',key:s.sourceId||i},h('strong',null,s.sourceId||s.label||t('source')),s.path&&h('div',null,text(s.path)),s.sha256&&h('code',null,'SHA256 ',text(s.sha256)),s.quote&&h('blockquote',null,text(s.quote)))):h('p',null,t('noSource'))),h('p',null,t('privacy')),h('details',{className:'zoc-node-list'},h('summary',null,t('list'),` (${graph.nodes.length})`),graph.nodes.map(n=>h('button',{key:n.id,type:'button',onClick:()=>choose(n.id),'aria-pressed':selected===n.id},label(n),' · ',text(n.kind)))))),
        h('footer',{className:'zoc-notice'},t('version'),': ',text(snapshot?.version||snapshot?.schema||'UNKNOWN'),snapshot?.source?' · '+text(typeof snapshot.source==='string'?snapshot.source:snapshot.source.label||snapshot.source.kind):''));
    }
    return {
      inject:['slots'],
      apply(ctx) {
        try{ctx.effect(()=>ctx.locale.register('zero-one-company',{zh,en}));}catch(_e){}
        const t=(k)=>((en[k]!==undefined?en[k]:zh[k])??k);
        ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:PANEL,id:PANEL,locale:'zero-one-company'},()=>h(App,{t})));
        ctx.slots.inject('sidebar.panellist',()=>ctx.slots.register({name:'sidebar.panellist',id:PANEL,order:12,label:'公司成长图谱'},()=>h('svg',{viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor',strokeWidth:1.4,'aria-hidden':true},h('path',{d:'M12 4 5 9l2 9 10 1 3-10-8-5ZM5 9l12 10M7 18l13-9M12 4l-5 14'}),[ [12,4],[5,9],[7,18],[17,19],[20,9] ].map(([cx,cy],i)=>h('circle',{key:i,cx,cy,r:1.8,fill:'currentColor'})))));
      }
    };
  }
});
