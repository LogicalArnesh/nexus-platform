"use client";

import { useEffect, useState } from "react";

type NetInfo = {
  downlink?: number;
  effectiveType?: string;
  rtt?: number;
  saveData?: boolean;
};

type BrowserStats = {
  time: string;
  timezone: string;
  language: string;
  platform: string;
  cores: number;
  memoryGB: number | null;
  online: boolean;
  screen: string;
  viewport: string;
  net: NetInfo;
  connectionLabel: string;
};

function readNet(): NetInfo {
  const n = (navigator as Navigator & { connection?: NetInfo }).connection;
  if (!n) return {};
  return {
    downlink: n.downlink,
    effectiveType: n.effectiveType,
    rtt: n.rtt,
    saveData: n.saveData,
  };
}

export function LiveStatsBar() {
  const [stats, setStats] = useState<BrowserStats | null>(null);

  useEffect(() => {
    function tick() {
      const net = readNet();
      const mem = (performance as Performance & { memory?: { jsHeapSizeLimit: number } }).memory;
      const downlink = net.downlink;
      let connectionLabel = "Unknown";
      if (typeof downlink === "number") {
        connectionLabel = `${downlink.toFixed(1)} Mbps`;
        if (net.effectiveType) connectionLabel += ` · ${net.effectiveType}`;
        if (typeof net.rtt === "number") connectionLabel += ` · ${net.rtt}ms RTT`;
      } else if (net.effectiveType) {
        connectionLabel = net.effectiveType;
      }

      setStats({
        time: new Date().toLocaleTimeString(undefined, { hour12: false }),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        language: navigator.language,
        platform: navigator.platform || "web",
        cores: navigator.hardwareConcurrency || 0,
        memoryGB: mem ? Math.round((mem.jsHeapSizeLimit / (1024 * 1024 * 1024)) * 10) / 10 : null,
        online: navigator.onLine,
        screen: `${window.screen.width}×${window.screen.height}`,
        viewport: `${window.innerWidth}×${window.innerHeight}`,
        net,
        connectionLabel,
      });
    }
    tick();
    const id = setInterval(tick, 1000);
    window.addEventListener("online", tick);
    window.addEventListener("offline", tick);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", tick);
      window.removeEventListener("offline", tick);
    };
  }, []);

  if (!stats) {
    return (
      <div className="rounded-2xl border border-nexus-border/60 bg-nexus-card/40 px-4 py-3 text-xs text-nexus-muted animate-pulse">
        Loading live system stats…
      </div>
    );
  }

  const pills = [
    { label: "Local time", value: stats.time, sub: stats.timezone },
    { label: "Network", value: stats.online ? stats.connectionLabel : "Offline", sub: stats.online ? "Online" : "Disconnected" },
    { label: "Viewport", value: stats.viewport, sub: `Screen ${stats.screen}` },
    { label: "Device", value: `${stats.cores || "—"} cores`, sub: stats.memoryGB ? `~${stats.memoryGB} GB heap` : stats.platform },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-enter">
      {pills.map((p) => (
        <div
          key={p.label}
          className="rounded-2xl border border-nexus-border/70 bg-nexus-card/50 backdrop-blur px-4 py-3 hover:border-nexus-primary/40 hover:shadow-glow-sm transition-all duration-300 hover:-translate-y-0.5"
        >
          <div className="text-[10px] uppercase tracking-wider text-nexus-muted">{p.label}</div>
          <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">{p.value}</div>
          <div className="text-[11px] text-nexus-muted mt-0.5">{p.sub}</div>
        </div>
      ))}
    </div>
  );
}
