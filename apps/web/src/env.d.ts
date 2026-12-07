/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    motion?: import("./motion/motion.ts").Motion;
  }
}
