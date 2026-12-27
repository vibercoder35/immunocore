/**
 * Generic zero-GC ObjectPool using active array + freelist reuse.
 * Keeps dense waves smooth without per-frame allocation spikes.
 */
export class ObjectPool<T> {
  public readonly active: T[] = [];
  private readonly free: T[] = [];
  private readonly factory: () => T;
  private readonly resetFn: (item: T) => void;
  private readonly maxSize: number;

  constructor(factory: () => T, resetFn: (item: T) => void, initialSize = 0, maxSize = 2000) {
    this.factory = factory;
    this.resetFn = resetFn;
    this.maxSize = maxSize;
    for (let i = 0; i < initialSize; i++) {
      this.free.push(factory());
    }
  }

  acquire(): T | null {
    if (this.free.length > 0) {
      const item = this.free.pop()!;
      this.active.push(item);
      return item;
    }
    if (this.active.length >= this.maxSize) {
      return null;
    }
    const item = this.factory();
    this.active.push(item);
    return item;
  }

  releaseAt(index: number): void {
    if (index < 0 || index >= this.active.length) return;
    const last = this.active.length - 1;
    const item = this.active[index];
    this.resetFn(item);
    if (index !== last) {
      this.active[index] = this.active[last];
    }
    this.active.pop();
    this.free.push(item);
  }

  clear(): void {
    while (this.active.length > 0) {
      const item = this.active.pop()!;
      this.resetFn(item);
      this.free.push(item);
    }
  }
}
