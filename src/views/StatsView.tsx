import { useState, useEffect, useMemo } from "react";
import {
  BarChart, Bar, LineChart, Line,
  XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";
import type { Session } from "@/types";
import { api } from "@/types";

interface DailyStats {
  day: string;
  pomodoros: number;
  focusMins: number;
  score: number;
}

const CHART_STYLE = {
  contentStyle: {
    background: "#1e293b",
    border: "1px solid #334155",
    borderRadius: 8,
    fontSize: 12,
  },
  labelStyle: { color: "#e2e8f0" },
};

export default function StatsView() {
  const [history, setHistory] = useState<Session[]>([]);

  useEffect(() => {
    api.loadHistory().then(setHistory).catch(console.error);
  }, []);

  const last7 = useMemo<DailyStats[]>(() => {
    const days: DailyStats[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const entries = history.filter((s) => s.date === dateStr);
      const pomodoros = entries.reduce((a, s) => a + s.pomodoros, 0);
      const focusMins = Math.round(entries.reduce((a, s) => a + s.focusSecs, 0) / 60);
      const totalFocus = entries.reduce((a, s) => a + s.focusSecs, 0);
      const totalGood = entries.reduce((a, s) => a + s.goodSecs, 0);
      const score = totalFocus > 0 ? Math.round((totalGood / totalFocus) * 100) : 0;
      days.push({ day: dateStr.slice(5).replace("-", "/"), pomodoros, focusMins, score });
    }
    return days;
  }, [history]);

  const totalPomodoros = history.reduce((a, s) => a + s.pomodoros, 0);
  const totalFocusHours = (history.reduce((a, s) => a + s.focusSecs, 0) / 3600).toFixed(1);
  const allFocus = history.reduce((a, s) => a + s.focusSecs, 0);
  const allGood = history.reduce((a, s) => a + s.goodSecs, 0);
  const avgScore = allFocus > 0 ? Math.round((allGood / allFocus) * 100) : 0;

  const streak = useMemo(() => {
    const dates = new Set(history.map((s) => s.date));
    let count = 0;
    const today = new Date();
    for (let i = 0; i < 365; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      if (dates.has(d.toISOString().slice(0, 10))) count++;
      else break;
    }
    return count;
  }, [history]);

  if (history.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="text-base font-bold">Estatísticas</h2>
        <div className="text-muted text-sm text-center mt-8 leading-7 px-2">
          Nenhum dado ainda. Complete seu primeiro Pomodoro para ver as
          estatísticas aqui.
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-base font-bold">Estatísticas</h2>

      <div className="grid grid-cols-4 gap-2">
        <Card value={String(totalPomodoros)} label="Pomodoros" />
        <Card value={`${totalFocusHours}h`} label="Foco total" />
        <Card value={`${avgScore}%`} label="Score médio" />
        <Card value={String(streak)} label="Dias seguidos" />
      </div>

      <ChartCard title="Pomodoros — últimos 7 dias">
        <ResponsiveContainer width="100%" height={120}>
          <BarChart data={last7} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#94a3b8" }} />
            <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} allowDecimals={false} />
            <Tooltip {...CHART_STYLE} formatter={(v) => [v, "Pomodoros"]} />
            <Bar dataKey="pomodoros" fill="#6366f1" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Focus Score — últimos 7 dias">
        <ResponsiveContainer width="100%" height={110}>
          <LineChart data={last7} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#94a3b8" }} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#94a3b8" }} tickFormatter={(v) => `${v}%`} />
            <Tooltip {...CHART_STYLE} formatter={(v) => [`${v}%`, "Score"]} />
            <Line type="monotone" dataKey="score" stroke="#4ade80" strokeWidth={2}
              dot={{ fill: "#4ade80", r: 3, strokeWidth: 0 }} activeDot={{ r: 5 }} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Minutos focados — últimos 7 dias">
        <ResponsiveContainer width="100%" height={110}>
          <BarChart data={last7} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#94a3b8" }} />
            <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} allowDecimals={false} />
            <Tooltip {...CHART_STYLE} formatter={(v) => [`${v} min`, "Foco"]} />
            <Bar dataKey="focusMins" fill="#818cf8" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}

function Card({ value, label }: { value: string; label: string }) {
  return (
    <div className="bg-surface border border-border rounded-xl py-2 px-1 flex flex-col items-center gap-0">
      <span className="text-[1.125rem] font-bold">{value}</span>
      <span className="text-[0.55rem] text-muted text-center">{label}</span>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-surface border border-border rounded-xl p-3">
      <h3 className="text-[0.6rem] font-bold text-muted uppercase tracking-[0.06em] mb-2">
        {title}
      </h3>
      {children}
    </div>
  );
}
