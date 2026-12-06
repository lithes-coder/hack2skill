/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#060D1A",
          900: "#0B1629",
          800: "#11213A",
          700: "#1B3154",
        },
      },
    },
  },
  plugins: [],
};
