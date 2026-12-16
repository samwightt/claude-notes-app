declare global {
  namespace App {
    interface Locals {
      theme: import("./lib/theme").Theme;
      user: { id: string; email: string; name: string } | null;
    }
  }
}

export {};
