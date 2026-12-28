import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        black: "#000000",
        orange: "#ff8a1f",
        white: "#ffffff",
        panel: "#161616",
        panel2: "#232323",
        line: "#303030",
        grey: "#a6a6a6",
      },
      fontFamily: {
        sans: ["var(--font-onest)", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        slogan: ["var(--font-montserrat-alt)", "var(--font-onest)", "sans-serif"],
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
