interface Task<T> {
  run: () => Promise<T>;
  weight?: number;
}

type PendingTask = { weight: number; start: () => void };

export class ConcurrencyQueue {
  private active = 0;
  private used = 0;
  private queue: PendingTask[] = [];

  constructor(
    private readonly limit: number,
    private readonly budget: number = limit,
  ) {
    if (limit < 1 || budget < 1) throw new Error("Invalid queue capacity");
  }

  public enqueue<T>(task: Task<T>): Promise<T> {
    const weight = Math.max(1, Math.min(this.budget, task.weight ?? 1));
    return new Promise<T>((resolve, reject) => {
      const start = async () => {
        this.active += 1;
        this.used += weight;
        try {
          const result = await task.run();
          resolve(result);
        } catch (error) {
          reject(error);
        } finally {
          this.active -= 1;
          this.used -= weight;
          this.drain();
        }
      };
      this.queue.push({ weight, start });
      this.drain();
    });
  }

  private drain(): void {
    while (this.active < this.limit) {
      const next = this.queue[0];
      if (!next || this.used + next.weight > this.budget) return;
      this.queue.shift();
      next.start();
    }
  }

  public get inFlight(): number {
    return this.active;
  }

  public get pending(): number {
    return this.queue.length;
  }
}
