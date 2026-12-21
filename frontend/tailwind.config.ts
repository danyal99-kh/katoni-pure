import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          gold: "#4DA3FF",
          accent: "#4DA3FF",
          charcoal: "#2B3544",
          smoke: "#1D2430",
          burgundy: "#44536D",
          navy: "#44536D",
          secondary: "#354154",
          muted: "#C8D2E1",
          "warm-white": "#FFFFFF",
          white: "#FFFFFF",
        },
      },
      fontFamily: {
        vazir: ["var(--font-vazir)", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;