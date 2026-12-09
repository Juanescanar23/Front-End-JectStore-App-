// These store instructions are returned only by a successful order mutation.
const key = "checkout-transfer-instructions";

export const transferReceipt = {
  save(order: unknown, instructions: unknown): void {
    try {
      sessionStorage.removeItem(key);
      if (typeof order === "string" && order && typeof instructions === "string" && instructions.trim()) {
        sessionStorage.setItem(key, JSON.stringify({ order, instructions }));
      }
    } catch {
      // The order has succeeded even if this browser blocks session storage.
    }
  },

  take(order: string | null): string | null {
    try {
      const value = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      const receipt = value ? JSON.parse(value) : null;

      return order && receipt?.order === order && typeof receipt.instructions === "string"
        ? receipt.instructions
        : null;
    } catch {
      return null;
    }
  },
};
