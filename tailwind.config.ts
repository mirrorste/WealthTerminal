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
        primary: {
          DEFAULT: "#1E3A5F",
          light: "#2D5A8A",
          faint: "#E8F0F8",
        },
        accent: {
          teal: "#0D8B9A",
          purple: "#6B5B95",
          orange: "#D4752A",
          gray: "#6B7280",
        },
        semantic: {
          rise: "#D93026",
          fall: "#1A8A5C",
          warning: "#F59E0B",
          danger: "#B91C1C",
          success: "#0D8B9A",
        },
        bg: {
          page: "#F5F7FA",
          card: "#FFFFFF",
          divider: "#E5E7EB",
          dark: "#0F172A",
          "dark-card": "#1E293B",
        },
        text: {
          primary: "#111827",
          secondary: "#6B7280",
          tertiary: "#9CA3AF",
          inverse: "#FFFFFF",
        },
      },
    },
  },
  plugins: [],
};
export default config;
