import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        wm: {
          blue: "#0053E2",
          blueDark: "#003EB3",
          blueSoft: "#E8F0FE",
          yellow: "#FFC220",
          yellowSoft: "#FFF4CC",
          green: "#2A8703",
          greenSoft: "#EAF5E4",
          red: "#DE1C24",
          redSoft: "#FDECEC",
          bg: "#F4F6F9",
          ink: "#111827",
          muted: "#5A6577",
        },
      },
      boxShadow: {
        card: "0 1px 3px rgba(16, 24, 40, 0.06), 0 1px 2px rgba(16, 24, 40, 0.04)",
        sheet: "0 -8px 30px rgba(16, 24, 40, 0.16)",
        nav: "0 -2px 12px rgba(16, 24, 40, 0.06)",
      },
    },
  },
  plugins: [],
};
export default config;
