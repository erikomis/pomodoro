import { useState, useEffect, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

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
  const [history, setHistory] = useState([]);

  useEffect(() => {
    invoke("load_history").then(setHistory).catch(console.error);
  }, []);

  // Aggregate last 7 days
  const last7 = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const entries = history.filter((s) => s.date === dateStr);
      const pomodoros = entries.reduce((a, s) => a + s.pomodoros, 0);
      const focusMins = Math.round(
        entries.reduce((a, s) => a + s.focusSecs, 0) / 60
      );
      const totalFocus = entries.reduce((a, s) => a + s.focusSecs, 0);
      const totalGood = entries.reduce((a, s) => a + s.goodSecs, 0);
      const score =
        totalFocus > 0 ? Math.round((totalGood / totalFocus) * 100) : 0;
      days.push({
        day: dateStr.slice(5).replace("-", "/"), // "MM/DD"
        pomodoros,
        focusMins,
        score,
      });
    }
    return days;
  }, [history]);

  // Summary totals
  const totalPomodoros = history.reduce((a, s) => a + s.pomodoros, 0);
  const totalFocusHours = (
    history.reduce((a, s) => a + s.focusSecs, 0) / 3600
  ).toFixed(1);
  const allFocus = history.reduce((a, s) => a + s.focusSecs, 0);
  const allGood = history.reduce((a, s) => a + s.goodSecs, 0);
  const avgScore =
    allFocus > 0 ? Math.round((allGood / allFocus) * 100) : 0;

  // Best day streak (consecutive days with at least 1 pomodoro)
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
      <div className="stats-view">
        <h2>Estatísticas</h2>
        <div className="empty-state">
          Nenhum dado ainda. Complete seu primeiro Pomodoro para ver as
          estatísticas aqui.
        </div>
      </div>
    );
  }

  return (
    <div className="stats-view">
      <h2>Estatísticas</h2>

      {/* Summary cards */}
      <div className="summary-cards">
        <div className="card">
          <span className="card-value">{totalPomodoros}</span>
          <span className="card-label">Pomodoros</span>
        </div>
        <div className="card">
          <span className="card-value">{totalFocusHours}h</span>
          <span className="card-label">Foco total</span>
        </div>
        <div className="card">
          <span className="card-value">{avgScore}%</span>
          <span className="card-label">Score médio</span>
        </div>
        <div className="card">
          <span className="card-value">{streak}</span>
          <span className="card-label">Dias seguidos</span>
        </div>
      </div>

      {/* Pomodoros per day */}
      <div className="chart-card">
        <h3>Pomodoros — últimos 7 dias</h3>
        <ResponsiveContainer width="100%" height={150}>
          <BarChart data={last7} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#94a3b8" }} />
            <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} allowDecimals={false} />
            <Tooltip
              {...CHART_STYLE}
              formatter={(v) => [v, "Pomodoros"]}
            />
            <Bar dataKey="pomodoros" fill="#6366f1" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Focus score per day */}
      <div className="chart-card">
        <h3>Focus Score — últimos 7 dias</h3>
        <ResponsiveContainer width="100%" height={140}>
          <LineChart data={last7} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#94a3b8" }} />
            <YAxis
              domain={[0, 100]}
              tick={{ fontSize: 11, fill: "#94a3b8" }}
              tickFormatter={(v) => `${v}%`}
            />
            <Tooltip
              {...CHART_STYLE}
              formatter={(v) => [`${v}%`, "Score"]}
            />
            <Line
              type="monotone"
              dataKey="score"
              stroke="#4ade80"
              strokeWidth={2}
              dot={{ fill: "#4ade80", r: 3, strokeWidth: 0 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Focus minutes per day */}
      <div className="chart-card">
        <h3>Minutos focados — últimos 7 dias</h3>
        <ResponsiveContainer width="100%" height={140}>
          <BarChart data={last7} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#94a3b8" }} />
            <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} allowDecimals={false} />
            <Tooltip
              {...CHART_STYLE}
              formatter={(v) => [`${v} min`, "Foco"]}
            />
            <Bar dataKey="focusMins" fill="#818cf8" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
