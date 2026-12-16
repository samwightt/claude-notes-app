declare global {
  namespace App {
    interface Locals {
      getTheme: () => Promise<import("./lib/theme").Theme>;
      restricted: boolean;
      user: { id: string; email: string; name: string } | null;
    }
  }
}

export {};
