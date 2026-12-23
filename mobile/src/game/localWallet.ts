/**
 * Strictly isolated local offline virtual coin wallet (used ONLY for vs Computer
 * and Pass & Play offline games). Never touches or trusts online/real-money server balances!
 */
class LocalOfflineWallet {
  private balance = 5000;
  private listeners = new Set<(bal: number) => void>();

  getBalance(): number {
    return this.balance;
  }

  subscribe(fn: (bal: number) => void): () => void {
    this.listeners.add(fn);
    fn(this.balance);
    return () => this.listeners.delete(fn);
  }

  lockEntry(amount: number): boolean {
    if (amount <= 0) {
      return true;
    }
    if (this.balance < amount) {
      return false;
    }
    this.balance -= amount;
    this.emit();
    return true;
  }

  creditPrize(amount: number): void {
    if (amount <= 0) {
      return;
    }
    this.balance += amount;
    this.emit();
  }

  resetStarter(): void {
    this.balance = 5000;
    this.emit();
  }

  private emit(): void {
    this.listeners.forEach(fn => fn(this.balance));
  }
}

export const localWallet = new LocalOfflineWallet();
