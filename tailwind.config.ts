import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: "#000000",
        surface: "#141414",
        surface2: "#1d1d1d",
        border: "#262626",
        accent: "#ff8a1f",
        accentDark: "#e0720f",
      },
      borderRadius: {
        card: "8px",
        btn: "8px",
        sm: "6px",
      },
    },
  },
  plugins: [],
};
export default config;
