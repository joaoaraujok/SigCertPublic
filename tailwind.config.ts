import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#EEF4FF",
          100: "#DCE8FF",
          200: "#BDD4FF",
          300: "#8FB6FF",
          400: "#6396FF",
          500: "#4880FF",
          600: "#376DF0",
          700: "#295BE0",
          800: "#1E47B8",
          900: "#142F7D",
        },
        dash: {
          bg: "#F5F6FA",
          ink: "#202224",
          muted: "#606060",
          border: "#E8E8E8",
          tableHead: "#F1F4F9",
          teal: "#00B69B",
          amber: "#FFA756",
          coral: "#EF3826",
          purple: "#6226EF",
        },
      },
      boxShadow: {
        card: "6px 6px 54px 0px rgba(0, 0, 0, 0.05)",
      },
      fontFamily: {
        sans: ["var(--font-nunito-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
