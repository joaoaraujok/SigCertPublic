"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface DashboardModuleChartItem {
  code: string;
  name: string;
  participantes: number;
  emitidos: number;
}

export default function DashboardModuleChart({
  data,
}: {
  data: DashboardModuleChartItem[];
}) {
  return (
    <div className="h-56 sm:h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid stroke="#EAEAEA" vertical={false} />
          <XAxis
            dataKey="code"
            tick={{ fontSize: 10, fill: "#606060" }}
            axisLine={{ stroke: "#EAEAEA" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 10, fill: "#606060" }}
            width={32}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              borderRadius: "10px",
              border: "1px solid #E8E8E8",
              boxShadow: "0 10px 25px rgba(0,0,0,0.08)",
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar
            dataKey="participantes"
            name="Inscritos"
            fill="#4880FF"
            radius={[6, 6, 0, 0]}
          />
          <Bar
            dataKey="emitidos"
            name="Emitidos"
            fill="#00B69B"
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
