"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/ui/primitives";

export interface ReportChartsProps {
  moduleBreakdown: Array<{
    code: string;
    participantsCount: number;
    generatedCount: number;
    downloadsCount: number;
  }>;
  dailyTrend: Array<{
    date: string;
    searches: number;
    downloads: number;
    validations: number;
  }>;
}

export default function ReportCharts({
  moduleBreakdown,
  dailyTrend,
}: ReportChartsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card className="p-4 sm:p-6">
        <h2 className="text-lg font-bold text-[#202224] mb-4">
          Participantes, Emitidos e Downloads por Módulo
        </h2>
        <div className="h-60 sm:h-72 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={moduleBreakdown}>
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
                dataKey="participantsCount"
                name="Participantes"
                fill="#4880FF"
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="generatedCount"
                name="Emitidos"
                fill="#00B69B"
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="downloadsCount"
                name="Downloads"
                fill="#8280FF"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="p-4 sm:p-6">
        <h2 className="text-lg font-bold text-[#202224] mb-4">
          Tendência Diária (Últimos 14 dias)
        </h2>
        <div className="h-60 sm:h-72 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dailyTrend}>
              <CartesianGrid stroke="#EAEAEA" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: "#606060" }}
                interval="preserveStartEnd"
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
              <Line
                type="monotone"
                dataKey="searches"
                name="Consultas"
                stroke="#4880FF"
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="downloads"
                name="Downloads"
                stroke="#00B69B"
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="validations"
                name="Validações"
                stroke="#FFA756"
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
