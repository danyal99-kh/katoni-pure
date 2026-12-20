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
          charcoal: "#101B35",
          smoke: "#090D18",
          burgundy: "#263B61",
          navy: "#263B61",
          secondary: "#151E32",
          muted: "#A7B1C5",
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